/**
 * In-app mobile money (AzamPay MNO checkout): the customer's phone gets a PIN prompt for
 * M-Pesa / Mixx (Tigo) / Airtel Money / HaloPesa / AzamPesa; AzamPay calls us back with the result
 * and the order is marked paid automatically.
 *
 * Render settings (per shop: add _HT for High Technology, otherwise shared):
 *   AZAMPAY_APP_NAME, AZAMPAY_CLIENT_ID, AZAMPAY_CLIENT_SECRET, AZAMPAY_API_KEY
 *   AZAMPAY_ENV            sandbox (test) or live
 *   AZAMPAY_CALLBACK_PASSWORD   optional, if AzamPay sends one in callbacks
 *   PAY_CALLBACK_KEY       long random text — part of the callback address you give AzamPay
 */
import crypto from 'node:crypto';

export const PROVIDERS = [
  { id: 'Mpesa', label: 'M-Pesa', method: 'M-Pesa', prefixes: ['074', '075', '076'] },
  { id: 'Tigo', label: 'Mixx by Yas (Tigo Pesa)', method: 'Mixx by Yas', prefixes: ['065', '067', '071', '077'] },
  { id: 'Airtel', label: 'Airtel Money', method: 'Airtel Money', prefixes: ['068', '069', '078'] },
  { id: 'Halopesa', label: 'HaloPesa', method: 'HaloPesa', prefixes: ['061', '062'] },
  { id: 'Azampesa', label: 'AzamPesa', method: 'AzamPesa', prefixes: [] }
];
export const guessProvider = (phone) => { const p = localPhone(phone); return (PROVIDERS.find((x) => x.prefixes.some((pre) => p.startsWith(pre))) || {}).id || ''; };
export function localPhone(phone) { let d = String(phone || '').replace(/\D/g, ''); if (d.startsWith('255')) d = '0' + d.slice(3); if (d.length === 9) d = '0' + d; return d; }
export const intlPhone = (phone) => { const p = localPhone(phone); return p.startsWith('0') ? '255' + p.slice(1) : p; };

const pick = (env, k, co) => (co && co.prefix && env[k + '_' + co.id.toUpperCase()]) || env[k] || '';
export function azamConfig(env, co) {
  const live = /^live|prod/i.test(pick(env, 'AZAMPAY_ENV', co));
  const c = {
    appName: pick(env, 'AZAMPAY_APP_NAME', co), clientId: pick(env, 'AZAMPAY_CLIENT_ID', co), clientSecret: pick(env, 'AZAMPAY_CLIENT_SECRET', co), apiKey: pick(env, 'AZAMPAY_API_KEY', co),
    callbackPassword: pick(env, 'AZAMPAY_CALLBACK_PASSWORD', co), live,
    authBase: live ? 'https://authenticator.azampay.co.tz' : 'https://authenticator-sandbox.azampay.co.tz',
    checkoutBase: live ? 'https://checkout.azampay.co.tz' : 'https://sandbox.azampay.co.tz'
  };
  c.enabled = !!(c.appName && c.clientId && c.clientSecret);
  return c;
}

const tokens = new Map(); // config key -> { token, until }
async function azamToken(c, fetchImpl) {
  const k = c.clientId + (c.live ? ':live' : ':sb'); const t = tokens.get(k);
  if (t && t.until > Date.now() + 60000) return t.token;
  const r = await fetchImpl(`${c.authBase}/AppRegistration/GenerateToken`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ appName: c.appName, clientId: c.clientId, clientSecret: c.clientSecret }) });
  const j = await r.json().catch(() => ({}));
  const token = j && j.data && j.data.accessToken;
  if (!r.ok || !token) throw new Error('Mobile money is not available right now (could not sign in to AzamPay).');
  const exp = Date.parse(j.data.expire || '') || Date.now() + 50 * 60000;
  tokens.set(k, { token, until: exp });
  return token;
}

/** Starts the push prompt on the customer's phone. Returns the reference to wait for. */
export async function startMobilePayment(env, co, { phone, amount, provider, externalId }, fetchImpl = (...a) => globalThis.fetch(...a)) {
  const c = azamConfig(env, co);
  if (!c.enabled) throw new Error('In-app payment is not switched on yet. Please pay at the counter or with Lipa number.');
  if (!PROVIDERS.some((p) => p.id === provider)) throw new Error('Choose your mobile money network');
  const amt = Math.round(+amount);
  if (!(amt >= 100)) throw new Error('Amount too small');
  const token = await azamToken(c, fetchImpl);
  const r = await fetchImpl(`${c.checkoutBase}/azampay/mno/checkout`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token, 'X-API-Key': c.apiKey || '' },
    body: JSON.stringify({ accountNumber: intlPhone(phone), amount: String(amt), currency: 'TZS', externalId, provider })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.success === false) throw new Error((j && (j.message || j.title)) || `Payment request failed (${r.status})`);
  return { transactionId: j.transactionId || '', message: j.message || 'Check your phone and enter your PIN' };
}

export const newPayRef = (co) => `${co.short}${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

/** Reads AzamPay's callback. Returns { ref, ok, amount, phone, provider, reference } or throws if it must be ignored. */
export function readCallback(env, co, body) {
  const c = azamConfig(env, co);
  if (c.callbackPassword && body.password !== undefined && String(body.password) !== c.callbackPassword) throw new Error('bad password');
  if (c.callbackPassword && body.password === undefined && c.live) throw new Error('missing password');
  if (body.clientId && c.clientId && String(body.clientId) !== c.clientId) throw new Error('wrong client');
  const ref = String(body.utilityref || body.externalId || body.externalreference || '');
  const status = String(body.transactionstatus || body.status || '').toLowerCase();
  return { ref, ok: status === 'success' || status === 'successful', amount: Math.round(+body.amount || 0), phone: String(body.msisdn || ''), provider: String(body.operator || ''), reference: String(body.reference || body.fspReferenceId || body.transid || '') };
}
