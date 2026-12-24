/**
 * Fast Technology Dry Cleaner — the whole system on one Render service:
 *   /               the shop app (public/)
 *   /api/...        sign-in, live data sync, saving, alerts, WhatsApp, email
 *   /alerts/<key>   FT Alerts, the notification app for the owner's phones and computers
 *   /cron/daily     sends the 21:20 daily report email (also checked every minute while awake)
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { callTool, notifyAll, handleRpc } from './mcp.js';
import { addDevice, recentAlerts, useDocs } from './store.js';
import { page, serviceWorker, manifest, ICON_SVG } from './alerts-app.js';
import { DocStore, acquireLease } from './db.js';
import { COMPANIES, SINGLE, byId, publicInfo, envFor, scopeAll, brandify } from './companies.js';
import { adminEmails, makeToken, readToken, verifyGoogle, roleOf, canRead, canReadColl, canWrite, canUseTool, validColl, validId } from './auth.js';
import { buildDailyReport, dayStr, localHM } from './report.js';
import { nextTicket, pubIndex, validPub, orderPage } from './orderpage.js';
import { qrPng, qrSvg } from './qr.js';
import { legalPage } from './legal.js';
import { seedPriceList } from './pricelists.js';
import { customerRoutes } from './customer.js';
import { openSession, checkSession, revokeSessions, pruneSessions, ipAllowed, noteIpTry, pinState, pinFailed, pinOk, withinHours, logEvent, listEvents, describeChange, forRole, deviceName, clientIp, pinHash, PIN_MAX_TRIES } from './security.js';

const env = process.env;
const PORT = Number(env.PORT) || 10000;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const MAX_BODY = 3 * 1024 * 1024;
if (!env.APP_URL && env.RENDER_EXTERNAL_URL) env.APP_URL = env.RENDER_EXTERNAL_URL;
/* setup mistakes are shown on the web page instead of crashing, so they are easy to see */
const setupProblems = [];
for (const k of Object.keys(env)) if (/^(DATABASE_URL|GOOGLE_CLIENT_ID|ADMIN_EMAILS|SESSION_SECRET|ALERTS_KEY|VAPID_[A-Z_]+|ONLY_COMPANY)$/.test(k)) env[k] = String(env[k]).trim().replace(/^["']|["']$/g, '').replace(/\s*←.*$/, '').trim();
if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 16) setupProblems.push('SESSION_SECRET is missing or too short (it must be a long random value, at least 16 letters/numbers).');
if (env.RENDER && !env.DATABASE_URL) setupProblems.push('DATABASE_URL is missing — paste your Neon connection string (it starts with postgresql://).');
if (env.RENDER && !env.ADMIN_EMAILS) setupProblems.push('ADMIN_EMAILS is missing — put your Gmail address.');
if (env.RENDER && !env.GOOGLE_CLIENT_ID) setupProblems.push('GOOGLE_CLIENT_ID is missing — copy it from Google Cloud → Clients.');
if (env.DATABASE_URL && !/^postgres(ql)?:\/\//.test(env.DATABASE_URL.replace(/^psql\s+/, '').replace(/^['"]/, ''))) setupProblems.push('DATABASE_URL does not look right — it must start with postgresql:// (copy it from Neon → Connect).');
for (const [k, why] of [['DATABASE_URL', 'data is NOT saved permanently (set your Neon connection string)'], ['GOOGLE_CLIENT_ID', 'nobody can sign in'], ['ADMIN_EMAILS', 'there is no admin'], ['VAPID_PUBLIC_KEY', 'push notifications are off'], ['ALERTS_KEY', 'the FT Alerts link is off'], ['BREVO_API_KEY', 'the daily report email is off']]) if (!env[k]) console.warn(`${k} is not set — ${why}.`);

/* ---------------- database (one store, each company sees only its own part) ---------------- */
let docsTmp;
try { docsTmp = new DocStore({ databaseUrl: setupProblems.some((x) => x.startsWith('DATABASE_URL')) ? '' : env.DATABASE_URL || '', dataDir: env.DATA_DIR || '' }); }
catch (e) { setupProblems.push('DATABASE_URL could not be read: ' + e.message); docsTmp = new DocStore({}); }
export const docs = docsTmp;
const scopes = scopeAll(docs);                 // company id -> its view of the database
useDocs(scopes.get('ft'));
const ENV = new Map(COMPANIES.map((c) => [c.id, { ...envFor(env, c), __docs: scopes.get(c.id), __alertsName: c.alerts }]));
let dbError = 'Starting up…';
let pubIdx = new Map();
async function initDb() {
  if (setupProblems.length) { dbError = 'Setup problem: ' + setupProblems.join(' '); console.error(dbError); return; }
  try {
    await docs.init();
    pubIdx = new Map(COMPANIES.map((c) => [c.id, pubIndex(scopes.get(c.id))]));
    dbError = ''; console.log(`Database ready (${docs.kind}), ${docs.collections().length} collections`);
    for (const co of COMPANIES) { try { if (await seedPriceList(scopes.get(co.id), co.id)) console.log(`Price list loaded for ${co.id}`); } catch (e) { console.error('price list', e.message); } }
  } catch (e) { dbError = e.message; console.error('Database not reachable:', e.message, '— retrying in 15 s'); setTimeout(initDb, 15000); }
}

/* ---------------- helpers ---------------- */
function send(res, status, body, headers = {}) {
  const isJson = body !== null && typeof body === 'object';
  res.writeHead(status, { 'content-type': isJson ? 'application/json' : 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff', ...headers });
  res.end(isJson ? JSON.stringify(body) : body ?? '');
}
async function readJson(req) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > MAX_BODY) throw Object.assign(new Error('Too large'), { status: 413 }); chunks.push(c); }
  const raw = Buffer.concat(chunks).toString('utf8');
  try { return raw ? JSON.parse(raw) : {}; } catch { throw Object.assign(new Error('Bad JSON'), { status: 400 }); }
}
const roleIn = (c, user) => roleOf(ENV.get(c.id), scopes.get(c.id), user);
const rolesFor = (user) => COMPANIES.map((c) => ({ c, role: roleIn(c, user) })).filter((x) => x.role);
function who(req, url) {
  const h = req.headers.authorization || '';
  const t = h.startsWith('Bearer ') ? h.slice(7) : url.searchParams.get('t');
  const p = readToken(env, t);
  if (!p || !p.sid) return null;
  const sess = checkSession(docs, p.sid);
  if (!sess) return null;
  let user, mine;
  if (p.kind === 'customer') return { user: { id: p.uid }, mine: [], co: null, role: null, sid: p.sid, kind: 'customer' }; // customer passes only work in /api/c/*
  if (p.kind === 'staff') {
    // worker pass: one company, one staff member, role is ALWAYS 'staff' — never admin
    const c = byId(p.co); const st = c && scopes.get(c.id).get('staff', p.staffId);
    if (!c || !st || st.active === false || st.locked || st.admin) return { user: { id: p.uid }, mine: [], co: null, role: null, sid: p.sid, kind: 'staff' };
    user = { id: p.uid, uid: p.uid, email: '', name: st.name, picture: '', staffId: p.staffId };
    mine = [{ c, role: 'staff' }];
  } else {
    const u = docs.get('_users', p.uid) || {};
    user = { id: p.uid, uid: p.uid, email: p.email, name: u.name || p.email, picture: u.picture || '' };
    mine = rolesFor(user).filter((x) => x.role === 'admin');
  }
  const want = String(req.headers['x-company'] || url.searchParams.get('co') || '');
  const sel = mine.find((x) => x.c.id === want) || mine[0] || null;
  return { user, mine, co: sel ? sel.c : null, role: sel ? sel.role : null, sid: p.sid, kind: p.kind || 'admin', tok: p };
}
const sessInfo = (req, extra) => ({ device: deviceName(req.headers['user-agent']), ip: clientIp(req), ...extra });
async function alertAdmins(co, title, body) { try { await notifyAll(ENV.get(co.id), { title, body, tag: 'sec-' + Date.now(), urgent: true }); } catch (e) { /* no devices yet */ } }
const site = (req) => (env.APP_URL || 'https://' + req.headers.host).replace(/\/$/, '');
/* optional own web addresses, e.g. COMPANY_DOMAINS="hightechnology.co.tz=ht, fasttechnology.co.tz=ft" */
const domainCo = (host) => {
  const h = String(host || '').toLowerCase().split(':')[0].replace(/^www\./, '');
  for (const pair of String(env.COMPANY_DOMAINS || '').split(/[,;\s]+/)) {
    const [d, id] = pair.split('=');
    if (d && id && h === d.toLowerCase().replace(/^www\./, '')) return byId(id.trim());
  }
  return null;
};
const siteFor = (co, req) => (env['APP_URL_' + co.id.toUpperCase()] || env.APP_URL || 'https://' + req.headers.host).replace(/\/$/, '');
const alertsPath = (c) => (env.ALERTS_KEY && env.ALERTS_KEY.length >= 16 ? `/alerts/${env.ALERTS_KEY}${c.prefix && !SINGLE ? '-' + c.id : ''}` : null);
const alertsLink = (c) => (alertsPath(c) && env.APP_URL ? env.APP_URL.replace(/\/$/, '') + alertsPath(c) : '');

const TYPES = { '.apk': 'application/vnd.android.package-archive', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
/* the app page, already in the right company's name, logo and colours (for home-screen installs and link previews) */
function serveIndex(res, co) {
  let html = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8');
  // Meta business verification: FB_DOMAIN_VERIFICATION=<code Meta shows> adds their meta tag to the home page
  const fbv = String(env.FB_DOMAIN_VERIFICATION || '').replace(/.*content=["']?([A-Za-z0-9]+).*/s, '$1').replace(/[^A-Za-z0-9]/g, '');
  if (fbv) html = html.replace('<head>', `<head>\n<meta name="facebook-domain-verification" content="${fbv}" />`);
  if (co && co.id !== 'ft') {
    const t = co.theme;
    html = html.replace(/<title>[^<]*<\/title>/, `<title>${co.name}</title>`)
      .replace(/<link rel="icon" href="[^"]*">/, `<link rel="icon" href="${co.icon}">`)
      .replace('href="manifest.webmanifest"', `href="/manifest-${co.id}.webmanifest"`)
      .replace('<link rel="apple-touch-icon" href="icon.svg">', `<link rel="apple-touch-icon" href="${co.icon}">`)
      .replace('<meta name="theme-color" content="#0e0e0e">', `<meta name="theme-color" content="${t.nav}">`)
      .replace('content="Fast Technology">', `content="${co.brand}">`)
      .replace('content="Fast Technology Dry Cleaner">', `content="${co.name}">`)
      .replace('<meta property="og:image" content="/icon.svg">', `<meta property="og:image" content="${co.icon}">`)
      .replace('<html lang="en">', `<html lang="en" data-co="${co.id}">`);
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' });
  res.end(html); return true;
}
function serveStatic(res, pathname) {
  let rel = decodeURIComponent(pathname); if (rel === '/' || rel === '') rel = '/index.html';
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return false;
  res.writeHead(200, { ...(file.endsWith('.apk') ? { 'content-disposition': `attachment; filename="${path.basename(file)}"` } : {}), 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' });
  fs.createReadStream(file).pipe(res); return true;
}

/* ---------------- live sync (Server-Sent Events) ---------------- */
const clients = new Set();
function snapshotFor(c) {
  const D = scopes.get(c.co.id); const colls = {};
  for (const coll of D.collections()) {
    if (coll === 'settings' || coll.startsWith('_')) continue;
    if (canReadColl(c.role, coll)) colls[coll] = D.list(coll).map((d) => forRole(coll, d, c.role));
    else if (coll === 'reportlog') colls[coll] = D.list(coll).filter((d) => d.id === c.user.id);
  }
  return { settings: forRole('settings', D.get('settings', 'shop'), c.role), colls, role: c.role, company: c.co.id };
}
const sse = (res, event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
for (const co of COMPANIES) scopes.get(co.id).on((ev) => {
  for (const c of clients) {
    if (c.co.id !== co.id) continue;
    if (ev.coll === 'staff' || ev.coll === 'links') {
      const role = roleIn(co, c.user);
      if (role !== c.role) { c.role = role; if (!role) { sse(c.res, 'revoked', {}); c.res.end(); clients.delete(c); continue; } sse(c.res, 'init', snapshotFor(c)); continue; }
    }
    if (ev.coll === 'settings' && ev.id === 'shop') { sse(c.res, 'settings', forRole('settings', ev.data, c.role)); continue; }
    if (canRead(c.role, c.user.id, ev.coll, ev.id)) sse(c.res, 'change', { coll: ev.coll, id: ev.id, data: forRole(ev.coll, ev.data, c.role) });
  }
});
setInterval(() => { for (const c of clients) c.res.write(': ping\n\n'); }, 20000).unref();
// a device signed out (by itself or by the owner) is cut off at once
docs.on((ev) => {
  if (ev.coll !== '_sessions' || !(ev.data && ev.data.revoked)) return;
  for (const c of clients) if (c.sid === ev.id) { sse(c.res, 'revoked', {}); c.res.end(); clients.delete(c); }
});
setInterval(() => { if (!dbError) pruneSessions(docs).catch(() => {}); }, 12 * 3600e3).unref();

/* ---------------- daily report (each company separately) ---------------- */
const dailyBusy = new Set();
/** Who gets the daily report: the addresses in Settings, or every admin Gmail of that company when that box is empty. */
export function reportRecipients(s, e = env) {
  const list = String(s.reportEmail || '').split(/[,;\s]+/).map((x) => x.trim().toLowerCase()).filter((x) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x));
  return [...new Set(list.length ? list : adminEmails(e))].slice(0, 20);
}
export async function runDaily({ force = false, now = Date.now(), co = COMPANIES[0] } = {}) {
  if (dailyBusy.has(co.id)) return { ok: false, skipped: 'busy' };
  const D = scopes.get(co.id), E = ENV.get(co.id);
  const s = D.get('settings', 'shop') || {};
  if (!force) {
    if (!s.dailyEmail) return { ok: true, skipped: 'daily email is off in Settings' };
    if (localHM(now) < 21 * 60) return { ok: true, skipped: 'too early (sent at 21:20)' };
    if ((D.get('_meta', 'daily') || {}).last === dayStr(now)) return { ok: true, skipped: 'already sent today' };
  }
  const to = reportRecipients(s, E);
  if (!to.length) return { ok: false, error: 'No report email addresses in Settings (and no admin emails)' };
  dailyBusy.add(co.id);
  try {
    const r = buildDailyReport(D, now);
    let html0 = r.html;
    if (co.logo) html0 = html0.replace(/<span style="display:inline-block;background:#c9a227[^>]*>FT<\/span>/, `<img src="${(env.APP_URL || '').replace(/\/$/, '')}${co.logo}" width="44" height="44" alt="${co.short}" style="vertical-align:middle;background:#fff;border-radius:10px;padding:2px;margin-right:10px">`);
    const html = brandify(html0, co), text = brandify(r.text, co), subject = brandify(r.subject, co).replace(/^FT /, co.short + ' ');
    const sent = [], failed = [];
    for (const email of to) { // one email per person, so a wrong address never blocks the others
      try { await callTool(E, 'send_email', { to: email, subject, html, text }); sent.push(email); }
      catch (e) { failed.push(`${email}: ${e.message}`); }
    }
    if (!sent.length) throw new Error(failed[0] || 'Not sent');
    if (!force) await D.put('_meta', 'daily', { last: r.date, at: Date.now(), sent, failed });
    return { ok: true, sent: r.date, to: sent.join(', '), count: sent.length, failed };
  } finally { dailyBusy.delete(co.id); }
}
async function runDailyAll() {
  const out = {};
  for (const co of COMPANIES) { try { out[co.id] = await runDaily({ co }); } catch (e) { out[co.id] = { ok: false, error: e.message }; } }
  return { ok: Object.values(out).every((r) => r.ok !== false), companies: out };
}
setInterval(() => { if (!dbError) docs.pruneBlobs(120 * 864e5).catch(() => {}); }, 6 * 3600e3).unref(); // receipt pictures kept 4 months
setInterval(() => { if (!dbError) runDailyAll().then((r) => { for (const [k, v] of Object.entries(r.companies)) if (v.sent) console.log('Daily report sent', k, v.sent); }); }, 60000).unref();

/* ---------------- customer app ---------------- */
const custHandle = customerRoutes({ env, docs, scopes, COMPANIES, byId, domainCo: (h) => domainCo(h), SINGLE, ENV, send, readJson, verifyGoogle, makeToken, readToken, openSession, checkSession, revokeSessions, logEvent, notifyAll, pubIdx: { get: (id) => pubIdx.get(id) }, deviceName, clientIp, publicInfo, siteFor: (co, req) => siteFor(co, req) });
const APP_IDS = { ft: { pkg: 'com.fasttechnology.app', scheme: 'ftcustomer' }, ht: { pkg: 'com.hightechnology.app', scheme: 'htcustomer' } };
function appLoginPage(co, env) {
  const t = co.theme || {}, a = APP_IDS[co.id] || APP_IDS.ft;
  const clientId = env['GOOGLE_CLIENT_ID_' + co.id.toUpperCase()] || env.GOOGLE_CLIENT_ID || '';
  const e = (x) => String(x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(co.name)} — sign in</title><meta name="theme-color" content="${e(t.nav)}">
<script src="https://accounts.google.com/gsi/client" async></script>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:linear-gradient(160deg,${e(t.nav)},${e(t.nav2 || t.nav)});padding:20px;box-sizing:border-box}
.c{background:#fff;border-radius:24px;padding:28px 22px;max-width:380px;width:100%;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.3)}img{width:150px;border-radius:18px}h1{font-size:21px;margin:14px 0 6px}p{color:#666;margin:0 0 18px}
#g{display:flex;justify-content:center;min-height:44px}.b{display:block;background:${e(t.accent)};color:${e(t.ink || '#111')};font-weight:800;text-decoration:none;border-radius:14px;padding:15px;margin-top:8px;font-size:17px}.err{color:#c62828;font-weight:600}</style></head>
<body><div class="c">${co.logoFull || co.logo ? `<img src="${e(co.logoFull || co.logo)}" alt="">` : ''}<h1>${e(co.name)}</h1><div id="box"><p>Sign in with Google to open your account in the app.</p><div id="g"></div></div></div>
<script>
const CO=${JSON.stringify(co.id)},SCHEME=${JSON.stringify(a.scheme)},PKG=${JSON.stringify(a.pkg)};
function back(code){const u='intent://login?code='+encodeURIComponent(code)+'#Intent;scheme='+SCHEME+';package='+PKG+';end';
 document.getElementById('box').innerHTML='<p>✅ Signed in. Tap below to go back to the app.</p><a class="b" href="'+u+'">Open the app</a>';
 try{location.href=u}catch(e){}}
async function cb(r){document.getElementById('box').innerHTML='<p>Signing in…</p>';
 try{const a=await fetch('/api/c/auth/google',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({credential:r.credential,co:CO})});const j=await a.json();if(!a.ok)throw new Error(j.error||'Sign-in failed');
  const b=await fetch('/api/c/app/code',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+j.token}});const k=await b.json();if(!b.ok)throw new Error(k.error||'Sign-in failed');back(k.code);}
 catch(e){document.getElementById('box').innerHTML='<p class="err">'+(e.message||'Sign-in failed')+'</p><a class="b" href="">Try again</a>'}}
(function go(n){if(!(window.google&&google.accounts&&google.accounts.id)){if(n<100)return setTimeout(()=>go(n+1),150);document.getElementById('box').innerHTML='<p class="err">No internet. Please try again.</p>';return}
 google.accounts.id.initialize({client_id:${JSON.stringify(clientId)},callback:cb,ux_mode:'popup'});google.accounts.id.renderButton(document.getElementById('g'),{theme:'outline',size:'large',shape:'pill',text:'continue_with',width:300});})(0);
</script></body></html>`;
}
function serveCustomer(res, co) {
  let html = fs.readFileSync(path.join(PUBLIC, 'customer.html'), 'utf8');
  const t = co.theme;
  html = html.split('%NAME%').join(co.name).split('%BRAND%').join(co.brand || co.name).split('%CO%').join(co.id).split('%NAV%').join(t.nav)
    .split('%ICON%').join(co.appIcon).split('%BASE%').join(SINGLE ? '' : '/' + co.id);
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' });
  res.end(html);
}

/* ---------------- routes ---------------- */
export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  res.setHeader('x-ft-app', '1'); // lets the customer app tell our real pages apart from Render's "waking up" page
  try {
    if (p === '/healthz') return send(res, 200, setupProblems.length ? 'setup problem: ' + setupProblems.join(' ') : dbError ? 'starting' : 'ok');
    if (setupProblems.length && !p.startsWith('/api/') && !/^\/(?:(?:ft|ht)\/)?(privacy|terms|data-deletion)\/?$/.test(p)) return send(res, 503, `This app needs a fix in Render → Environment:\n\n- ${setupProblems.join('\n- ')}\n\nAfter fixing, click Save Changes and wait for the app to restart.`);

    // FT Alerts / HT Alerts — the owner's notification app, one per company
    for (const co of [...COMPANIES].sort((a, b) => b.prefix.length - a.prefix.length)) {
      const A = alertsPath(co);
      if (!A || !(p === A || p.startsWith(A + '/'))) continue;
      if (dbError) return send(res, 503, 'Starting up — refresh in a minute.');
      const sub = p.slice(A.length) || '/', D = scopes.get(co.id), E = ENV.get(co.id), app = env.APP_URL || '';
      if (req.method === 'GET' && sub === '/') return send(res, 200, brandify(page(A, env.VAPID_PUBLIC_KEY || '', app), co), { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      if (req.method === 'GET' && sub === '/sw.js') return send(res, 200, brandify(serviceWorker(A, app), co), { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache' });
      if (req.method === 'GET' && sub === '/manifest.webmanifest') return send(res, 200, brandify(manifest(A), co), { 'content-type': 'application/manifest+json' });
      if (req.method === 'GET' && sub === '/icon.svg') return send(res, 200, brandify(ICON_SVG, co), { 'content-type': 'image/svg+xml', 'cache-control': 'max-age=86400' });
      if (req.method === 'GET' && sub === '/feed') return send(res, 200, recentAlerts(D), { 'cache-control': 'no-store' });
      if (req.method === 'POST' && sub === '/register') { const b = await readJson(req); const d = addDevice(b.subscription, b.label, D); return send(res, 200, { ok: true, label: d.label }); }
      if (req.method === 'POST' && sub === '/test') return send(res, 200, await notifyAll(E, { title: `🔔 ${co.alerts} test`, body: 'Notifications are working on your devices.', tag: 'test' }));
      return send(res, 404, 'Not found');
    }

    if (p === '/cron/daily') { if (dbError) return send(res, 503, dbError); return send(res, 200, await runDailyAll()); }

    // privacy policy, terms of service, data deletion (public; Meta asks for these links)
    const lm = /^\/(?:(ft|ht)\/)?(privacy|terms|data-deletion)\/?$/.exec(p);
    if (lm && req.method === 'GET') {
      const co = (lm[1] && byId(lm[1])) || byId(String(url.searchParams.get('co') || '')) || domainCo(req.headers.host) || COMPANIES[0];
      const st = (!dbError && scopes.get(co.id).get('settings', 'shop')) || {};
      const html = legalPage(lm[2], { name: st.shopName || co.name, phone: st.phone || '', email: env.CONTACT_EMAIL || st.email || adminEmails(ENV.get(co.id))[0] || '', address: st.address || 'Dodoma, Tanzania', short: co.short });
      return send(res, 200, brandify(html, co), { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=600' });
    }

    // Android app: proves to Android that the APK belongs to this website (opens full screen, no address bar)
    if (p === '/.well-known/assetlinks.json') {
      let info = {}; try { info = JSON.parse(fs.readFileSync(path.join(PUBLIC, 'apk', 'info.json'), 'utf8')); } catch (e) { /* no app built yet */ }
      const fps = [info.sha256, ...String(env.ANDROID_SHA256 || '').split(/[,\s]+/)].filter((x) => /^[0-9A-F:]{95}$/i.test(String(x || '')));
      const pkgs = COMPANIES.map((c) => info[c.id]).filter(Boolean);
      return send(res, 200, fps.length ? pkgs.map((pkg) => ({ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: pkg, sha256_cert_fingerprints: fps } })) : []);
    }
    // short download link: /app → this shop's Android app
    { const am = /^\/(?:(ft|ht)\/)?app\/?$/.exec(p); if (am) { const c = byId(am[1]) || domainCo(req.headers.host) || COMPANIES[0]; const n = `${c.id === 'ht' ? 'high' : 'fast'}-technology`; const native = fs.existsSync(path.join(PUBLIC, 'apk', n + '-app.apk')); res.writeHead(302, { location: `/apk/${n}${native ? '-app' : ''}.apk` }); return res.end(); } }
    if (p === '/qr/sample.png' || p === '/qr/sample.svg') { // sample picture for Meta's template review / the preview
      const link = `${site(req)}/o/sample`;
      if (p.endsWith('.png')) { res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' }); return res.end(qrPng(link)); }
      return send(res, 200, qrSvg(link), { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=86400' });
    }
    // the receipt picture WhatsApp shows (made by the phone that saved the order)
    const rm = /^\/r\/([A-Za-z0-9]{10,40})\.jpg$/.exec(p);
    if (rm && req.method === 'GET') {
      if (dbError) return send(res, 503, 'Starting up');
      const b = await docs.getBlob('rc:' + rm[1]);
      if (b) { res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=86400' }); return res.end(Buffer.from(b, 'base64')); }
      let found = null; for (const c of COMPANIES) { found = pubIdx.get(c.id) && pubIdx.get(c.id).find(rm[1]); if (found) break; }
      if (!found) return send(res, 404, 'Not found');
      res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-cache' }); return res.end(qrPng(`${site(req)}/o/${rm[1]}`));
    }

    // QR codes and the customer's order page (public — the long random key is the password)
    const qm = /^\/(o|qr)\/([A-Za-z0-9]+)(\.png|\.svg)?$/.exec(p);
    if (qm && req.method === 'GET') {
      if (dbError) return send(res, 503, 'The shop server is starting — please refresh in a minute.', { 'retry-after': '20' });
      let o = null, co = null;
      if (validPub(qm[2])) for (const c of COMPANIES) { const f = pubIdx.get(c.id) && pubIdx.get(c.id).find(qm[2]); if (f) { o = f; co = c; break; } }
      if (!o) return send(res, 404, 'Order not found. Please check with the shop.');
      const link = `${siteFor(co, req)}/o/${o.pub}`;
      if (qm[1] === 'qr' && qm[3] === '.png') { res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'public, max-age=604800' }); return res.end(qrPng(link)); }
      if (qm[1] === 'qr') return send(res, 200, qrSvg(link), { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=604800' });
      if (!qm[3]) return send(res, 200, brandify(orderPage(o, { shopName: co.name, ...(scopes.get(co.id).get('settings', 'shop') || {}) }, { qrSrc: `/qr/${o.pub}.svg`, tagline: co.tagline, appPath: SINGLE ? '/' : '/' + co.id, custPath: (SINGLE ? '' : '/' + co.id) + '/c', appScheme: (APP_IDS[co.id] || {}).scheme, appPkg: (APP_IDS[co.id] || {}).pkg }), co), { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' });
      return send(res, 404, 'Not found');
    }

    // customer app: /c (one shop per address) or /ft/c, /ht/c
    // sign-in page the Android app opens in the browser: Google sign-in, then back to the app
    const al = /^\/(?:(ft|ht)\/)?c\/applogin\/?$/.exec(p);
    if (al && req.method === 'GET') {
      const co = (al[1] && byId(al[1])) || domainCo(req.headers.host) || (SINGLE ? COMPANIES[0] : null);
      if (!co) return send(res, 404, 'Not found');
      return send(res, 200, appLoginPage(co, env), { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    }
    const cm = /^\/(?:(ft|ht)\/)?c(?:\/(manifest\.webmanifest|sw\.js))?\/?$/.exec(p);
    if (cm && req.method === 'GET') {
      const co = (cm[1] && byId(cm[1])) || byId(String(url.searchParams.get('co') || '')) || domainCo(req.headers.host) || (SINGLE ? COMPANIES[0] : null);
      if (!co) return send(res, 302, '', { location: '/' + COMPANIES[0].id + '/c' });
      if (cm[2] === 'sw.js') { // opens the customer app instantly (even while the server wakes up) + "your clothes are ready" messages
        const base = (SINGLE ? '' : '/' + co.id) + '/c';
        const shell = [base, '/css/customer.css', '/js/customer.js', '/config.js', co.appIcon, co.logo, co.logoFull].filter(Boolean);
        res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache', 'service-worker-allowed': base });
        return res.end(`const CACHE='c-shell-${co.id}-2',BASE='${base}',SHELL=${JSON.stringify(shell)};
const good=r=>r&&r.ok&&r.headers.get('x-ft-app')==='1';
async function fresh(req){const c=await caches.open(CACHE);try{const r=await fetch(req,{cache:'no-store'});if(good(r)){await c.put(req,r.clone());}return r}catch(e){return null}}
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(Promise.all(SHELL.map(u=>fresh(new Request(u)))))});
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('c-shell-${co.id}')&&k!==CACHE)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{const req=e.request,u=new URL(req.url);
  if(req.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/')||u.pathname.startsWith('/pay/'))return;
  const nav=req.mode==='navigate';
  if(nav&&u.pathname!==BASE&&u.pathname!==BASE+'/')return;
  const key=nav?new Request(BASE):req;
  e.respondWith((async()=>{const c=await caches.open(CACHE);const hit=await c.match(key,{ignoreSearch:nav});
    const net=fresh(key);
    if(hit){e.waitUntil(net);return hit}
    const r=await net;return r||new Response('Offline',{status:503})})());
});
self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{}}catch(x){d={title:${JSON.stringify(co.brand || co.name)},body:e.data?e.data.text():''}}
  e.waitUntil(self.registration.showNotification(d.title||${JSON.stringify(co.brand || co.name)},{body:d.body||'',icon:${JSON.stringify(co.appIcon)},badge:${JSON.stringify(co.appIcon)},tag:d.tag||undefined,renotify:!!d.tag,vibrate:[120,60,120],data:{url:d.url||BASE}}));
});
self.addEventListener('notificationclick',e=>{e.notification.close();const url=(e.notification.data&&e.notification.data.url)||BASE;
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{for(const c of cs){if(c.url.includes(BASE)&&'focus' in c){c.navigate&&c.navigate(url);return c.focus()}}return self.clients.openWindow(url)}));
});`);
      }
      if (cm[2]) { const base = (SINGLE ? '' : '/' + co.id) + '/c'; return send(res, 200, { name: co.name, short_name: co.brand || co.name, start_url: base, scope: base, display: 'standalone', background_color: co.theme.nav, theme_color: co.theme.nav, icons: [{ src: co.appIcon, sizes: '1024x1024', type: 'image/png', purpose: 'any' }] }, { 'content-type': 'application/manifest+json' }); }
      return serveCustomer(res, co);
    }
    if (p.startsWith('/api/c/') || p.startsWith('/pay/')) {
      if (dbError) return send(res, 503, { error: 'The shop server is starting — please try again in a moment.' });
      if (await custHandle(req, res, url, p)) return;
    }

    // each company's own link: /ht and /ft open that shop directly
    const entry = /^\/(ft|ht)\/?$/i.exec(p);
    if (entry && req.method === 'GET') {
      if (!byId(entry[1].toLowerCase())) return send(res, 302, '', { location: '/' + url.search }); // that shop is a separate app
      if (p.endsWith('/')) return send(res, 301, '', { location: p.replace(/\/+$/, '') + url.search });
      return serveIndex(res, domainCo(req.headers.host) || byId(entry[1].toLowerCase()));
    }
    if (req.method === 'GET' && (p === '/' || p === '/index.html')) return serveIndex(res, domainCo(req.headers.host) || (SINGLE ? COMPANIES[0] : null));

    if (p === '/config.js') { const dc = domainCo(req.headers.host) || (SINGLE ? COMPANIES[0] : null); return send(res, 200, `window.FT_CONFIG=${JSON.stringify({ googleClientId: env.GOOGLE_CLIENT_ID || '', googleClientIds: Object.fromEntries(COMPANIES.map((c) => [c.id, env['GOOGLE_CLIENT_ID_' + c.id.toUpperCase()] || env.GOOGLE_CLIENT_ID || ''])), companies: COMPANIES.map(publicInfo), lockCompany: dc ? dc.id : '' })};`, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache' }); }

    // optional: keep the Claude connector working if BRIDGE_KEY is set (Fast Technology)
    if (env.BRIDGE_KEY && env.BRIDGE_KEY.length >= 16 && p === `/mcp/${env.BRIDGE_KEY}`) {
      if (req.method !== 'POST') return send(res, 405, 'Use POST (MCP).');
      const out = await handleRpc(ENV.get('ft'), await readJson(req));
      return out === null ? send(res, 202, '') : send(res, 200, out);
    }

    if (p.startsWith('/api/')) {
      if (dbError) return send(res, 503, { error: 'The server is starting up — try again in a moment. ' + (dbError === 'Starting up…' ? '' : dbError) });

      if (p === '/api/auth/google' && req.method === 'POST') {
        const b = await readJson(req);
        let g; try { g = await verifyGoogle(env, b.credential); } catch (e) { return send(res, 401, { error: e.message }); }
        const prev = docs.get('_users', g.id) || {};
        await docs.put('_users', g.id, { ...prev, email: g.email, name: g.name, picture: g.picture, lastSignIn: Date.now(), firstSeen: prev.firstSeen || Date.now() });
        const mine = rolesFor({ ...g, uid: g.id }).filter((x) => x.role === 'admin');
        if (!mine.length) {
          for (const c of COMPANIES) await logEvent(scopes.get(c.id), { type: 'signin', ok: false, who: g.email, how: 'Google', note: 'not an admin', device: deviceName(req.headers['user-agent']), ip: clientIp(req) }).catch(() => {});
          return send(res, 403, { error: 'not_allowed', email: g.email, name: g.name });
        }
        const sid = await openSession(docs, sessInfo(req, { kind: 'admin', uid: g.id, email: g.email, name: g.name, cos: mine.map((x) => x.c.id) }));
        for (const x of mine) await logEvent(scopes.get(x.c.id), { type: 'signin', ok: true, who: g.name || g.email, email: g.email, how: 'Google (admin)', device: deviceName(req.headers['user-agent']), ip: clientIp(req), sid });
        return send(res, 200, { token: makeToken(env, g, Date.now(), { kind: 'admin', sid }), companies: mine.map((x) => x.c.id) });
      }

      // workers: the sign-in screen lists names (no secrets), then the PIN is checked here
      if (p === '/api/staff-login' && req.method === 'GET') {
        const co = byId(String(url.searchParams.get('co') || '')) || domainCo(req.headers.host) || (SINGLE ? COMPANIES[0] : null);
        if (!co) return send(res, 400, { error: 'Choose a shop' });
        const D = scopes.get(co.id), s = D.get('settings', 'shop') || {};
        const staff = D.list('staff').filter((x) => x.active !== false && !x.admin && x.pinHash).sort((a, b) => String(a.name).localeCompare(String(b.name)))
          .map((x) => ({ id: x.id, name: x.name, role: x.role || '', pinLen: +x.pinLen || 0, photo: x.photo && String(x.photo).length < 200000 ? x.photo : '', locked: !!x.locked }));
        return send(res, 200, { company: co.id, staff, hoursOn: !!(s.secure && s.secure.hoursOn), from: s.secure && s.secure.from, to: s.secure && s.secure.to });
      }
      if (p === '/api/auth/pin' && req.method === 'POST') {
        const b = await readJson(req); const ip = clientIp(req);
        const co = byId(String(b.co || '')) || domainCo(req.headers.host) || (SINGLE ? COMPANIES[0] : null);
        if (!co) return send(res, 400, { error: 'Choose a shop' });
        const D = scopes.get(co.id), stId = String(b.staffId || ''), st0 = stId && D.get('staff', stId), st = st0 ? { ...st0, id: stId } : null;
        if (!st || st.active === false || st.admin || !st.pinHash) return send(res, 403, { error: 'This name cannot sign in here.' });
        if (st.locked) return send(res, 403, { error: 'Your account is locked. Ask the owner.' });
        if (!ipAllowed(ip)) return send(res, 429, { error: 'Too many tries from this device. Wait 10 minutes.' });
        const ps = pinState(docs, co.id, st.id);
        if (ps.until && ps.until > Date.now()) return send(res, 423, { error: `Too many wrong PINs. Try again after ${new Date(ps.until).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Dar_es_Salaam' })}.`, until: ps.until });
        noteIpTry(ip);
        if (pinHash(String(b.pin || '')) !== st.pinHash) {
          const r = await pinFailed(docs, co.id, st.id);
          await logEvent(D, { type: 'signin', ok: false, who: st.name, staffId: st.id, how: 'PIN', note: r.locked ? 'locked for 15 minutes' : 'wrong PIN', device: deviceName(req.headers['user-agent']), ip });
          if (r.locked) { alertAdmins(co, '🔐 Too many wrong PINs', `${st.name} — locked for 15 minutes (${deviceName(req.headers['user-agent'])})`); return send(res, 423, { error: `Too many wrong PINs — locked for 15 minutes. The owner has been told.` }); }
          return send(res, 401, { error: `Wrong PIN — ${r.left} ${r.left === 1 ? 'try' : 'tries'} left`, left: r.left });
        }
        if (!withinHours(D.get('settings', 'shop'), st)) {
          await logEvent(D, { type: 'signin', ok: false, who: st.name, staffId: st.id, how: 'PIN', note: 'outside working hours', device: deviceName(req.headers['user-agent']), ip });
          return send(res, 403, { error: 'Sign-in is closed outside working hours.' });
        }
        await pinOk(docs, co.id, st.id);
        const uid = `s_${co.id}_${st.id}`;
        const sid = await openSession(docs, sessInfo(req, { kind: 'staff', uid, co: co.id, staffId: st.id, name: st.name }));
        await logEvent(D, { type: 'signin', ok: true, who: st.name, staffId: st.id, how: 'PIN', device: deviceName(req.headers['user-agent']), ip, sid });
        return send(res, 200, { token: makeToken(env, { id: uid }, Date.now(), { kind: 'staff', co: co.id, staffId: st.id, sid }), company: co.id, staffId: st.id, name: st.name });
      }

      const w = who(req, url);
      if (!w) return send(res, 401, { error: 'Please sign in again.' });
      const askedCo = String(req.headers['x-company'] || url.searchParams.get('co') || '');
      if (askedCo && w.co && askedCo !== w.co.id && p !== '/api/me') return send(res, 409, { error: 'company_changed' });
      if (p === '/api/auth/signout' && req.method === 'POST') { await revokeSessions(docs, (s) => s.id === w.sid, 'self'); return send(res, 200, { ok: true }); }
      if (!w.role) return send(res, 403, { error: 'not_allowed', email: w.user.email, kind: w.kind });
      const { user, role, co } = w;
      const D = scopes.get(co.id), E = ENV.get(co.id);

      // admins sign in with Google once per device: their pass quietly renews itself while they use the app
      const renew = w.kind === 'admin' && w.tok && Date.now() - (+w.tok.iat || 0) > 7 * 86400e3 ? makeToken(env, { id: w.tok.uid, email: w.tok.email }, Date.now(), { kind: 'admin', sid: w.sid }) : undefined;
      if (p === '/api/me') return send(res, 200, { renew, kind: w.kind, staffId: user.staffId || '', user: { id: user.id, email: user.email, name: user.name, picture: user.picture }, role, company: publicInfo(co), companies: w.mine.map((x) => ({ ...publicInfo(x.c), role: x.role })), alertsLink: role === 'admin' ? alertsLink(co) : '', db: docs.kind });

      // shop side mobile money: send a PIN prompt to the customer's phone (Snippe)
      if (p === '/api/shop/pay' && req.method === 'POST') {
        const b = await readJson(req);
        const by = user.name || user.email || (role === 'admin' ? 'Admin' : 'Staff');
        try { return send(res, 200, { ok: true, ...(await custHandle.shopPay(co, req, { orderId: b.orderId, phone: b.phone, amount: b.amount, by })) }); }
        catch (e) { return send(res, 400, { error: e.message }); }
      }
      const spm = /^\/api\/shop\/pay\/([A-Za-z0-9]+)$/.exec(p);
      if (spm) { const st = await custHandle.shopPayStatus(co, spm[1]); return st ? send(res, 200, st) : send(res, 404, { error: 'Not found' }); }
      if (p === '/api/shop/pay-status') return send(res, 200, { enabled: custHandle.payEnabled(co) });

      if (p === '/api/stream') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' });
        const c = { res, user, role, co, sid: w.sid };
        clients.add(c); sse(res, 'init', snapshotFor(c));
        req.on('close', () => clients.delete(c));
        return;
      }

      const m = /^\/api\/doc\/([^/]+)\/([^/]+)$/.exec(p);
      if (m) {
        const coll = decodeURIComponent(m[1]), id = decodeURIComponent(m[2]);
        if (!validColl(coll) || !validId(id)) return send(res, 400, { error: 'Bad document path' });
        if (req.method === 'GET') return canRead(role, user.id, coll, id) ? send(res, 200, { data: forRole(coll, D.get(coll, id), role) }) : send(res, 403, { error: 'forbidden' });
        if (!canWrite(role, user.id, coll, id)) return send(res, 403, { error: 'forbidden', code: 'invalid_argument' });
        const before = D.get(coll, id);
        let data = null;
        if (req.method === 'PUT') { const b = await readJson(req); data = b.data || {};
          if (coll === 'staff' && role !== 'admin') return send(res, 403, { error: 'forbidden' });
          if (coll === 'settings' && before) for (const k of ['adminPinHash', 'ownerPhones', 'alertsLink', 'pushDevices', 'reportEmail']) if (data[k] === undefined && before[k] !== undefined && role !== 'admin') data[k] = before[k];
          await D.put(coll, id, data); }
        else if (req.method === 'DELETE') await D.del(coll, id);
        else return send(res, 405, { error: 'Method not allowed' });
        if (coll === 'orders') custHandle.orderChanged(co, before, data);
        if (coll === 'deliveries') custHandle.deliveryChanged(co, before, data);
        const ch = describeChange(coll, before, data);
        if (ch) logEvent(D, { type: 'activity', who: user.name || user.email, role, ...ch, coll, docId: id }).catch(() => {});
        if (coll === 'staff' && before && data && (data.locked || data.active === false || data.pinHash !== before.pinHash || data.admin !== before.admin))
          revokeSessions(docs, (s) => s.kind === 'staff' && s.co === co.id && s.staffId === id, user.name).catch(() => {}); // locked, removed or PIN changed: sign them out everywhere
        return send(res, 200, { ok: true });
      }

      if (p === '/api/receipt-image' && req.method === 'POST') {
        const b = await readJson(req);
        if (!validPub(b.pub) || !pubIdx.get(co.id).find(b.pub)) return send(res, 404, { error: 'Order not found' });
        const mm = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(b.image || ''));
        if (!mm || mm[1].length > 1600000) return send(res, 400, { error: 'Bad picture' });
        await docs.putBlob('rc:' + b.pub, mm[1]);
        return send(res, 200, { ok: true, url: `${siteFor(co, req)}/r/${b.pub}.jpg?v=${Date.now().toString(36)}` });
      }

      // ---- Security area (admins only) ----
      if (p.startsWith('/api/security/')) {
        if (role !== 'admin') return send(res, 403, { error: 'Admins only' });
        const mineSess = (s) => (s.kind === 'staff' ? s.co === co.id : (s.cos || []).includes(co.id));
        if (p === '/api/security/overview') {
          const sessions = docs.list('_sessions').filter((s) => !s.revoked && mineSess(s)).sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0))
            .map((s) => ({ id: s.id, kind: s.kind, name: s.name || s.email, email: s.email || '', staffId: s.staffId || '', device: s.device, ip: s.ip, at: s.at, lastSeen: s.lastSeen, me: s.id === w.sid }));
          const lockouts = D.list('staff').map((x) => ({ x, st: pinState(docs, co.id, x.id) })).filter(({ st }) => st.until > Date.now() || st.fails > 0)
            .map(({ x, st }) => ({ staffId: x.id, name: x.name, fails: st.fails || 0, until: st.until || 0 }));
          return send(res, 200, { sessions, lockouts, signins: listEvents(D, { type: 'signin', limit: 200 }), activity: listEvents(D, { type: 'activity', limit: 300 }), maxTries: PIN_MAX_TRIES });
        }
        if (p === '/api/security/revoke' && req.method === 'POST') {
          const b = await readJson(req);
          const n = await revokeSessions(docs, (s) => mineSess(s) && (b.all ? s.id !== w.sid && s.kind === 'staff' : b.sid ? s.id === b.sid : b.staffId ? s.kind === 'staff' && s.staffId === b.staffId : false), user.name);
          await logEvent(D, { type: 'activity', who: user.name, role, action: 'signed out', what: b.all ? 'all worker devices' : b.staffId ? 'a worker on all devices' : 'a device', coll: 'sessions' });
          return send(res, 200, { ok: true, count: n });
        }
        if (p === '/api/security/unlock' && req.method === 'POST') { const b = await readJson(req); await pinOk(docs, co.id, String(b.staffId || '')); return send(res, 200, { ok: true }); }
        return send(res, 404, { error: 'Not found' });
      }

      if (p === '/api/ticket' && req.method === 'POST') { const t = nextTicket(D, co.short); await t.save; return send(res, 200, { ticket: t.ticket }); }

      if (p === '/api/lease' && req.method === 'POST') { const b = await readJson(req); return send(res, 200, acquireLease(`${co.id}/${b.coll}/${b.id}`, String(b.holder || user.id), b.ttlMs)); }

      if (p === '/api/profiles' && req.method === 'POST') {
        const b = await readJson(req); const out = {};
        for (const id of (Array.isArray(b.ids) ? b.ids : []).slice(0, 300)) { const u = docs.get('_users', String(id)); if (u) out[id] = { name: u.name, avatarUrl: u.picture || '' }; }
        return send(res, 200, out);
      }

      if (p === '/api/tool' && req.method === 'POST') {
        const b = await readJson(req); const tool = String(b.tool || '');
        if (tool === 'send_daily_report') {
          if (role !== 'admin') return send(res, 403, { error: 'Only the admin can do this' });
          try { return send(res, 200, { payload: await runDaily({ force: true, co }) }); } catch (e) { return send(res, 400, { error: e.message }); }
        }
        if (!canUseTool(role, tool)) return send(res, 403, { error: 'This account may not use ' + tool });
        if (tool === 'send_template' && !E.WA_PHONE_ID) return send(res, 400, { error: `WhatsApp is not set up for ${co.name} yet (WA_PHONE_ID${co.prefix ? '_' + co.id.toUpperCase() : ''} on Render).` });
        try { return send(res, 200, { payload: await callTool(E, tool, b.args || {}) }); }
        catch (e) { return send(res, 400, { error: e.message }); }
      }

      return send(res, 404, { error: 'Not found' });
    }

    if (req.method === 'GET' && serveStatic(res, p)) return;
    if (req.method === 'GET' && !path.extname(p)) return serveIndex(res, domainCo(req.headers.host) || (SINGLE ? COMPANIES[0] : null));
    return send(res, 404, 'Not found');
  } catch (e) {
    if (!res.headersSent) return send(res, e.status || 500, { error: e.status ? e.message : 'Server error' });
    console.error(e);
  }
});

if (process.env.NODE_ENV !== 'test') { initDb(); server.listen(PORT, () => console.log(`Fast Technology / High Technology listening on :${PORT}`)); }
