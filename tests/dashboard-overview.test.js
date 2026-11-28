import test from 'node:test';
import assert from 'node:assert/strict';
import { createApiClient } from '../src/api/apiClient.js';
import { createDashboardOverviewService } from '../src/services/dashboardOverviewService.js';
import { adaptCatalogCount, adaptInventory, adaptOrderStatistics, adaptPageTotal, adaptRecentOrders, adaptUserManagementPage, orderDate } from '../src/adapters/dashboardOverviewAdapter.js';
import { emptyOrderStatistics, emptyOverviewResponses } from './fixtures/dashboardOverview.js';

const order = id => ({ id, customerName: 'Customer ' + id, orderDate: '2026-11-20T09:30:00', totalAmount: 123.45, status: 'Pending', paymentMethod: 'Cash', paymentStatus: 'Pending' });
function transport(responses = emptyOverviewResponses) {
  const calls = [];
  const client = createApiClient({ baseUrl: 'https://overview.fixture.test', adapter: async config => {
    calls.push(config);
    const data = responses[new URL(config.url).pathname];
    assert.notEqual(data, undefined, 'Only verified overview paths may be used');
    return { config, status: 200, headers: { 'Content-Type': 'application/json' }, data: JSON.stringify({ success: true, data }) };
  } });
  client.setAccessTokenProvider(() => 'test-session-token');
  return { calls, client, service: createDashboardOverviewService(client) };
}

test('Overview service uses exactly six verified authenticated GETs, with supported paging parameters', async () => {
  const { service, calls } = transport();
  await Promise.all([service.getStatistics(), service.getRecentOrders(), service.getInventory(), service.getCategoryCount(), service.getBrandCount(), service.getBundleCount()]);
  assert.equal(calls.length, 6);
  assert.deepEqual(calls.map(config => new URL(config.url).pathname).sort(), Object.keys(emptyOverviewResponses).filter(path => !path.includes('/Users/')).sort());
  assert(calls.every(config => config.method === 'get' && config.apiAuth === true && config.headers.get('Authorization') === 'Bearer test-session-token'));
  const recent = new URL(calls.find(config => config.url.includes('AdminOrders/GetAll')).url);
  assert.equal(recent.searchParams.get('Page'), '1');
  assert.equal(recent.searchParams.has('PageSize'), false, 'Order page size is fixed by the backend');
  const bundles = new URL(calls.find(config => config.url.includes('Bundles/GetAll')).url);
  assert.equal(bundles.searchParams.get('PageNumber'), '1');
  assert.equal(bundles.searchParams.get('PageSize'), '1');
  assert(calls.every(config => !config.url.includes('Users')));
});

test('catalog and inventory totals use complete unique collections, including disabled catalog records', () => {
  const products = [{ id: 1, quantity: 0 }, { id: 2, quantity: 1 }, { id: 3, quantity: 100 }];
  assert.deepEqual(adaptInventory(products), { totalProducts: 3, withStock: 2, zeroStock: 1 });
  assert.equal(adaptCatalogCount([{ id: 1, isActive: false }, { id: 2, isActive: true }]), 2);
  assert.deepEqual(adaptInventory([]), { totalProducts: 0, withStock: 0, zeroStock: 0 });
  assert.throws(() => adaptCatalogCount({ items: products, totalCount: 100 }), { code: 'INVALID_RESPONSE' }, 'Paged data must never be mistaken for a complete collection');
  assert.throws(() => adaptCatalogCount([{ id: 1 }, { id: 1 }]), { code: 'INVALID_RESPONSE' });
  for (const quantity of [undefined, -1, 1.5, '4']) assert.throws(() => adaptInventory([{ id: 1, quantity }]), { code: 'INVALID_RESPONSE' });
});

test('bundle totals come from totalCount, never from the current page length', async () => {
  const response = { page: 1, pageSize: 1, totalCount: 93, items: [{ id: 1 }] };
  const { service, calls } = transport({ ...emptyOverviewResponses, '/api/Admin/Bundles/GetAll': response });
  assert.equal(await service.getBundleCount(), 93);
  assert.equal(calls.length, 1);
  assert.throws(() => adaptPageTotal({ ...response, totalCount: undefined }), { code: 'INVALID_RESPONSE' });
});

