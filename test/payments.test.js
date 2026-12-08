import test from 'node:test';
import assert from 'node:assert/strict';
import { guessProvider, localPhone, intlPhone, azamConfig, readCallback, startMobilePayment } from '../src/payments.js';

const ht = { id: 'ht', prefix: 'ht__' }, ft = { id: 'ft', prefix: '' };

test('phone numbers and networks', () => {
  assert.equal(localPhone('+255 754 111 222'), '0754111222');
  assert.equal(localPhone('754111222'), '0754111222');
  assert.equal(intlPhone('0754 111 222'), '255754111222');
  assert.equal(guessProvider('0754111222'), 'Mpesa');
  assert.equal(guessProvider('0713000000'), 'Tigo');
  assert.equal(guessProvider('0688000000'), 'Airtel');
  assert.equal(guessProvider('0622000000'), 'Halopesa');
});

test('each shop can have its own AzamPay account', () => {
  const env = { AZAMPAY_CLIENT_ID: 'ft-id', AZAMPAY_CLIENT_ID_HT: 'ht-id', AZAMPAY_ENV: 'live' };
  assert.equal(azamConfig(env, ft).clientId, 'ft-id');
  assert.equal(azamConfig(env, ht).clientId, 'ht-id');
  assert.equal(azamConfig(env, ht).live, true);
});

test('callback result is read safely', () => {
  const r = readCallback({}, ft, { utilityref: 'FTX1', transactionstatus: 'success', amount: '13000', reference: 'MP1' });
  assert.deepEqual([r.ref, r.ok, r.amount, r.reference], ['FTX1', true, 13000, 'MP1']);
  assert.equal(readCallback({}, ft, { utilityref: 'FTX1', transactionstatus: 'failure' }).ok, false);
  assert.throws(() => readCallback({ AZAMPAY_CALLBACK_PASSWORD: 'pw' }, ft, { utilityref: 'x', password: 'nope' }));
});

test('checkout is sent to AzamPay with the customer number', async () => {
  const calls = []; const old = globalThis.fetch;
  globalThis.fetch = async (u, init) => { calls.push([String(u), init && init.body]); return new Response(JSON.stringify(String(u).includes('GenerateToken') ? { data: { accessToken: 'T', expire: new Date(Date.now() + 3600e3).toISOString() } } : { success: true, transactionId: 'TX1' }), { status: 200 }); };
  try {
    const env = { AZAMPAY_APP_NAME: 'a', AZAMPAY_CLIENT_ID: 'b', AZAMPAY_CLIENT_SECRET: 'c', AZAMPAY_API_KEY: 'k' };
    const r = await startMobilePayment(env, ft, { phone: '0754111222', amount: 5000, provider: 'Mpesa', externalId: 'FTREF1' });
    assert.equal(r.transactionId, 'TX1');
    const body = JSON.parse(calls.find((c) => c[0].includes('/mno/checkout'))[1]);
    assert.equal(body.accountNumber, '255754111222'); assert.equal(body.provider, 'Mpesa'); assert.equal(body.currency, 'TZS'); assert.equal(+body.amount, 5000);
    assert.ok(calls.every((c) => c[0].includes('sandbox')), 'sandbox until AZAMPAY_ENV=live');
  } finally { globalThis.fetch = old; }
});
