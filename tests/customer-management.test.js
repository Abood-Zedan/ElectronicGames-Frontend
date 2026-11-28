import test from 'node:test';
import assert from 'node:assert/strict';
import { createApiClient } from '../src/api/apiClient.js';
import { createCustomerManagementService } from '../src/services/customerManagementService.js';
import { adaptCustomerContact, adaptCustomerPage, adaptManagedUser, isCustomerAccount } from '../src/adapters/customerManagementAdapter.js';
import { customerId, customerQuery, filterCustomers } from '../src/utils/customerManagement.js';
import { accountRecords, managedCustomer, secondCustomer, contact, customerPage } from './fixtures/customerManagement.js';
import { savedOrder, orderSummary, orderPage } from './fixtures/adminOrders.js';

function fixture(handler) {
  const calls = [];
  const client = createApiClient({ baseUrl: 'https://customers.fixture.test', getAccessToken: () => 'customer-manager-token', adapter: async config => {
    calls.push(config); assert.equal(config.apiAuth, true); assert.equal(config.headers.get('Authorization'), 'Bearer customer-manager-token');
    const data = await handler(config, new URL(config.url));
    return { config, status: 200, headers: {}, data: JSON.stringify({ success: true, data, message: 'Account updated' }) };
  } });
  return { service: createCustomerManagementService(client), calls };
}
test('management DTO mapping preserves opaque IDs, UTC registration, optional fields and explicit account roles/status', () => {
  const mapped = adaptManagedUser(managedCustomer);
  assert.equal(mapped.id, 'customer-1'); assert.equal(mapped.createdAt, '2026-10-01T09:15:00.000Z'); assert.equal(mapped.isActive, true); assert.deepEqual(mapped.roles, ['Customer']);
  assert.equal(mapped.city, 'Nablus'); assert.equal(mapped.street, 'Customer street'); assert.equal(mapped.phoneNumber, '+970599123456');
  assert.equal(adaptManagedUser(secondCustomer).email, null); assert.equal(adaptManagedUser(secondCustomer).street, null);
  assert.deepEqual(adaptCustomerContact(managedCustomer), contact(managedCustomer));
  assert.equal(Object.hasOwn(adaptCustomerContact(managedCustomer), 'isActive'), false); assert.equal(Object.hasOwn(adaptCustomerContact(managedCustomer), 'roles'), false);
});
test('only role-verified customers qualify; administrative mixed roles, missing role information and sensitive Identity fields are never presented as customers', () => {
  assert.deepEqual(accountRecords.filter(isCustomerAccount).map(u => u.id), ['customer-1','customer-2']);
  assert.equal(isCustomerAccount({ roles: ['customer', 'sUpErAdMiN'] }), false);
  assert.equal(isCustomerAccount({ roles: ['customer', 'ADMIN'] }), false);
  const safe = adaptManagedUser({ ...managedCustomer, passwordHash: 'secret', token: 'secret', codeResetPasswordHash: 'secret', securityStamp: 'secret' });
  for (const field of ['passwordHash','token','codeResetPasswordHash','securityStamp']) assert.equal(Object.hasOwn(safe, field), false);
  for (const patch of [{ roles: null }, { roles: [''] }, { isActive: 'true' }, { createdAt: null }, { id: 12 }]) assert.throws(() => adaptManagedUser({ ...managedCustomer, ...patch }));
});
test('customer page metadata validates fixed 20-item pages, duplicates and completeness including expected empty pages', () => {
  assert.deepEqual(adaptCustomerPage(customerPage([])).items, []);
  assert.deepEqual(adaptCustomerPage(customerPage([], 0, 2)).items, []);
  assert.throws(() => adaptCustomerPage(customerPage([contact(managedCustomer), contact(managedCustomer)])), /duplicate/);
  assert.throws(() => adaptCustomerPage(customerPage([], 21)), /completeness/);
  assert.throws(() => adaptCustomerPage({ ...customerPage([]), pageSize: 10 }), /page size/);
});
test('SuperAdmin reads every user page before calculating the customer-only total, including customers without orders', async () => {
  const records = [...Array.from({ length: 20 }, (_, i) => ({ ...managedCustomer, id: 'customer-' + (i + 10) })), ...accountRecords];
  const { service, calls } = fixture((config, url) => {
    assert.equal(config.method, 'get'); assert.equal(url.pathname, '/api/Admin/Users/GetAll'); assert.equal(url.searchParams.has('Search'), false);
    const page = Number(url.searchParams.get('Page')); return customerPage(records.slice((page - 1) * 20, page * 20), records.length, page);
  });
  const result = await service.getCustomers('SuperAdmin');
  assert.equal(calls.length, 2); assert.equal(result.totalCount, 22); assert.equal(result.items.length, 22); assert.equal(result.complete, true);
  assert(result.items.some(u => u.fullName === 'Bob Without Orders')); assert(result.items.every(isCustomerAccount));
});
test('SuperAdmin rejects failed, inconsistent or duplicate later pages instead of returning a partial count', async () => {
  const first = Array.from({ length: 20 }, (_, i) => ({ ...managedCustomer, id: 'account-' + i }));
  for (const failure of ['throw','duplicate','count','page']) {
    const { service, calls } = fixture((config, url) => {
      const page = Number(url.searchParams.get('Page'));
      if (page === 1) return customerPage(first, 21);
      if (failure === 'throw') throw new Error('Second page failed');
      return customerPage([{ ...managedCustomer, id: failure === 'duplicate' ? first[0].id : 'last' }], failure === 'count' ? 22 : 21, failure === 'page' ? 1 : 2);
    });
    await assert.rejects(service.getCustomers('SuperAdmin')); assert.equal(calls.length, 2);
  }
});
test('Admin uses only paginated customer contacts with backend search and count, never all-user management APIs', async () => {
  const { service, calls } = fixture((config, url) => {
    assert.equal(url.pathname, '/api/Admin/Users/Customers'); assert.equal(url.searchParams.get('Search'), 'Alice'); assert.equal(url.searchParams.get('Page'), '2');
    return customerPage([contact(managedCustomer)], 21, 2);
  });
  const result = await service.getCustomers('Admin', { page: 2, search: ' Alice ' });
  assert.equal(result.totalCount, 21); assert.equal(result.page, 2); assert.equal(result.complete, false); assert.equal(Object.hasOwn(result.items[0], 'isActive'), false); assert.equal(calls.length, 1);
});
test('details use role-specific endpoints and reject wrong IDs or non-customer targets for SuperAdmin', async () => {
  const { service, calls } = fixture((config, url) => url.pathname.includes('/Customers/') ? contact(managedCustomer) : managedCustomer);
  assert.equal((await service.getCustomer('Admin', managedCustomer.id)).id, managedCustomer.id);
  assert.equal((await service.getCustomer('SuperAdmin', managedCustomer.id)).isActive, true);
  assert.deepEqual(calls.map(c => new URL(c.url).pathname), ['/api/Admin/Users/Customers/customer-1', '/api/Admin/Users/GetById/customer-1']);
  await assert.rejects(service.getCustomer('Admin', 'wrong'), /requested customer identifier/);
  for (const user of accountRecords.filter(u => !isCustomerAccount(u))) {
    const blocked = fixture(() => user); await assert.rejects(blocked.service.getCustomer('SuperAdmin', user.id), { code: 'NOT_CUSTOMER' });
  }
});
test('query and opaque route validation never silently converts IDs, invents filters or sends invalid searches', () => {
  assert.equal(customerId('customer-identity'), 'customer-identity');
  for (const id of [42, '', ' ', '../admin', '.', '..', 'x?role=Admin', 'x%2fy']) assert.throws(() => customerId(id));
  assert.deepEqual(customerQuery(2, '  Alice  '), { Page: 2, Search: 'Alice' }); assert.deepEqual(customerQuery(), { Page: 1 });
  for (const [page, search] of [[0,''], [107374183,''], [1,'x'.repeat(101)]]) assert.throws(() => customerQuery(page, search));
});
test('local name/phone/email, activation and city filters operate on the complete SuperAdmin customer collection', () => {
  const records = [managedCustomer, secondCustomer];
  for (const search of ['ALICE', '+970599', 'alice@example']) assert.deepEqual(filterCustomers(records, { search, active: '', city: '' }).map(c => c.id), ['customer-1']);
  assert.deepEqual(filterCustomers(records, { search: '', active: 'disabled', city: 'rAmAlLaH' }).map(c => c.id), ['customer-2']);
});
test('activation performs a fresh eligibility read then exact bodyless Enable/Disable PATCH; orders are never mutated', async () => {
  for (const active of [false, true]) {
    const customer = { ...managedCustomer, isActive: !active };
    const { service, calls } = fixture((config, url) => {
      if (config.method === 'get') return customer;
      assert.equal(config.method, 'patch'); assert.equal(url.pathname, '/api/Admin/Users/' + (active ? 'Enable/' : 'Disable/') + customer.id); assert.equal(config.data, undefined);
      return { id: customer.id, isActive: active };
    });
    const result = await service.setCustomerActive('SuperAdmin', customer, active, { callerId: 'manager-account' });
    assert.equal(result.isActive, active); assert.equal(result.message, 'Account updated'); assert.equal(calls.length, 2); assert(calls.every(c => c.url.includes('/Users/')));
  }
});
test('Admin, Customer, own-account and invalid-status activation requests cannot dispatch any management write', async () => {
  const { service, calls } = fixture(() => { throw new Error('Unexpected dispatch'); });
  for (const role of ['Admin', 'Customer']) await assert.rejects(service.setCustomerActive(role, managedCustomer, false, { callerId: 'manager-account' }), { status: 403 });
  await assert.rejects(service.setCustomerActive('SuperAdmin', managedCustomer, false, { callerId: managedCustomer.id }), { code: 'PROTECTED_ACCOUNT' });
  await assert.rejects(service.setCustomerActive('SuperAdmin', managedCustomer, 'false', { callerId: 'manager-account' }), { code: 'PROTECTED_ACCOUNT' });
  await assert.rejects(service.getCustomers('Customer'), { status: 403 }); assert.equal(calls.length, 0);
});
test('changed roles/status are rejected by the preflight without PATCH, including mixed administrative targets', async () => {
  for (const current of [{ ...managedCustomer, roles: ['Customer','Admin'] }, { ...managedCustomer, roles: ['SuperAdmin'] }, { ...managedCustomer, isActive: false }]) {
    const { service, calls } = fixture(() => current);
    await assert.rejects(service.setCustomerActive('SuperAdmin', managedCustomer, false, { callerId: 'manager-account' }));
    assert.equal(calls.length, 1); assert.equal(calls[0].method, 'get');
  }
});
test('ambiguous account writes and malformed mutation success are not retried; canceled requests do not dispatch', async () => {
  for (const malformed of [false, true]) {
    const { service, calls } = fixture(config => {
      if (config.method === 'get') return managedCustomer;
      if (!malformed) throw new Error('Lost response');
      return { id: 'wrong', isActive: false };
    });
    await assert.rejects(service.setCustomerActive('SuperAdmin', managedCustomer, false, { callerId: 'manager-account' }), error => error.outcomeUnknown === true);
    assert.equal(calls.filter(c => c.method === 'patch').length, 1);
  }
  const { service, calls } = fixture(() => []); const controller = new AbortController(); controller.abort();
  await assert.rejects(service.getCustomers('SuperAdmin', { signal: controller.signal }), { name: 'AbortError' }); assert.equal(calls.length, 0);
});
test('customer history loads every order page and filters by string UserId; it never exposes other customer orders', async () => {
  const orders = Array.from({ length: 21 }, (_, i) => orderSummary({ ...savedOrder, id: i + 1, userId: i === 20 ? managedCustomer.id : 'other-customer' }));
  const { service, calls } = fixture((config, url) => {
    assert.equal(config.method, 'get'); assert.equal(url.pathname, '/api/Admin/AdminOrders/GetAll');
    assert.deepEqual([...url.searchParams.keys()], ['Page']); const page = Number(url.searchParams.get('Page'));
    return orderPage(orders.slice((page - 1) * 20, page * 20), 21, page);
  });
  const history = await service.getCustomerOrders('Admin', managedCustomer.id);
  assert.equal(history.length, 1); assert.equal(history[0].id, 21); assert.equal(calls.length, 2); assert.equal(history[0].totalAmount, savedOrder.totalAmount);
});
test('history emptiness is confirmed only after successful complete reads; later failures, duplicates, count changes and aborts do not return partial history', async () => {
  const empty = fixture(() => orderPage([])); assert.deepEqual(await empty.service.getCustomerOrders('Admin', managedCustomer.id), []);
  const first = Array.from({ length: 20 }, (_, i) => orderSummary({ ...savedOrder, id: i + 1, userId: managedCustomer.id }));
  for (const failure of ['throw','count','duplicate','abort']) {
    const controller = new AbortController();
    const { service, calls } = fixture((config, url) => {
      if (url.searchParams.get('Page') === '1') { if (failure === 'abort') controller.abort(); return orderPage(first, 21); }
      if (failure === 'throw') throw new Error('Later order page failed');
      return orderPage([orderSummary({ ...savedOrder, id: failure === 'duplicate' ? 1 : 21 })], failure === 'count' ? 22 : 21, 2);
    });
    await assert.rejects(service.getCustomerOrders('SuperAdmin', managedCustomer.id, { signal: controller.signal })); assert.equal(calls.length, failure === 'abort' ? 1 : 2);
  }
});
test('read-only saved order details reuse verified order adapter and reject mismatched ownership without order mutations', async () => {
  const { service, calls } = fixture(() => ({ ...savedOrder, userId: managedCustomer.id }));
  const order = await service.getCustomerOrder('SuperAdmin', managedCustomer.id, 41);
  assert.equal(order.items[0].unitPrice, 90); assert.equal(order.items[0].discount, 10); assert.equal(order.bundleItems[0].unitPrice, 60); assert.equal(order.totalAmount, 240);
  await assert.rejects(service.getCustomerOrder('Admin', 'other', 41), /ownership/); assert(calls.every(c => c.method === 'get'));
});
