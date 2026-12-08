import test from 'node:test';
import assert from 'node:assert/strict';
import { guessProvider, methodFor, localPhone, intlPhone, payConfig, readWebhook, startMobilePayment, paymentStatus } from '../src/payments.js';

const ht = { id: 'ht', prefix: 'ht__', short: 'HT' }, ft = { id: 'ft', prefix: '', short: 'FT' };

test('phone numbers and networks', () => {
  assert.equal(localPhone('+255 754 111 222'), '0754111222');
  assert.equal(localPhone('754111222'), '0754111222');
  assert.equal(intlPhone('0754 111 222'), '255754111222');
  assert.equal(guessProvider('0754111222'), 'Mpesa');
  assert.equal(methodFor('0713000000'), 'Mixx by Yas');
  assert.equal(methodFor('0688000000'), 'Airtel Money');
});

test('each shop can have its own Snippe account', () => {
  const env = { SNIPPE_API_KEY: 'snp_ft', SNIPPE_API_KEY_HT: 'snp_ht' };
  assert.equal(payConfig(env, ft).apiKey, 'snp_ft');
  assert.equal(payConfig(env, ht).apiKey, 'snp_ht');
  assert.equal(payConfig({}, ft).enabled, false);
});

test('webhook body is read', () => {
  assert.deepEqual(readWebhook({ event: 'payment.completed', data: { reference: 'abc', metadata: { ref: 'FTX1' } } }), { reference: 'abc', ref: 'FTX1', event: 'payment.completed' });
});

test('payment is sent to Snippe and status is checked with Snippe', async () => {
  const calls = []; const old = globalThis.fetch;
  globalThis.fetch = async (u, init) => { calls.push([String(u), init]); return new Response(JSON.stringify(init.method === 'POST' ? { status: 'success', data: { reference: 'snp-ref-1', status: 'pending' } } : { status: 'success', data: { reference: 'snp-ref-1', status: 'completed', amount: { value: 5000, currency: 'TZS' } } }), { status: 200 }); };
  try {
    const env = { SNIPPE_API_KEY: 'snp_key' };
    const r = await startMobilePayment(env, ft, { phone: '0754111222', amount: 5000, ref: 'FTREF1', customer: { name: 'Asha Mwinyi', email: 'a@gmail.com' }, webhookUrl: 'https://x/pay/snippe/k' });
    assert.equal(r.reference, 'snp-ref-1');
    const [u, init] = calls[0]; const body = JSON.parse(init.body);
    assert.equal(u, 'https://api.snippe.sh/v1/payments'); assert.equal(init.headers.authorization, 'Bearer snp_key'); assert.equal(init.headers['Idempotency-Key'], 'FTREF1');
    assert.equal(body.payment_type, 'mobile'); assert.equal(body.phone_number, '255754111222'); assert.deepEqual(body.details, { amount: 5000, currency: 'TZS' });
    assert.deepEqual(body.customer, { firstname: 'Asha', lastname: 'Mwinyi', email: 'a@gmail.com' }); assert.equal(body.metadata.ref, 'FTREF1');
    const st = await paymentStatus(env, ft, 'snp-ref-1');
    assert.deepEqual([st.status, st.amount], ['completed', 5000]);
    assert.equal(calls[1][0], 'https://api.snippe.sh/v1/payments/snp-ref-1');
  } finally { globalThis.fetch = old; }
});
