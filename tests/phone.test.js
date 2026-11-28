import test from 'node:test';
import assert from 'node:assert/strict';
import { PHONE_PREFIXES, composePhoneNumber } from '../src/utils/phone.js';
import { validateAuthForm } from '../src/utils/auth.js';

test('supported calling codes contain exactly the two approved numeric prefixes', () => {
  assert.deepEqual(PHONE_PREFIXES, ['+970', '+972']);
});
for (const prefix of PHONE_PREFIXES) {
  test(`${prefix} composes local and international input without duplicate prefixes`, () => {
    for (const number of ['599123456', '0599123456', '(0599) 123-456', `${prefix}599123456`, `${prefix} 0599 123 456`, `${prefix.slice(1)}599123456`, `00${prefix.slice(1)}599123456`]) {
      assert.equal(composePhoneNumber(prefix, number), prefix + '599123456');
    }
  });
  test(`${prefix} rejects empty, malformed, repeated and mismatched phone numbers`, () => {
    const other = prefix === '+970' ? '+972' : '+970';
    for (const number of ['', ' ', 'abc', '599abc', '0', '000', '+', prefix, `${prefix}${prefix.slice(1)}599123456`, '+971599123456', `${other}599123456`]) {
      assert.throws(() => composePhoneNumber(prefix, number));
    }
    assert.throws(() => composePhoneNumber('+999', '599123456'));
  });
  test(`${prefix} preserves subscriber digits and does not rewrite the editing value`, () => {
    const entered = '(0590) 010-203';
    assert.equal(composePhoneNumber(prefix, entered), prefix + '590010203');
    assert.equal(entered, '(0590) 010-203');
    const international = prefix + '590010203';
    assert.equal(composePhoneNumber(prefix, international), international);
  });
}
test('both form validators honor the selected prefix and reject invalid phone input', () => {
  const values = { phonePrefix: '+972', identifier: '0599123456', phoneNumber: '0599123456', fullName: 'Player', email: '', password: 'Pass12', confirmPassword: 'Pass12' };
  assert.deepEqual(validateAuthForm(values), {});
  assert.deepEqual(validateAuthForm(values, true), {});
  for (const number of ['', 'abc', '+970599123456']) {
    assert(validateAuthForm({ ...values, identifier: number }).identifier);
    assert(validateAuthForm({ ...values, phoneNumber: number }, true).phoneNumber);
  }
});
test('email ignores the prefix and explicit exact-format login preserves legacy validation', () => {
  assert.deepEqual(validateAuthForm({ identifier: 'player@example.test', password: 'legacy', phonePrefix: '+972' }), {});
  assert.deepEqual(validateAuthForm({ identifier: '0599 123-456', password: 'legacy', phonePrefix: '+972', legacyPhone: true }), {});
  assert(validateAuthForm({ identifier: '', password: 'legacy', phonePrefix: '+970', legacyPhone: true }).identifier);
});
