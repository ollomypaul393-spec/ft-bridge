/**
 * Security: sign-in sessions (each device can be signed out remotely), worker PIN checks with
 * lockouts, working hours, the sign-in history and the activity log, and hiding secrets from workers.
 *
 *  - Sessions live in the shared "_sessions" collection (one document per signed-in device).
 *  - PIN lockouts in "_sec"; events (sign-ins, failed PINs, changes) in each company's "_events".
 */
import crypto from 'node:crypto';
import { dayStr, localHM } from './report.js';

export const PIN_MAX_TRIES = 5;
export const PIN_LOCK_MS = 15 * 60000;
const EVENTS_KEEP = 3000;

export const newId = () => crypto.randomBytes(12).toString('base64url');
export const pinHash = (pin) => crypto.createHash('sha256').update('dc1:' + String(pin)).digest('hex'); // same as the app
export const deviceName = (ua = '') => {
  ua = String(ua);
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Device';
  const br = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  return `${os} · ${br}`;
};
export const clientIp = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

/* ---------- sessions ---------- */
export async function openSession(base, info) {
  const sid = newId();
  await base.put('_sessions', sid, { ...info, at: Date.now(), lastSeen: Date.now(), revoked: false });
  return sid;
}
const touched = new Map();
export function checkSession(base, sid) {
  if (!sid) return null;
  const s = base.get('_sessions', sid);
  if (!s || s.revoked) return null;
  const now = Date.now();
  if (now - (touched.get(sid) || s.lastSeen || 0) > 10 * 60000) { touched.set(sid, now); base.put('_sessions', sid, { ...s, lastSeen: now }).catch(() => {}); }
  return s;
}
export async function revokeSessions(base, match, by) {
  let n = 0;
  for (const s of base.list('_sessions')) if (!s.revoked && match(s)) { const { id, ...rest } = s; await base.put('_sessions', id, { ...rest, revoked: true, revokedAt: Date.now(), revokedBy: by || '' }); n++; }
  return n;
}
/** Old, signed-out sessions are forgotten after 60 days. */
export async function pruneSessions(base) {
  const cut = Date.now() - 60 * 864e5;
  for (const s of base.list('_sessions')) if ((s.revoked && (s.revokedAt || 0) < cut) || (s.lastSeen || 0) < cut) await base.del('_sessions', s.id);
}

/* ---------- PIN lockouts ---------- */
const ipTries = new Map(); // ip -> [timestamps] — at most 30 PIN tries per 10 minutes from one place
export function ipAllowed(ip) {
  const now = Date.now(); const l = (ipTries.get(ip) || []).filter((t) => now - t < 10 * 60000);
  ipTries.set(ip, l); return l.length < 30;
}
export const noteIpTry = (ip) => { const l = ipTries.get(ip) || []; l.push(Date.now()); ipTries.set(ip, l); };
export function pinState(base, coId, staffId) { return base.get('_sec', `pin:${coId}:${staffId}`) || { fails: 0, until: 0 }; }
export async function pinFailed(base, coId, staffId) {
  const st = pinState(base, coId, staffId); const fails = (st.until && st.until < Date.now() ? 0 : st.fails || 0) + 1;
  const locked = fails >= PIN_MAX_TRIES;
  await base.put('_sec', `pin:${coId}:${staffId}`, { fails: locked ? 0 : fails, until: locked ? Date.now() + PIN_LOCK_MS : 0, last: Date.now() });
  return { locked, left: locked ? 0 : PIN_MAX_TRIES - fails };
}
export const pinOk = (base, coId, staffId) => base.del('_sec', `pin:${coId}:${staffId}`).catch(() => {});

/* ---------- working hours ---------- */
/** settings.secure = { hoursOn, from: '07:00', to: '21:00' }; staff.anyHours = true lets one person sign in any time. */
export function withinHours(settings, staff, now = Date.now()) {
  const sc = (settings && settings.secure) || {};
  if (!sc.hoursOn || (staff && staff.anyHours)) return true;
  const toMin = (t) => { const [h, m] = String(t || '').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  const f = toMin(sc.from || '06:00'), t = toMin(sc.to || '22:00'), n = localHM(now);
  return f <= t ? n >= f && n <= t : n >= f || n <= t;
}

/* ---------- events (sign-in history + activity log) ---------- */
export async function logEvent(docs, ev) {
  const id = `${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  await docs.put('_events', id, { at: Date.now(), day: dayStr(Date.now()), ...ev });
  const all = docs.list('_events');
  if (all.length > EVENTS_KEEP) for (const e of all.sort((a, b) => a.at - b.at).slice(0, all.length - EVENTS_KEEP)) await docs.del('_events', e.id);
}
export function listEvents(docs, { type = '', limit = 300 } = {}) {
  return docs.list('_events').filter((e) => !type || e.type === type).sort((a, b) => b.at - a.at).slice(0, limit);
}

/* what changed, in words, for the activity log */
const WATCH = new Set(['settings', 'staff', 'orders', 'refunds', 'expenses', 'customers', 'invoices', 'promos', 'accounts', 'staffpay', 'supplies', 'cameras', 'homejobs']);
export function describeChange(coll, before, after) {
  if (!WATCH.has(coll)) return null;
  const name = (d) => (d && (d.ticket || d.number || d.name || d.customerName || d.title || d.id)) || '';
  if (!after) return { action: 'deleted', what: `${coll.replace(/s$/, '')} ${name(before)}`.trim() };
  if (!before) return coll === 'orders' || coll === 'refunds' || coll === 'expenses' || coll === 'staff' || coll === 'cameras' || coll === 'promos' ? { action: 'added', what: `${coll.replace(/s$/, '')} ${name(after)}`.trim() } : null;
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]) && !['alert', 'updatedAt', 'lastSeen'].includes(k));
  if (!keys.length) return null;
  const nice = {
    priceList: 'price list', services: 'services', methods: 'payment methods', discount: 'discount', payments: 'payments', status: 'status', items: 'items',
    pinHash: 'PIN', admin: 'admin access', active: 'working status', locked: 'locked', email: 'Google email', secure: 'security settings', loyalty: 'loyalty settings', vatPct: 'VAT', branches: 'branches'
  };
  if (coll === 'orders' && keys.length === 1 && keys[0] === 'payments') {
    const a = (after.payments || []).length, b = (before.payments || []).length;
    if (a > b) return null; // a new payment is normal work; shown in payments, not the log
  }
  if (coll === 'orders' && keys.every((k) => ['status', 'statusAt', 'pub'].includes(k))) return null;
  const extra = coll === 'orders' && keys.includes('discount') ? ` (discount ${+before.discount || 0} → ${+after.discount || 0})` : '';
  return { action: 'changed', what: `${coll === 'settings' ? 'settings' : coll.replace(/s$/, '') + ' ' + name(after)}: ${keys.map((k) => nice[k] || k).slice(0, 6).join(', ')}${extra}` };
}

/* ---------- never send secrets to workers ---------- */
export function forRole(coll, data, role) {
  if (!data || role === 'admin') return data;
  if (coll === 'staff') { const { pinHash: _p, email: _e, ...rest } = data; return { ...rest, hasPin: !!_p }; }
  if (coll === 'settings') { const { adminPinHash: _a, ownerPhones: _o, alertsLink: _l, pushDevices: _d, reportEmail: _r, ...rest } = data; return rest; }
  return data;
}
