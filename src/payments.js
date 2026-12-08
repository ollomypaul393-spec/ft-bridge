/**
 * In-app mobile money with Snippe (snippe.sh): the customer's phone gets a USSD PIN prompt for
 * M-Pesa / Mixx by Yas / Airtel Money / HaloPesa. Snippe calls our webhook when it is done; we never
 * trust the webhook alone — we ask Snippe for the payment's real status before marking an order paid.
 *
 * Render settings (High Technology can use its own account by adding _HT):
 *   SNIPPE_API_KEY         snp_… key from Snippe → Settings → API Keys
 *   PAY_CALLBACK_KEY       long random text — part of the webhook address
 */
import crypto from 'node:crypto';

export const SNIPPE_BASE = 'https://api.snippe.sh/v1';

export const PROVIDERS = [
  { id: 'Mpesa', label: 'M-Pesa', method: 'M-Pesa', prefixes: ['074', '075', '076'] },
  { id: 'Tigo', label: 'Mixx by Yas', method: 'Mixx by Yas', prefixes: ['065', '067', '071', '077'] },
  { id: 'Airtel', label: 'Airtel Money', method: 'Airtel Money', prefixes: ['068', '069', '078'] },
  { id: 'Halopesa', label: 'HaloPesa', method: 'HaloPesa', prefixes: ['061', '062'] }
];
export const guessProvider = (phone) => { const p = localPhone(phone); return (PROVIDERS.find((x) => x.prefixes.some((pre) => p.startsWith(pre))) || {}).id || ''; };
export const methodFor = (phone) => { const id = guessProvider(phone); return (PROVIDERS.find((x) => x.id === id) || {}).method || 'Mobile money'; };
export function localPhone(phone) { let d = String(phone || '').replace(/\D/g, ''); if (d.startsWith('255')) d = '0' + d.slice(3); if (d.length === 9) d = '0' + d; return d; }
export const intlPhone = (phone) => { const p = localPhone(phone); return p.startsWith('0') ? '255' + p.slice(1) : p; };

const pick = (env, k, co) => (co && co.prefix && env[k + '_' + co.id.toUpperCase()]) || env[k] || '';
export function payConfig(env, co) {
  const apiKey = pick(env, 'SNIPPE_API_KEY', co);
  return { apiKey, enabled: !!apiKey, test: /^snp_test|_test_/i.test(apiKey), base: pick(env, 'SNIPPE_BASE_URL', co) || SNIPPE_BASE };
}

async function call(c, method, path, body, fetchImpl, idem) {
  const headers = { authorization: 'Bearer ' + c.apiKey, accept: 'application/json' };
  if (body) headers['content-type'] = 'application/json';
  if (idem) headers['Idempotency-Key'] = idem;
  let r; try { r = await fetchImpl(c.base + path, { method, headers, body: body ? JSON.stringify(body) : undefined }); }
  catch (e) { throw new Error('Mobile money is not reachable right now. Please try again.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.status === 'error' || j.success === false) throw new Error((j && (j.message || (j.error && (j.error.message || j.error)))) || `Payment request failed (${r.status})`);
  return j.data || j;
}

/** Starts the PIN prompt on the customer's phone. Returns Snippe's reference to wait for. */
export async function startMobilePayment(env, co, { phone, amount, ref, customer = {}, webhookUrl }, fetchImpl = (...a) => globalThis.fetch(...a)) {
  const c = payConfig(env, co);
  if (!c.enabled) throw new Error('In-app payment is not switched on yet. Please pay at the counter or with the Lipa number.');
  const amt = Math.round(+amount);
  if (!(amt >= 100)) throw new Error('Amount too small');
  const [first, ...rest] = String(customer.name || 'Customer').trim().split(/\s+/);
  const body = {
    payment_type: 'mobile',
    details: { amount: amt, currency: 'TZS' },
    phone_number: intlPhone(phone),
    customer: { firstname: first || 'Customer', lastname: rest.join(' ') || first || 'Customer', email: customer.email || 'customer@example.com' },
    metadata: { ref, ticket: customer.ticket || '', shop: co.id }
  };
  if (webhookUrl) body.webhook_url = webhookUrl;
  const d = await call(c, 'POST', '/payments', body, fetchImpl, ref);
  if (!d.reference) throw new Error('Payment request failed. Please try again.');
  return { reference: String(d.reference), status: String(d.status || 'pending') };
}

/** Asks Snippe for the real status of a payment: { status: pending|completed|failed|voided|expired, amount } */
export async function paymentStatus(env, co, reference, fetchImpl = (...a) => globalThis.fetch(...a)) {
  const c = payConfig(env, co);
  const d = await call(c, 'GET', '/payments/' + encodeURIComponent(reference), null, fetchImpl);
  const amt = d.amount && typeof d.amount === 'object' ? d.amount.value : d.amount;
  return { status: String(d.status || '').toLowerCase(), amount: Math.round(+amt || 0), reference: String(d.reference || reference), metadata: d.metadata || {} };
}

export const newPayRef = (co) => `${co.short}${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

/** Pulls the references out of Snippe's webhook body ({ event?, data: { reference, metadata } }). */
export function readWebhook(body) {
  const d = (body && (body.data || body)) || {};
  return { reference: String(d.reference || ''), ref: String((d.metadata && d.metadata.ref) || ''), event: String(body && (body.event || body.type) || '') };
}
