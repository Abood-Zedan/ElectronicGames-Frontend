import test from 'node:test';
import assert from 'node:assert/strict';
import { loginDestination, readToken } from '../src/utils/auth.js';
import { getDashboardPath } from '../src/config/dashboardNavigation.js';

function user(role, claim = 'role') {
  const token = 'test.' + Buffer.from(JSON.stringify({ sub: 'role-user', [claim]: role, exp: Math.floor(Date.now() / 1000) + 1800 })).toString('base64url') + '.test';
  return readToken(token).user;
}

for (const [role, landing] of [['Customer', '/'], ['Admin', '/admin'], ['SuperAdmin', '/superadmin']]) {
  test(`${role} login uses its landing route and preserves permitted return paths`, () => {
    for (const claim of ['role', 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role']) {
      for (const format of [role, [role]]) {
        const authenticated = user(format, claim);
        assert.equal(loginDestination(authenticated), landing);
        assert.equal(loginDestination(authenticated, '/shop?brand=4'), '/shop?brand=4');
        assert.equal(loginDestination(authenticated, '/account'), '/account');
        for (const invalid of ['//evil.test', 'https://evil.test', '/login', '/register', '/forgot-password', '/\\evil.test', '/bad%escape']) {
          assert.equal(loginDestination(authenticated, invalid), landing);
        }
        for (const [required, base] of [['Admin', '/admin'], ['SuperAdmin', '/superadmin']]) {
          for (const path of [base, base + '/bundles?x=1', base.toUpperCase(), '/%' + base.charCodeAt(1).toString(16) + base.slice(2), '/shop/..' + base]) {
            assert.equal(loginDestination(authenticated, path), role === required ? path : landing);
          }
        }
      }
    }
  });
}

test('Dashboard navigation requires supported authenticated roles and prioritizes SuperAdmin for multi-role accounts', () => {
  for (const value of [null, {}, { token: 'present' }, { roles: ['Customer'] }, { roles: ['Administrator'] }, { roles: 'Admin' }]) {
    assert.equal(getDashboardPath(value), null);
  }
  assert.equal(getDashboardPath(user(['Customer', 'Admin'])), '/admin');
  assert.equal(getDashboardPath(user(['Admin', 'SuperAdmin'])), '/superadmin');
  assert.equal(loginDestination(user(['Admin', 'SuperAdmin']), '/admin/products'), '/admin/products');
});
