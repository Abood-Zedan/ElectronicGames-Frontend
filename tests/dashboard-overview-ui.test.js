import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { setTimeout as delay } from 'node:timers/promises';
import { createApiClient } from '../src/api/apiClient.js';
import { fixtureServices } from './fixtures/publicApi.js';
import { emptyOverviewResponses, emptyOrderStatistics } from './fixtures/dashboardOverview.js';
import { SESSION_KEY } from '../src/utils/auth.js';
import { money } from '../src/utils/catalog.js';

test('Overview UI uses authenticated real contracts with independent loading, failures, retries and cancellation', async t => {
  const dom = new JSDOM('<html><body><div id="root"></div></body></html>', { url: 'http://localhost/admin', pretendToBeVisual: true });
  const { window } = dom;
  const originals = new Map();
  const globals = { window, document: window.document, getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: window.requestAnimationFrame.bind(window), cancelAnimationFrame: window.cancelAnimationFrame.bind(window), IS_REACT_ACT_ENVIRONMENT: true };
  for (const name of ['HTMLElement', 'HTMLInputElement', 'HTMLButtonElement', 'Element', 'Node', 'NodeFilter', 'MutationObserver', 'CustomEvent', 'Event', 'MouseEvent', 'KeyboardEvent', 'FocusEvent', 'FormData', 'localStorage']) globals[name] = window[name];
  for (const name of ['ResizeObserver', 'IntersectionObserver']) globals[name] = class { observe() {} unobserve() {} disconnect() {} };
  for (const [name, value] of Object.entries(globals)) {
    originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  window.scrollTo = () => {};
  window.matchMedia = media => ({ matches: false, media, addEventListener() {}, removeEventListener() {} });
  const vite = await createServer({ server: { middlewareMode: true, ws: false, watch: null }, appType: 'custom' });
  const { default: React, act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { default: App } = await vite.ssrLoadModule('/src/App.jsx');
  let root, calls = [], responses, errorsByPath = {}, hold = false, pending = [], publicCalls = 0;
  const failures = [], originalError = console.error;
  console.error = (...args) => { failures.push(args.join(' ')); originalError(...args); };
  const populated = {
    ...emptyOverviewResponses,
    '/api/Admin/Products/GetAll': [{ id: 1, quantity: 0 }, { id: 2, quantity: 1 }, { id: 3, quantity: 50 }],
    '/api/Admin/Categories/GetAll': [{ id: 1 }, { id: 2 }],
    '/api/Admin/Brands/GetAll': [{ id: 1 }],
    '/api/Admin/Bundles/GetAll': { page: 1, pageSize: 1, totalCount: 19, items: [{ id: 1 }] },
    '/api/Admin/Users/Customers': { page: 1, pageSize: 20, totalCount: 1, items: [{ id: 'customer-with-orders', fullName: 'Customer with orders' }] },
    '/api/Admin/Users/GetAll': { page: 1, pageSize: 20, totalCount: 6, items: [
      { id: 'customer-with-orders', roles: ['Customer'] },
      { id: 'customer-without-orders', roles: ['Customer'], isActive: false },
      { id: 'admin', roles: ['Admin'] }, { id: 'superadmin', roles: ['SuperAdmin'] },
      { id: 'mixed-admin', roles: ['Customer', 'Admin'] }, { id: 'mixed-superadmin', roles: ['SuperAdmin', 'Customer'] },
    ] },
    '/api/Admin/AdminOrders/Statistics': { ...emptyOrderStatistics, totalOrders: 10, pendingOrders: 2, approvedOrders: 1, shippedOrders: 2, deliveredOrders: 4, canceledOrders: 1, totalRevenue: 9876.54 },
    '/api/Admin/AdminOrders/GetAll': { page: 1, pageSize: 20, totalCount: 10, items: [10, 9, 8, 7, 6, 5].map((id, index) => ({ id, customerName: index === 0 ? null : 'Customer ' + id,
      orderDate: '2026-11-20T09:30:00', totalAmount: 125.75, status: ['Pending', 'Approved', 'Shipped', 'Delivered', 'Canceled', 'Pending'][index], paymentMethod: 'Cash', paymentStatus: 'Pending' })) },
  };
  const client = createApiClient({ baseUrl: 'https://overview-ui.fixture.test', adapter: async config => {
    calls.push(config);
    assert.equal(config.method, 'get');
    assert.equal(config.apiAuth, true);
    assert.equal(config.headers.get('Authorization'), 'Bearer ' + window.sessionStorage.getItem(SESSION_KEY));
    const path = new URL(config.url).pathname;
    assert(Object.hasOwn(responses, path), 'Only verified overview routes may be requested');
    if (hold) await new Promise(resolve => { pending.push(resolve); config.signal.addEventListener('abort', resolve, { once: true }); });
    const failure = errorsByPath[path];
    return { config, status: failure?.status || 200, headers: { 'Content-Type': 'application/json' },
      data: JSON.stringify(failure ? { success: false, errorCode: failure.code || 'UNAVAILABLE', message: 'Private server diagnostic and token must never appear' } : { success: true, data: responses[path] }) };
  } });
  const publicServices = Object.fromEntries(Object.entries(fixtureServices().services).map(([domain, methods]) => [domain,
    Object.fromEntries(Object.entries(methods).map(([name, run]) => [name, (...args) => { publicCalls++; return run(...args); }]))]));
  const flush = async (ms = 70) => act(async () => { await delay(ms); });
  async function mount(role = 'Admin', { data = populated, errors = {}, loading = false } = {}) {
    if (root) await act(async () => root.unmount());
    window.sessionStorage.clear(); localStorage.clear();
    const jwt = 'test.' + Buffer.from(JSON.stringify({ sub: 'overview-user', name: 'Actual Overview User', role, exp: Math.floor(Date.now() / 1000) + 1800 })).toString('base64url') + '.test';
    window.sessionStorage.setItem(SESSION_KEY, jwt);
    window.history.replaceState({}, '', role === 'SuperAdmin' ? '/superadmin' : '/admin');
    calls = []; responses = data; errorsByPath = errors; hold = loading; pending = []; publicCalls = 0;
    root = createRoot(document.getElementById('root'));
    await act(async () => root.render(React.createElement(React.StrictMode, null, React.createElement(App, { client, services: publicServices }))));
    await flush();
  }
  async function click(selector) { const node = document.querySelector(selector); assert(node); await act(async () => node.click()); await flush(); }
  const card = label => document.querySelector(`.overview-stat[aria-label="${label}"]`);
  const panel = id => document.getElementById(id).closest('section');
  const counts = () => Object.fromEntries(Object.keys(emptyOverviewResponses).map(path => [path, calls.filter(config => new URL(config.url).pathname === path).length]));
  try {
    await t.test('both roles see real totals, stock, five recent orders, exact statuses and role-specific shortcuts', async () => {
      for (const role of ['Admin', 'SuperAdmin']) {
        await mount(role);
        assert.match(document.querySelector('main h1').textContent, /Actual Overview User/);
        assert.equal(card('Total Products').querySelector('strong').textContent, '3');
        assert.equal(card('Total Categories').querySelector('strong').textContent, '2');
        assert.equal(card('Total Brands').querySelector('strong').textContent, '1');
        assert.equal(card('Total Bundles').querySelector('strong').textContent, '19');
        assert.match(panel('overview-orders-title').textContent, /10/);
        assert(panel('overview-orders-title').textContent.includes(money(9876.54)));
        assert.equal(document.querySelectorAll('.overview-orders-table tbody tr').length, 5);
        assert.equal(document.querySelector('.overview-orders-table tbody th').textContent, '#10');
        assert.equal(document.querySelector('.overview-orders-table tbody td').textContent, '—');
        assert.equal(document.querySelector('.overview-orders-table time').dateTime, '2026-11-20T09:30:00.000Z');
        assert.match(document.querySelector('.overview-orders-table time').textContent, /20 Nov 2026, 09:30/);
        assert(document.querySelector('.overview-orders-table').textContent.includes(money(125.75)));
        for (const status of ['Pending', 'Approved', 'Shipped', 'Delivered', 'Canceled']) assert(document.querySelector('.overview-status-chart').textContent.includes(status));
        assert.match(panel('overview-inventory-title').textContent, /Products with stock2Zero-stock products1/);
        const customerLabel = role === 'SuperAdmin' ? 'Total Customers' : 'Customers with orders';
        assert.equal(card(customerLabel).querySelector('strong').textContent, role === 'SuperAdmin' ? '2' : '1');
        assert.match(card(customerLabel).textContent, role === 'SuperAdmin' ? /including those without orders.*Administrative accounts excluded/ : /Only customer accounts associated with orders/);
        assert.equal(card(role === 'SuperAdmin' ? 'Customers with orders' : 'Total Customers'), null);
        assert(!document.querySelector('main').textContent.includes('Low stock'));
        assert.equal(Boolean(document.querySelector(`.overview-shortcuts a[href="/superadmin/admin-management"]`)), role === 'SuperAdmin');
        assert(document.querySelector(`.overview-shortcuts a[href="/${role.toLowerCase()}/bundles"]`));
        assert.equal(calls.length, 7, 'StrictMode must not duplicate requests at the transport');
        for (const [path, count] of Object.entries(counts())) {
          const forbidden = role === 'SuperAdmin' ? '/api/Admin/Users/Customers' : '/api/Admin/Users/GetAll';
          assert.equal(count, path === forbidden ? 0 : 1, path);
        }
        assert.equal(publicCalls, 0);
        await click('.dashboard-mobile-toggle'); await click('[aria-label="Close dashboard navigation"]');
        assert.equal(calls.length, 7, 'Layout-only rerenders must not fetch again');
      }
    });
    await t.test('loading shows skeletons without misleading zero counts, then resolves actual data', async () => {
      await mount('Admin', { loading: true });
      assert(document.querySelectorAll('.overview-loading[role="status"]').length >= 7);
      assert.equal(document.querySelectorAll('.overview-stat-value, .overview-order-metric strong').length, 0);
      assert.equal(document.querySelector('.overview-orders-table'), null);
      await act(async () => { hold = false; for (const release of pending) release(); }); await flush();
      assert.equal(card('Total Products').querySelector('strong').textContent, '3');
      assert.equal(document.querySelector('.overview-loading'), null);
    });
    await t.test('empty arrays, zero aggregates and exact empty catalog envelopes show honest empty states', async () => {
      await mount('Admin', { data: emptyOverviewResponses, errors: {
        '/api/Admin/Products/GetAll': { status: 404, code: 'Products is empty' },
        '/api/Admin/Categories/GetAll': { status: 404, code: 'Category is empty' },
      } });
      assert.equal(document.querySelector('.overview-error'), null);
      for (const label of ['Total Products', 'Total Categories', 'Total Brands', 'Total Bundles', 'Customers with orders']) assert.equal(card(label).querySelector('strong').textContent, '0');
      assert.match(card('Customers with orders').textContent, /Only customer accounts associated with orders/);
      assert.match(panel('overview-orders-title').textContent, /No orders have been placed/);
      assert.match(panel('overview-recent-title').textContent, /No recent orders/);
      assert.match(panel('overview-inventory-title').textContent, /No products in the catalog/);
      assert.equal(document.querySelector('.overview-status-chart'), null);
      await mount('SuperAdmin', { data: emptyOverviewResponses });
      assert.equal(card('Total Customers').querySelector('strong').textContent, '0');
      assert.equal(document.querySelector('.overview-error'), null);
    });
    await t.test('partial statistics failure preserves catalog and recent orders; retry reloads only the failed request', async () => {
      await mount('Admin', { errors: { '/api/Admin/AdminOrders/Statistics': { status: 503 } } });
      assert(panel('overview-orders-title').querySelector('[role="alert"]'));
      assert.equal(card('Total Products').querySelector('strong').textContent, '3');
      assert.equal(document.querySelectorAll('.overview-orders-table tbody tr').length, 5);
      assert(!document.querySelector('main').textContent.includes('Private server diagnostic'));
      assert.equal(panel('overview-orders-title').querySelector('.overview-order-metric'), null);
      const before = counts();
      errorsByPath = {};
      await click('[aria-label="Retry order statistics"]');
      assert.equal(panel('overview-orders-title').querySelector('[role="alert"]'), null);
      const after = counts();
      assert.equal(after['/api/Admin/AdminOrders/Statistics'], before['/api/Admin/AdminOrders/Statistics'] + 1);
      for (const path of Object.keys(after).filter(path => !path.endsWith('/Statistics'))) assert.equal(after[path], before[path]);
    });
    await t.test('recent-order and catalog failures stay scoped, preserve successful revenue, and never become fake zeros', async () => {
      await mount('Admin', { errors: { '/api/Admin/AdminOrders/GetAll': { status: 503 }, '/api/Admin/Brands/GetAll': { status: 404 } } });
      assert(panel('overview-recent-title').querySelector('[role="alert"]'));
      assert.equal(card('Total Brands').querySelector('strong'), null);
      assert(card('Total Brands').querySelector('[role="alert"]'));
      assert.equal(card('Total Categories').querySelector('strong').textContent, '2');
      assert(panel('overview-orders-title').textContent.includes(money(9876.54)));
      assert.equal(document.querySelector('.overview-orders-table'), null);
    });
    await t.test('customer endpoint failures stay scoped and missing SuperAdmin roles never become a guessed count', async () => {
      for (const role of ['Admin', 'SuperAdmin']) {
        const path = role === 'SuperAdmin' ? '/api/Admin/Users/GetAll' : '/api/Admin/Users/Customers';
        const label = role === 'SuperAdmin' ? 'Total Customers' : 'Customers with orders';
        await mount(role, { errors: { [path]: { status: 503 } } });
        assert(card(label).querySelector('[role="alert"]'));
        assert.equal(card(label).querySelector('strong'), null);
        assert.equal(card('Total Products').querySelector('strong').textContent, '3');
        const before = counts();
        errorsByPath = {};
        await click(`[aria-label="Retry ${label.toLowerCase()}"]`);
        assert.equal(card(label).querySelector('strong').textContent, role === 'SuperAdmin' ? '2' : '1');
        for (const [route, count] of Object.entries(counts())) assert.equal(count, before[route] + (route === path ? 1 : 0));
      }
      await mount('SuperAdmin', { data: { ...populated, '/api/Admin/Users/GetAll': {
        page: 1, pageSize: 20, totalCount: 1, items: [{ id: 'missing-roles' }],
      } } });
      assert(card('Total Customers').querySelector('[role="alert"]'));
      assert.equal(card('Total Customers').querySelector('strong'), null);
      assert.equal(card('Total Bundles').querySelector('strong').textContent, '19');
    });
    await t.test('leaving the overview cancels pending requests; late data cannot restore the departed page', async () => {
      await mount('Admin', { loading: true });
      const started = [...calls];
      assert.equal(started.length, 7);
      responses = { ...responses, '/api/Admin/Bundles/GetAll': { page: 1, pageSize: 20, totalCount: 0, items: [] } };
      await click('.overview-shortcuts a[href="/admin/bundles"]');
      assert.equal(window.location.pathname, '/admin/bundles');
      assert(started.every(config => config.signal.aborted));
      await act(async () => { for (const release of pending) release(); }); await flush();
      assert.equal(document.querySelector('.dashboard-overview'), null);
      assert(document.querySelector('.bundle-management'));
      assert.equal(document.querySelector('main h1').textContent, 'Bundles Management');
      assert.match(document.querySelector('.bundle-management-empty').textContent, /No bundles yet/);
      const bundleRead = calls.find(config => new URL(config.url).pathname === '/api/Admin/Bundles/GetAll' && new URL(config.url).searchParams.get('PageSize') === '20');
      assert(bundleRead && !bundleRead.signal.aborted, 'The departed Overview reads are canceled without canceling the new Bundles page read');
    });
    await t.test('Customers remain denied before any overview request', async () => {
      await mount('Customer');
      assert.match(document.querySelector('[role="alert"]').textContent, /do not have access/);
      assert.equal(calls.length, 0);
      assert.equal(document.querySelector('.dashboard-overview'), null);
    });
    assert.deepEqual(failures, []);
  } finally {
    if (root) await act(async () => root.unmount());
    console.error = originalError;
    await vite.close(); dom.window.close();
    for (const [name, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  }
});
