/**
 * The customer app (/c): customers sign in with Google, link their account to their customer
 * record (by scanning the QR on a receipt, or ticket number + phone), see their orders and
 * receipts, and pay their balance with mobile money.
 *
 * Customers have their own pass (kind "customer"); it can never read shop data — only their own
 * orders, through the routes below.
 */
import { orderTotals } from './orderpage.js';
import { sameEmail } from './auth.js';
import { sendPush } from './push.js';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { PROVIDERS, methodFor, localPhone, payConfig, startMobilePayment, paymentStatus, newPayRef, readWebhook } from './payments.js';

const normPhone = (p) => localPhone(p).slice(-9);
/* the same starting price list the shop app uses until the owner saves their own */
let DEFAULT_PRICES = [];
try {
  const src = fs.readFileSync(new URL('../public/js/core.js', import.meta.url), 'utf8');
  const i = src.indexOf('priceList:['); let depth = 0, j = i + 'priceList:'.length;
  for (; j < src.length; j++) { if (src[j] === '[') depth++; else if (src[j] === ']' && --depth === 0) break; }
  DEFAULT_PRICES = Function('return ' + src.slice(i + 'priceList:'.length, j + 1))();
} catch (e) { DEFAULT_PRICES = []; }
const ymd = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Dar_es_Salaam' }).format(d);
const clean = (v, n = 200) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const mask = (p) => { const l = localPhone(p); return l.length >= 7 ? l.slice(0, 4) + '•••' + l.slice(-3) : ''; };