test('only exact documented empty-product/category errors become empty data', async () => {
  for (const [method, code, expected] of [['getInventory', 'Products is empty', { totalProducts: 0, withStock: 0, zeroStock: 0 }], ['getCategoryCount', 'Category is empty', 0]]) {
    let count = 0;
    const client = { get: async () => { count++; throw Object.assign(new Error('Empty'), { status: 404, code }); } };
    assert.deepEqual(await createDashboardOverviewService(client)[method](), expected);
    assert.equal(count, 1);
    client.get = async () => { throw Object.assign(new Error('Missing route'), { status: 404, code: 'NOT_FOUND' }); };
    await assert.rejects(createDashboardOverviewService(client)[method](), { code: 'NOT_FOUND' });
  }
});

test('all-time order statistics preserve supplied totals and revenue independently of recent pages', () => {
  const dto = { ...emptyOrderStatistics, totalOrders: 100, pendingOrders: 20, approvedOrders: 10, shippedOrders: 15, deliveredOrders: 50, canceledOrders: 5, totalRevenue: 98765.43 };
  const result = adaptOrderStatistics(dto);
  assert.equal(result.totalOrders, 100);
  assert.equal(result.totalRevenue, 98765.43);
  assert.equal(result.canceledOrders, 5);
  assert.equal(adaptOrderStatistics(emptyOrderStatistics).totalRevenue, 0);
  assert.throws(() => adaptOrderStatistics({ ...dto, pendingOrders: undefined }), { code: 'INVALID_RESPONSE' });
  assert.throws(() => adaptOrderStatistics({ ...dto, totalOrders: 99 }), { code: 'INVALID_RESPONSE' });
  assert.throws(() => adaptOrderStatistics({ ...dto, totalRevenue: '0' }), { code: 'INVALID_RESPONSE' });
});

test('recent orders retain server ordering, real statuses, decimals and nullable names; only latest five render', () => {
  const dto = { page: 1, pageSize: 20, totalCount: 50, items: [6, 5, 4, 3, 2, 1].map(order) };
  dto.items[0].customerName = null;
  const result = adaptRecentOrders(dto);
  assert.deepEqual(result.map(item => item.id), [6, 5, 4, 3, 2]);
  assert.equal(result[0].customerName, null);
  assert.equal(result[0].date, '2026-11-20T09:30:00.000Z');
  assert.equal(result[0].total, 123.45);
  assert.equal(result[0].status, 'Pending');
  assert.throws(() => adaptRecentOrders({ ...dto, page: 2 }), { code: 'INVALID_RESPONSE' });
  assert.throws(() => adaptRecentOrders({ ...dto, items: [{ ...order(1), status: 'Processing' }] }), { code: 'INVALID_RESPONSE' });
  assert.deepEqual(adaptRecentOrders({ page: 1, pageSize: 20, totalCount: 0, items: [] }), []);
});

test('order dates normalize UTC-without-offset and explicit offsets without inventing missing dates', () => {
  assert.equal(orderDate('2026-11-20T11:30:00+02:00').toISOString(), '2026-11-20T09:30:00.000Z');
  for (const value of [null, '', 'invalid', '2026-13-20T09:30:00']) assert.throws(() => orderDate(value), { code: 'INVALID_RESPONSE' });
});

test('overview requests support cancellation before dispatch and do not retry failures', async () => {
  const { service, calls } = transport();
  const controller = new AbortController(); controller.abort();
  await assert.rejects(service.getStatistics({ signal: controller.signal }), { name: 'AbortError' });
  assert.equal(calls.length, 0);
  let failures = 0;
  const error = Object.assign(new Error('unavailable'), { status: 503 });
  const failing = createDashboardOverviewService({ get: async () => { failures++; throw error; } });
  await assert.rejects(failing.getStatistics(), error);
  assert.equal(failures, 1);
});

