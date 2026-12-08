import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeKenyanMobileNumber } from './kenyan-phone.ts';

test('normalizes Kenyan mobile formats to E.164', () => {
  assert.equal(normalizeKenyanMobileNumber('0712 345 678'), '+254712345678');
  assert.equal(normalizeKenyanMobileNumber('0112 345 678'), '+254112345678');
  assert.equal(normalizeKenyanMobileNumber('+254 712 345 678'), '+254712345678');
  assert.equal(normalizeKenyanMobileNumber('254112345678'), '+254112345678');
});

test('rejects malformed or unsupported numbers', () => {
  for (const value of ['', '071234567', '0212345678', '+1 415 555 0100', '0712ABC678']) {
    assert.throws(() => normalizeKenyanMobileNumber(value));
  }
});