export function customerRoutes(d) {
  const { env, docs, scopes, COMPANIES, byId, domainCo, SINGLE, ENV, send, readJson, verifyGoogle, makeToken, readToken, openSession, checkSession, revokeSessions, logEvent, notifyAll, pubIdx, deviceName, clientIp, publicInfo, siteFor } = d;
  const linkTries = new Map();
  const appCodes = new Map(); // one-time codes: browser sign-in -> native app (code -> { token, exp })

  function pickCo(req, url, b) {
    return byId(String((b && b.co) || url.searchParams.get('co') || req.headers['x-company'] || '')) || domainCo(req.headers.host) || (SINGLE ? COMPANIES[0] : null);
  }
  function custWho(req, url) {
    const h = req.headers.authorization || ''; const t = h.startsWith('Bearer ') ? h.slice(7) : url.searchParams.get('t');
    const p = readToken(env, t);
    if (!p || p.kind !== 'customer' || !p.sid || !checkSession(docs, p.sid)) return null;
    const co = byId(p.co); if (!co) return null;
    const D = scopes.get(co.id);
    const cust = D.list('customers').find((c) => c.gid === p.uid) || null;
    const u = docs.get('_users', p.uid) || {};
    return { uid: p.uid, sid: p.sid, co, D, cust, user: { name: u.name || '', email: u.email || p.email || '', picture: u.picture || '' } };
  }
  const settingsOf = (D) => D.get('settings', 'shop') || {};
  function points(D, cid) {
    const L = settingsOf(D).loyalty || {}; if (!L.enabled || !cid) return null;
    let paid = 0, used = 0;
    for (const o of D.list('orders')) { if (o.customerId !== cid || o.status === 'cancelled') continue; used += +o.pointsUsed || 0; if (!o.accountId) paid += orderTotals(o).paid; }
    return Math.max(0, Math.floor(paid / Math.max(1, +L.spendPerPoint || 1000)) - used);
  }
  function orderOut(o, s) {
    const t = orderTotals(o); const b = (s.branches || []).find((x) => x.id === o.branchId);
    return {
      id: o.id, ticket: o.ticket, status: o.status, statusAt: o.statusAt || {}, dueDate: o.dueDate || '', createdAt: o.createdAt || 0, pub: o.pub || '', express: !!o.express, branch: b ? b.name : '',
      items: (o.items || []).map((i) => ({ garment: i.garment, qty: i.qty, service: i.service, price: i.price })),
      total: t.total, paid: t.paid, bal: o.accountId ? 0 : Math.max(0, t.bal), onAccount: !!o.accountId,
      payments: (o.payments || []).map((p) => ({ amount: p.amount, method: p.method, at: p.at })),
      rating: o.rating ? { stars: o.rating.stars, comment: o.rating.comment || '' } : null
    };
  }
  async function linkTo(w, o) {
    const D = w.D; let cust = o.customerId ? D.get('customers', o.customerId) : null; let cid = o.customerId;
    if (!cust) { // older orders without a customer record: find by phone or create one
      const match = D.list('customers').find((c) => c.phone && normPhone(c.phone) === normPhone(o.phone));
      if (match) { cid = match.id; cust = match; } else { cid = 'c' + Date.now().toString(36); cust = { name: o.customerName || 'Customer', phone: o.phone || '', createdAt: Date.now() }; }
    }
    if (cust.gid && cust.gid !== w.uid) return { error: 'This customer is already linked to another Google account. Please ask the shop.' };
    for (const other of D.list('customers')) if (other.gid === w.uid && other.id !== cid) { const { id, ...rest } = other; await D.put('customers', id, { ...rest, gid: '', gemail: '' }); }
    const { id: _i, ...rest } = cust;
    await D.put('customers', cid, { ...rest, gid: w.uid, gemail: w.user.email, linkedAt: Date.now() });
    await logEvent(D, { type: 'activity', who: (cust.name || 'Customer') + ' (customer app)', role: 'customer', action: 'linked', what: `customer app account ${w.user.email}`, coll: 'customers', docId: cid });
    return { ok: true };
  }

  /** Checks one payment with Snippe and, if it is completed, adds it to the order (only once). */
  const settling = new Set();
  async function settle(co, ref) {
    const D = scopes.get(co.id), E = ENV.get(co.id);
    let pr = D.get('_payreq', ref); if (!pr) return 'unknown';
    if (pr.status !== 'pending' || !pr.reference) return pr.status;
    if (settling.has(ref)) return 'pending'; settling.add(ref);
    try {
      const st = await paymentStatus(E, co, pr.reference);
      pr = D.get('_payreq', ref); if (pr.status !== 'pending') return pr.status;
      if (st.status === 'pending') return 'pending';
      if (st.status !== 'completed') { await D.put('_payreq', ref, { ...pr, status: 'failed', doneAt: Date.now(), note: st.status }); return 'failed'; }
      if (st.amount && st.amount < pr.amount) { await D.put('_payreq', ref, { ...pr, status: 'short', doneAt: Date.now(), got: st.amount }); return 'short'; }
      await D.put('_payreq', ref, { ...pr, status: 'paid', doneAt: Date.now() });
      const o = D.get('orders', pr.orderId);
      if (o) {
        const pay = { amount: pr.amount, method: methodFor(pr.phone), at: Date.now(), by: pr.by || 'Customer app', ref: pr.reference, phone: pr.phone, alert: { st: 'sent', at: Date.now() } };
        await D.put('orders', pr.orderId, { ...o, payments: [...(o.payments || []), pay] });
        await logEvent(D, { type: 'activity', who: pr.by ? pr.by + ' (Snippe request)' : (o.customerName || 'Customer') + ' (customer app)', role: pr.by ? 'staff' : 'customer', action: 'paid', what: `${pr.amount} on ${o.ticket} with ${pay.method} (Snippe ${pr.reference})`, coll: 'orders', docId: pr.orderId });
        try { await notifyAll(E, { title: `💳 TSh ${pr.amount.toLocaleString('en-US')} · ${pay.method}`, body: `${o.ticket} · ${o.customerName || ''}\nPaid in the customer app`, tag: 'pay-' + ref }); } catch (e) { /* no devices */ }
      }
      return 'paid';
    } finally { settling.delete(ref); }
  }

  /* ---- notifications to customers' phones ---- */
  const vapid = (E) => ({ publicKey: E.VAPID_PUBLIC_KEY, privateKey: E.VAPID_PRIVATE_KEY, subject: E.VAPID_SUBJECT || (E.MAIL_FROM ? 'mailto:' + E.MAIL_FROM : 'mailto:admin@example.com') });
  async function pushCustomer(co, uid, payload) {
    const E = ENV.get(co.id); if (!uid || !E.VAPID_PUBLIC_KEY || !E.VAPID_PRIVATE_KEY) return 0;
    const D = scopes.get(co.id); let n = 0;
    for (const d of D.list('_cpush').filter((x) => x.uid === uid)) {
      try { const r = await sendPush(d.sub, payload, vapid(E)); if (r.ok) n++; else if (r.gone) await D.del('_cpush', d.id); } catch (e) { /* phone offline */ }
    }
    return n;
  }
  const base = (co) => (SINGLE ? '' : '/' + co.id) + '/c';
  /** Called by the server after staff change an order: tells the customer when their clothes move along. */
  async function orderChanged(co, before, after) {
    if (!after || !after.customerId) return;
    const was = before ? before.status : '', now = after.status;
    if (was === now) return;
    const c = scopes.get(co.id).get('customers', after.customerId); if (!c || !c.gid) return;
    const sw = c.lang === 'sw';
    const msg = {
      received: sw ? [`Tumepokea nguo zako 🧺`, `Tiketi ${after.ticket} · tayari ${after.dueDate || ''}`] : [`We've got your clothes 🧺`, `Ticket ${after.ticket} · ready by ${after.dueDate || 'soon'}`],
      processing: sw ? [`Nguo zako zinasafishwa 🫧`, `Tiketi ${after.ticket}`] : [`Your clothes are being cleaned 🫧`, `Ticket ${after.ticket}`],
      ready: sw ? [`Nguo zako ziko tayari! 🎉`, `Tiketi ${after.ticket} — karibu uchukue`] : [`Your clothes are ready! 🎉`, `Ticket ${after.ticket} — come and pick up`],
      collected: sw ? [`Asante kwa kuja 🙏`, `Tiketi ${after.ticket} imechukuliwa. Tupe maoni yako`] : [`Thank you for coming 🙏`, `Ticket ${after.ticket} collected. Tell us how we did`]
    }[now];
    if (!msg) return;
    await pushCustomer(co, c.gid, { title: msg[0], body: msg[1], url: base(co) + '#orders', tag: 'o-' + (after.ticket || '') });
  }
  async function deliveryChanged(co, before, after) {
    if (!after || !after.fromApp || !after.customerId) return;
    const c = scopes.get(co.id).get('customers', after.customerId); if (!c || !c.gid) return; const sw = c.lang === 'sw';
    let m = null;
    if (after.status === 'done' && (!before || before.status !== 'done')) m = after.type === 'pickup' ? (sw ? ['Tumechukua nguo zako 🛵', 'Tutakujulisha zikiwa tayari'] : ['We picked up your clothes 🛵', "We'll tell you when they're ready"]) : (sw ? ['Nguo zako zimefika 🎁', 'Asante kwa kutuchagua'] : ['Your clothes were delivered 🎁', 'Thank you for choosing us']);
    else if (before && after.status !== 'done' && (before.date !== after.date || before.time !== after.time || (!before.confirmed && after.confirmed))) m = sw ? ['Ombi lako limethibitishwa ✅', `${after.date} ${after.time || ''}`] : ['Your request is confirmed ✅', `${after.date} ${after.time || ''}`];
    if (m) await pushCustomer(co, c.gid, { title: m[0], body: m[1], url: base(co) + '#home', tag: 'd-' + after.date });
  }

  const handle = async function handle(req, res, url, p) {
    if (!(p.startsWith('/api/c/') || p.startsWith('/pay/'))) return false;

    // Snippe tells us a payment changed — we then ask Snippe itself for the real status
    const cb = /^\/pay\/snippe\/([A-Za-z0-9_-]{16,})$/.exec(p);
    if (cb && req.method === 'POST') {
      if (!env.PAY_CALLBACK_KEY || cb[1] !== env.PAY_CALLBACK_KEY) { send(res, 404, 'Not found'); return true; }
      const body = await readJson(req); const h = readWebhook(body);
      for (const co of COMPANIES) {
        const D = scopes.get(co.id);
        const ref = (h.ref && D.get('_payreq', h.ref) && h.ref) || (D.list('_payreq').find((x) => x.reference && x.reference === h.reference) || {}).id;
        if (!ref) continue;
        try { const st = await settle(co, ref); send(res, 200, { ok: true, status: st }); } catch (e) { send(res, 502, { ok: false }); }
        return true;
      }
      send(res, 200, { ok: false, error: 'unknown reference' }); return true;
    }

    // the Android app signs in through the browser, then swaps a short one-time code for its own pass
    if (p === '/api/c/app/exchange' && req.method === 'POST') {
      const b = await readJson(req); const c = appCodes.get(String(b.code || ''));
      appCodes.delete(String(b.code || ''));
      if (!c || c.exp < Date.now()) { send(res, 400, { error: 'This sign-in link has expired. Please sign in again.' }); return true; }
      send(res, 200, { token: c.token, co: c.co }); return true;
    }

    if (p === '/api/c/auth/google' && req.method === 'POST') {
      const b = await readJson(req); const co = pickCo(req, url, b);
      if (!co) { send(res, 400, { error: 'Choose a shop' }); return true; }
      let g; try { g = await verifyGoogle(env, b.credential); } catch (e) { send(res, 401, { error: e.message }); return true; }
      const prev = docs.get('_users', g.id) || {};
      await docs.put('_users', g.id, { ...prev, email: g.email, name: g.name, picture: g.picture, lastSignIn: Date.now(), firstSeen: prev.firstSeen || Date.now() });
      const D = scopes.get(co.id);
      if (!D.list('customers').some((c) => c.gid === g.id)) { // staff may have saved the customer's Gmail on their record
        const m = D.list('customers').find((c) => c.email && sameEmail(c.email) === sameEmail(g.email) && !c.gid);
        if (m) { const { id, ...rest } = m; await D.put('customers', id, { ...rest, gid: g.id, gemail: g.email, linkedAt: Date.now() }); }
      }
      const sid = await openSession(docs, { kind: 'customer', uid: g.id, co: co.id, name: g.name, email: g.email, device: deviceName(req.headers['user-agent']), ip: clientIp(req) });
      send(res, 200, { token: makeToken(env, g, Date.now(), { kind: 'customer', co: co.id, sid }) }); return true;
    }

    const w = custWho(req, url);
    if (!w) { send(res, 401, { error: 'Please sign in again.' }); return true; }
    const s = settingsOf(w.D);

    if (p === '/api/c/me') {
      const pc = payConfig(ENV.get(w.co.id), w.co);
      send(res, 200, {
        company: publicInfo(w.co), account: w.user,
        customer: w.cust ? { id: w.cust.id, name: w.cust.name, phone: mask(w.cust.phone), points: points(w.D, w.cust.id), rawPhone: localPhone(w.cust.phone) } : null,
        shop: { name: s.shopName || w.co.name, phone: s.phone || '', address: s.address || '', methods: s.methods || [], lipa: s.lipa || s.lipaNumbers || '', hours: s.hours || '', turnaround: +s.turnaround || 3, expressPct: s.expressPct ?? 50, stages: !!s.trackStages,
          branches: (s.branches || []).map((b) => ({ name: b.name, city: b.city || '', phone: b.phone || '' })) },
        prices: ((s.priceList && s.priceList.length) ? s.priceList : DEFAULT_PRICES).map((x) => ({ cat: x.cat || 'Other', name: x.name, prices: x.prices || {} })),
        offers: w.D.list('promos').filter((x) => x.active !== false && !x.hideInApp && (!x.expires || x.expires >= ymd()) && (!x.starts || x.starts <= ymd())).map((x) => ({ code: x.code, description: x.description || '', type: x.type, value: +x.value || 0, minSpend: +x.minSpend || 0, expires: x.expires || '' })),
        loyalty: (() => { const L = { enabled: true, spendPerPoint: 1000, pointValue: 20, minRedeem: 100, ...(s.loyalty || {}) }; return L.enabled ? { spendPerPoint: +L.spendPerPoint, pointValue: +L.pointValue, minRedeem: +L.minRedeem } : null; })(),
        profile: w.cust ? { name: w.cust.name || '', address: w.cust.address || '', birthday: w.cust.birthday || '', lang: w.cust.lang || '' } : null,
        pickups: w.cust ? w.D.list('deliveries').filter((x) => x.customerId === w.cust.id && x.status !== 'cancelled' && (x.status !== 'done' || Date.now() - (x.doneAt || 0) < 3 * 86400e3)).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))).slice(0, 20).map((x) => ({ id: x.id, type: x.type, date: x.date, time: x.time || '', address: x.address || '', status: x.status, confirmed: !!x.confirmed || !x.fromApp, ticket: x.ticket || '', notes: x.notes || '' })) : [],
        push: ENV.get(w.co.id).VAPID_PUBLIC_KEY || '',
        app: { android: `/apk/${w.co.id === 'ht' ? 'high' : 'fast'}-technology.apk` },
        pay: { enabled: pc.enabled && !!env.PAY_CALLBACK_KEY, test: pc.test, providers: PROVIDERS.map((x) => x.label) }
      }); return true;
    }
    if (p === '/api/c/app/code' && req.method === 'POST') {
      for (const [k, v] of appCodes) if (v.exp < Date.now()) appCodes.delete(k);
      const code = crypto.randomBytes(18).toString('base64url');
      const h = req.headers.authorization || ''; const tok = h.startsWith('Bearer ') ? h.slice(7) : '';
      appCodes.set(code, { token: tok, co: w.co.id, exp: Date.now() + 5 * 60000 });
      send(res, 200, { code }); return true;
    }
    if (p === '/api/c/signout' && req.method === 'POST') { await revokeSessions(docs, (x) => x.id === w.sid, 'self'); send(res, 200, { ok: true }); return true; }

    if (p === '/api/c/link' && req.method === 'POST') {
      const b = await readJson(req);
      const k = w.sid; const tries = (linkTries.get(k) || []).filter((t) => Date.now() - t < 3600e3);
      if (tries.length >= 10) { send(res, 429, { error: 'Too many tries. Please wait an hour or ask the shop.' }); return true; }
      tries.push(Date.now()); linkTries.set(k, tries);
      let o = null;
      if (b.pub) { const f = pubIdx.get(w.co.id) && pubIdx.get(w.co.id).find(String(b.pub)); o = f || null; }
      else if (b.ticket && b.phone) {
        const tk = String(b.ticket).toUpperCase().replace(/\s/g, '');
        o = w.D.list('orders').find((x) => String(x.ticket).toUpperCase() === tk && x.phone && normPhone(x.phone) === normPhone(b.phone)) || null;
      }
      if (!o) { send(res, 404, { error: b.pub ? 'That receipt is not from this shop.' : 'No order found with that ticket and phone number.' }); return true; }
      const r = await linkTo(w, o);
      send(res, r.error ? 409 : 200, r); return true;
    }

    if (p === '/api/c/push' && req.method === 'POST') {
      const b = await readJson(req); const sub = b.subscription;
      if (!sub || typeof sub.endpoint !== 'string' || !/^https:\/\//.test(sub.endpoint) || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) { send(res, 400, { error: 'Bad subscription' }); return true; }
      const id = crypto.createHash('sha256').update(sub.endpoint).digest('hex').slice(0, 32);
      if (b.off) await w.D.del('_cpush', id); else await w.D.put('_cpush', id, { uid: w.uid, sub: { endpoint: sub.endpoint, keys: { p256dh: String(sub.keys.p256dh), auth: String(sub.keys.auth) } }, at: Date.now(), device: deviceName(req.headers['user-agent']) });
      send(res, 200, { ok: true }); return true;
    }

    if (!w.cust) { send(res, 403, { error: 'not_linked' }); return true; }

    if (p === '/api/c/profile' && req.method === 'POST') {
      const b = await readJson(req); const c = w.D.get('customers', w.cust.id);
      const next = { ...c };
      if (b.name !== undefined && clean(b.name, 60).length >= 2) next.name = clean(b.name, 60);
      if (b.address !== undefined) next.address = clean(b.address, 200);
      if (b.birthday !== undefined) next.birthday = /^\d{2}-\d{2}$|^\d{4}-\d{2}-\d{2}$/.test(String(b.birthday)) ? String(b.birthday) : '';
      if (b.lang !== undefined) next.lang = b.lang === 'sw' ? 'sw' : 'en';
      await w.D.put('customers', w.cust.id, next); send(res, 200, { ok: true }); return true;
    }

    if (p === '/api/c/pickup' && req.method === 'POST') {
      const b = await readJson(req);
      const type = b.type === 'delivery' ? 'delivery' : 'pickup';
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(b.date)) && b.date >= ymd() ? String(b.date) : '';
      if (!date) { send(res, 400, { error: 'Choose a day (today or later)' }); return true; }
      const address = clean(b.address, 200); if (address.length < 4) { send(res, 400, { error: 'Write your address or a landmark' }); return true; }
      const open = w.D.list('deliveries').filter((x) => x.customerId === w.cust.id && x.fromApp && x.status !== 'done' && x.status !== 'cancelled');
      if (open.length >= 5) { send(res, 429, { error: 'You already have 5 requests waiting. Please wait for the shop.' }); return true; }
      let o = null; if (b.orderId) { o = w.D.get('orders', String(b.orderId)); if (!o || o.customerId !== w.cust.id) o = null; }
      const id = 'app' + Date.now().toString(36) + crypto.randomBytes(2).toString('hex');
      const lat = +b.lat, lng = +b.lng; const geo = isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng) ? { lat: +lat.toFixed(6), lng: +lng.toFixed(6) } : null;
      const rec = { type, date, time: /^\d{2}:\d{2}$/.test(String(b.time)) ? String(b.time) : '', name: w.cust.name || w.user.name, phone: w.cust.phone || '', address: address + (geo ? ` (map: https://maps.google.com/?q=${geo.lat},${geo.lng})` : ''), notes: clean(b.notes, 300), driver: '', status: 'scheduled', fromApp: true, confirmed: false, customerId: w.cust.id, orderId: o ? String(b.orderId) : '', ticket: o ? o.ticket : '', branchId: (o && o.branchId) || '', createdAt: Date.now(), geo };
      await w.D.put('deliveries', id, rec);
      if (!w.cust.address) { const c = w.D.get('customers', w.cust.id); await w.D.put('customers', w.cust.id, { ...c, address }); }
      await logEvent(w.D, { type: 'activity', who: rec.name + ' (customer app)', role: 'customer', action: 'requested', what: `${type === 'pickup' ? 'pickup' : 'delivery'} on ${date} ${rec.time} at ${address}`, coll: 'deliveries', docId: id });
      try { await notifyAll(ENV.get(w.co.id), { title: type === 'pickup' ? '🛵 New pickup request' : '🎁 New delivery request', body: `${rec.name} · ${date} ${rec.time || 'any time'}\n${address}${rec.ticket ? '\nTicket ' + rec.ticket : ''}`, tag: 'req-' + id, urgent: true }); } catch (e) { /* no devices */ }
      send(res, 200, { ok: true, id }); return true;
    }
    if (p === '/api/c/pickup/cancel' && req.method === 'POST') {
      const b = await readJson(req); const d = w.D.get('deliveries', String(b.id || ''));
      if (!d || d.customerId !== w.cust.id || !d.fromApp) { send(res, 404, { error: 'Not found' }); return true; }
      if (d.status === 'done') { send(res, 400, { error: 'This one is already done.' }); return true; }
      await w.D.put('deliveries', String(b.id), { ...d, status: 'cancelled', cancelledAt: Date.now(), cancelledBy: 'customer' });
      try { await notifyAll(ENV.get(w.co.id), { title: '❌ Request cancelled', body: `${d.name} cancelled the ${d.type} on ${d.date}`, tag: 'req-' + b.id }); } catch (e) { /* no devices */ }
      send(res, 200, { ok: true }); return true;
    }
    if (p === '/api/c/rate' && req.method === 'POST') {
      const b = await readJson(req); const o = w.D.get('orders', String(b.orderId || ''));
      if (!o || o.customerId !== w.cust.id) { send(res, 404, { error: 'Order not found' }); return true; }
      const stars = Math.round(+b.stars); if (!(stars >= 1 && stars <= 5)) { send(res, 400, { error: 'Choose 1 to 5 stars' }); return true; }
      if (o.rating) { send(res, 400, { error: 'You already rated this order. Thank you!' }); return true; }
      const rating = { stars, comment: clean(b.comment, 500), at: Date.now() };
      await w.D.put('orders', String(b.orderId), { ...o, rating });
      await logEvent(w.D, { type: 'activity', who: (o.customerName || 'Customer') + ' (customer app)', role: 'customer', action: 'rated', what: `${o.ticket}: ${'★'.repeat(stars)}${rating.comment ? ' — ' + rating.comment : ''}`, coll: 'orders', docId: String(b.orderId) });
      try { await notifyAll(ENV.get(w.co.id), { title: `${'⭐'.repeat(stars)} ${o.customerName || 'Customer'}`, body: `${o.ticket}${rating.comment ? ': ' + rating.comment : ''}`, tag: 'rate-' + b.orderId, urgent: stars <= 2 }); } catch (e) { /* no devices */ }
      send(res, 200, { ok: true }); return true;
    }

    if (p === '/api/c/orders') {
      const list = w.D.list('orders').filter((o) => o.customerId === w.cust.id && o.status !== 'draft').sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 100);
      send(res, 200, { orders: list.map((o) => orderOut(o, s)) }); return true;
    }

    if (p === '/api/c/pay' && req.method === 'POST') {
      const b = await readJson(req);
      const o = w.D.get('orders', String(b.orderId || ''));
      if (!o || o.customerId !== w.cust.id) { send(res, 404, { error: 'Order not found' }); return true; }
      const t = orderTotals(o); const bal = Math.max(0, t.bal);
      if (o.accountId || !bal) { send(res, 400, { error: 'Nothing to pay on this order.' }); return true; }
      const phone = localPhone(b.phone || w.cust.phone); if (!/^0[67]\d{8}$/.test(phone)) { send(res, 400, { error: 'Enter a valid mobile money number (07… or 06…)' }); return true; }
      const busy = w.D.list('_payreq').find((x) => x.orderId === String(b.orderId) && x.status === 'pending' && Date.now() - x.at < 90e3);
      if (busy) { send(res, 200, { ok: true, ref: busy.id, amount: busy.amount }); return true; }
      const ref = newPayRef(w.co);
      await w.D.put('_payreq', ref, { orderId: String(b.orderId), ticket: o.ticket, amount: bal, phone, status: 'pending', at: Date.now(), uid: w.uid });
      try {
        const r = await startMobilePayment(ENV.get(w.co.id), w.co, { phone, amount: bal, ref, customer: { name: w.cust.name || w.user.name, email: w.user.email, ticket: o.ticket }, webhookUrl: `${siteFor(w.co, req)}/pay/snippe/${env.PAY_CALLBACK_KEY}` });
        await w.D.put('_payreq', ref, { ...w.D.get('_payreq', ref), reference: r.reference });
        send(res, 200, { ok: true, ref, amount: bal });
      } catch (e) { await w.D.put('_payreq', ref, { ...w.D.get('_payreq', ref), status: 'failed', note: e.message }); send(res, 400, { error: e.message }); }
      return true;
    }
    const pm = /^\/api\/c\/pay\/([A-Za-z0-9]+)$/.exec(p);
    if (pm) {
      let pr = w.D.get('_payreq', pm[1]); if (!pr || pr.uid !== w.uid) { send(res, 404, { error: 'Not found' }); return true; }
      // if Snippe's message is late, ask Snippe directly (at most every 6 seconds)
      if (pr.status === 'pending' && pr.reference && Date.now() - (pr.checkedAt || pr.at) > 6000) {
        await w.D.put('_payreq', pm[1], { ...pr, checkedAt: Date.now() });
        try { await settle(w.co, pm[1]); } catch (e) { /* try again next time */ }
        pr = w.D.get('_payreq', pm[1]);
      }
      send(res, 200, { status: pr.status, amount: pr.amount, ticket: pr.ticket }); return true;
    }

    send(res, 404, { error: 'Not found' }); return true;
  };
  /** Shop side: a worker sends a mobile money PIN prompt to the customer's phone for an order. */
  handle.shopPay = async (co, req, { orderId, phone, amount, by }) => {
    const D = scopes.get(co.id), E = ENV.get(co.id);
    if (!payConfig(E, co).enabled || !env.PAY_CALLBACK_KEY) throw new Error('Mobile money (Snippe) is not switched on yet: add SNIPPE_API_KEY and PAY_CALLBACK_KEY in Render.');
    const o = D.get('orders', String(orderId || '')); if (!o) throw new Error('Order not found');
    const bal = Math.max(0, orderTotals(o).bal);
    const amt = Math.round(+amount || bal);
    if (!amt || amt < 100) throw new Error('Enter an amount (at least TSh 100).');
    if (amt > bal) throw new Error('That is more than the balance on this order.');
    const ph = localPhone(phone || o.phone); if (!/^0[67]\d{8}$/.test(ph)) throw new Error('Enter a valid mobile money number (07… or 06…)');
    const ref = newPayRef(co);
    await D.put('_payreq', ref, { orderId: String(orderId), ticket: o.ticket, amount: amt, phone: ph, status: 'pending', at: Date.now(), uid: 'shop', by: by || 'Shop' });
    try {
      const r = await startMobilePayment(E, co, { phone: ph, amount: amt, ref, customer: { name: o.customerName || 'Customer', ticket: o.ticket }, webhookUrl: `${siteFor(co, req)}/pay/snippe/${env.PAY_CALLBACK_KEY}` });
      await D.put('_payreq', ref, { ...D.get('_payreq', ref), reference: r.reference });
      return { ref, amount: amt, phone: ph };
    } catch (e) { await D.put('_payreq', ref, { ...D.get('_payreq', ref), status: 'failed', note: e.message }); throw e; }
  };
  handle.shopPayStatus = async (co, ref) => {
    const D = scopes.get(co.id); let pr = D.get('_payreq', ref); if (!pr) return null;
    if (pr.status === 'pending' && pr.reference && Date.now() - (pr.checkedAt || pr.at) > 6000) {
      await D.put('_payreq', ref, { ...pr, checkedAt: Date.now() });
      try { await settle(co, ref); } catch (e) { /* next time */ }
      pr = D.get('_payreq', ref);
    }
    return { status: pr.status, amount: pr.amount, ticket: pr.ticket, phone: pr.phone };
  };
  handle.payEnabled = (co) => payConfig(ENV.get(co.id), co).enabled && !!env.PAY_CALLBACK_KEY;
  handle.orderChanged = (co, b, a) => orderChanged(co, b, a).catch(() => {});
  handle.deliveryChanged = (co, b, a) => deliveryChanged(co, b, a).catch(() => {});
  return handle;
}
