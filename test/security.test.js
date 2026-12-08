import crypto from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DocStore } from '../src/db.js';
import { pinFailed, pinState, pinOk, withinHours, describeChange, forRole, openSession, checkSession, revokeSessions, pinHash } from '../src/security.js';

test('5 wrong PINs lock the worker for 15 minutes', async () => {
  const d = await new DocStore().init();
  for (let i = 1; i <= 4; i++) assert.equal((await pinFailed(d, 'ft', 's1')).left, 5 - i);
  const r = await pinFailed(d, 'ft', 's1'); assert.equal(r.locked, true);
  assert.ok(pinState(d, 'ft', 's1').until > Date.now() + 14 * 60000);
  await pinOk(d, 'ft', 's1'); assert.equal(pinState(d, 'ft', 's1').until, 0);
});
test('PIN hash matches the app (dc1: prefix, SHA-256)', () => {
  assert.equal(pinHash('1234'), crypto.createHash('sha256').update('dc1:1234').digest('hex'));
  assert.match(pinHash('1234'), /^[0-9a-f]{64}$/);
});
test('sessions can be signed out', async () => {
  const d = await new DocStore().init();
  const a = await openSession(d, { kind: 'staff', co: 'ft', staffId: 's1' }), b = await openSession(d, { kind: 'admin', cos: ['ft'] });
  assert.ok(checkSession(d, a));
  assert.equal(await revokeSessions(d, (s) => s.staffId === 's1', 'owner'), 1);
  assert.equal(checkSession(d, a), null); assert.ok(checkSession(d, b));
});
test('workers never receive PIN codes or private settings', () => {
  const st = forRole('staff', { id: 's1', name: 'A', pinHash: 'x', email: 'a@b.c' }, 'staff');
  assert.equal(st.pinHash, undefined); assert.equal(st.email, undefined); assert.equal(st.hasPin, true);
  assert.equal(forRole('settings', { shopName: 'X', adminPinHash: 'y', ownerPhones: '1' }, 'staff').adminPinHash, undefined);
  assert.equal(forRole('staff', { pinHash: 'x' }, 'admin').pinHash, 'x');
});
test('working hours', () => {
  const at = (h) => Date.UTC(2026, 11, 8, h - 3, 0); // EAT = UTC+3
  const s = { secure: { hoursOn: true, from: '07:00', to: '21:00' } };
  assert.equal(withinHours(s, {}, at(9)), true); assert.equal(withinHours(s, {}, at(23)), false);
  assert.equal(withinHours(s, { anyHours: true }, at(23)), true); assert.equal(withinHours({}, {}, at(23)), true);
});
test('activity log describes important changes', () => {
  assert.match(describeChange('settings', { priceList: [1] }, { priceList: [2] }).what, /price list/);
  assert.equal(describeChange('orders', null, { ticket: 'FT0001' }).action, 'added');
  assert.equal(describeChange('orders', { ticket: 'FT1', payments: [] }, { ticket: 'FT1', payments: [{}] }), null);
  assert.match(describeChange('orders', { ticket: 'FT1', discount: 0 }, { ticket: 'FT1', discount: 2000 }).what, /discount 0 → 2000/);
  assert.equal(describeChange('orders', { ticket: 'FT1' }, null).action, 'deleted');
});