test('SuperAdmin counts Customer accounts across all pages, including accounts without orders, excluding administrative roles', async () => {
  const users = Array.from({ length: 21 }, (_, index) => ({ id: `user-${index}`, roles: ['Customer'], isActive: index !== 0 }));
  users[1].roles = ['Admin'];
  users[2].roles = ['SuperAdmin'];
  users[3].roles = ['Customer', 'Admin'];
  users[4].roles = ['SuperAdmin', 'Customer'];
  users[5].roles = [];
  // No orders or order-count fields are needed: new and inactive Customer accounts count too.
  const calls = [];
  const client = createApiClient({ baseUrl: 'https://overview.fixture.test', adapter: async config => {
    calls.push(config);
    const url = new URL(config.url);
    assert.equal(url.pathname, '/api/Admin/Users/GetAll');
    assert.equal(config.method, 'get');
    assert.equal(config.apiAuth, true);
    assert.equal(config.headers.get('Authorization'), 'Bearer test-session-token');
    assert.deepEqual([...url.searchParams.keys()], ['Page']);
    const page = Number(url.searchParams.get('Page'));
    const data = { page, pageSize: 20, totalCount: users.length, items: users.slice((page - 1) * 20, page * 20) };
    return { config, status: 200, headers: { 'Content-Type': 'application/json' }, data: JSON.stringify({ success: true, data }) };
  } });
  client.setAccessTokenProvider(() => 'test-session-token');
  assert.equal(await createDashboardOverviewService(client).getCustomerCount('SuperAdmin'), 16);
  assert.deepEqual(calls.map(config => new URL(config.url).searchParams.get('Page')), ['1', '2']);
});

test('Admin uses only the order-associated customer endpoint and its totalCount; empty responses work for both roles', async () => {
  const { service, calls } = transport({ ...emptyOverviewResponses, '/api/Admin/Users/Customers': {
    page: 1, pageSize: 20, totalCount: 43, items: [{ id: 'customer-with-orders', fullName: 'Customer' }],
  } });
  assert.equal(await service.getCustomerCount('Admin'), 43);
  assert.equal(calls.length, 1);
  assert.equal(new URL(calls[0].url).pathname, '/api/Admin/Users/Customers');
  assert.equal(new URL(calls[0].url).search, '?Page=1');
  assert.equal(calls[0].headers.get('Authorization'), 'Bearer test-session-token');
  const empty = transport();
  for (const role of ['SuperAdmin', 'Admin']) assert.equal(await empty.service.getCustomerCount(role), 0);
  await assert.rejects(empty.service.getCustomerCount('Customer'), { code: 'INVALID_RESPONSE' });
  assert.equal(empty.calls.length, 2, 'An unauthorized role must not dispatch a user request');
});

test('SuperAdmin rejects missing roles, partial or inconsistent pages and duplicate accounts instead of guessing a count', async () => {
  const user = { id: 'customer', roles: ['Customer'] };
  const page = { page: 1, pageSize: 1, totalCount: 1, items: [user] };
  for (const roles of [undefined, null, 'Customer', [null], ['']]) {
    assert.throws(() => adaptUserManagementPage({ ...page, items: [{ ...user, roles }] }), { code: 'INVALID_RESPONSE' });
  }
  for (const second of [
    { page: 2, pageSize: 1, totalCount: 2, items: [user] },
    { page: 2, pageSize: 1, totalCount: 2, items: [] },
    { page: 2, pageSize: 1, totalCount: 3, items: [{ ...user, id: 'other' }] },
    { page: 1, pageSize: 1, totalCount: 2, items: [{ ...user, id: 'other' }] },
  ]) {
    let calls = 0;
    const service = createDashboardOverviewService({ get: async () => ({ data: ++calls === 1 ? { ...page, totalCount: 2 } : second }) });
    await assert.rejects(service.getCustomerCount('SuperAdmin'), { code: 'INVALID_RESPONSE' });
    assert.equal(calls, 2);
  }
});

test('customer counts propagate page failures without retry or partial totals and support cancellation', async () => {
  const failure = Object.assign(new Error('unavailable'), { status: 503 });
  let calls = 0;
  const client = { get: async () => {
    if (++calls === 2) throw failure;
    return { data: { page: 1, pageSize: 1, totalCount: 2, items: [{ id: 'customer', roles: ['Customer'] }] } };
  } };
  await assert.rejects(createDashboardOverviewService(client).getCustomerCount('SuperAdmin'), failure);
  assert.equal(calls, 2);
  const { service, calls: requests } = transport();
  const controller = new AbortController(); controller.abort();
  for (const role of ['Admin', 'SuperAdmin']) await assert.rejects(service.getCustomerCount(role, { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(requests.length, 0);
  const betweenPages = new AbortController();
  let pages = 0;
  const interrupted = createDashboardOverviewService({ get: async () => {
    pages++;
    betweenPages.abort();
    return { data: { page: 1, pageSize: 1, totalCount: 2, items: [{ id: 'customer', roles: ['Customer'] }] } };
  } });
  await assert.rejects(interrupted.getCustomerCount('SuperAdmin', { signal: betweenPages.signal }), { name: 'AbortError' });
  assert.equal(pages, 1);
});
