import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { setTimeout as delay } from 'node:timers/promises';
import { createApiClient } from '../src/api/apiClient.js';
import { SESSION_KEY } from '../src/utils/auth.js';
import { fixtureServices } from './fixtures/publicApi.js';
import { savedOrder, orderPage, orderSummary, orderStatistics } from './fixtures/adminOrders.js';
import { orderStatuses } from '../src/adapters/dashboardOverviewAdapter.js';
import { paymentStatuses } from '../src/adapters/adminOrderAdapter.js';

test('Orders Management protects roles, preserves saved values and safely executes verified fulfillment actions', async t => {
  const dom = new JSDOM('<html><body><div id="root"></div></body></html>', { url: 'http://localhost/admin/orders', pretendToBeVisual: true });
  const { window } = dom, originals = new Map();
  const globals = { window, document: window.document, getComputedStyle: window.getComputedStyle.bind(window), requestAnimationFrame: window.requestAnimationFrame.bind(window), cancelAnimationFrame: window.cancelAnimationFrame.bind(window), IS_REACT_ACT_ENVIRONMENT: true };
  for (const name of ['HTMLElement','HTMLInputElement','HTMLSelectElement','HTMLButtonElement','Element','Node','NodeFilter','MutationObserver','CustomEvent','Event','MouseEvent','KeyboardEvent','FocusEvent','FormData','FileReader','localStorage']) globals[name] = window[name];
  for (const name of ['ResizeObserver','IntersectionObserver']) globals[name] = class { observe() {} unobserve() {} disconnect() {} };
  for (const [name, value] of Object.entries(globals)) { originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name)); Object.defineProperty(globalThis, name, { value, configurable: true, writable: true }); }
  window.scrollTo = () => {}; window.matchMedia = media => ({ matches: false, media, addEventListener() {}, removeEventListener() {} });
  const vite = await createServer({ server: { middlewareMode: true, ws: false, watch: null }, appType: 'custom' });
  const { default: React, act } = await import('react'), { createRoot } = await import('react-dom/client'), { default: App } = await vite.ssrLoadModule('/src/App.jsx');
  const originalError = console.error, warnings = []; console.error = (...args) => { warnings.push(args.join(' ')); originalError(...args); };
  let root, orders, calls, errors, mutationError, holdReads, holdMutations, pending;
  const client = createApiClient({ baseUrl: 'https://orders-ui.fixture.test', adapter: async config => {
    calls.push(config); assert(config.apiAuth); assert.equal(config.headers.get('Authorization'), 'Bearer ' + window.sessionStorage.getItem(SESSION_KEY));
    const url = new URL(config.url), path = url.pathname, read = config.method === 'get';
    assert.match(path, /^\/api\/Admin\/AdminOrders\/(GetAll|Statistics|GetById\/\d+|Approve\/\d+|Ship\/\d+|Deliver\/\d+)$/);
    assert(read || config.method === 'patch'); assert(!/Cancel|Stock|Payment/.test(path), 'No cancellation, stock or direct payment writes');
    if (read && holdReads || !read && holdMutations) await new Promise(resolve => { pending.push(resolve); config.signal?.addEventListener('abort', resolve, { once: true }); });
    const failure = read ? errors[path] : mutationError;
    if (failure?.network) throw new Error('Lost mutation response');
    if (failure) return { config, status: failure.status, headers: {}, data: JSON.stringify({ success: false, errorCode: failure.code || 'UNAVAILABLE', message: failure.message || 'Request denied' }) };
    let data;
    if (path.endsWith('/GetAll')) {
      let filtered = orders;
      for (const key of ['Status', 'PaymentMethod', 'PaymentStatus']) if (url.searchParams.has(key)) filtered = filtered.filter(order => order[key[0].toLowerCase() + key.slice(1)] === url.searchParams.get(key));
      const page = Number(url.searchParams.get('Page'));
      data = orderPage(filtered.slice((page - 1) * 20, page * 20).map(orderSummary), filtered.length, page);
    } else if (path.endsWith('/Statistics')) {
      data = { ...orderStatistics, totalOrders: orders.length, totalRevenue: orders.filter(o => o.paymentStatus === 'Paid').reduce((sum, o) => sum + o.totalAmount, 0) };
      for (const status of ['Pending','Approved','Shipped','Delivered','Canceled']) data[status.toLowerCase() + 'Orders'] = orders.filter(o => o.status === status).length;
    } else {
      const order = orders.find(order => order.id === Number(path.split('/').pop())); assert(order);
      if (!read) {
        const body = config.data ? JSON.parse(config.data) : undefined;
        if (path.includes('/Approve/')) { assert.equal(order.status, 'Pending'); assert.equal(body, undefined); order.status = 'Approved'; }
        if (path.includes('/Ship/')) { assert.equal(order.status, 'Approved'); assert.deepEqual(Object.keys(body).sort(), ['carrierName','trackingNumber']); order.status = 'Shipped'; order.carrierName = body.carrierName; order.trackingNumber = body.trackingNumber; order.shippedDate = '2026-11-02T11:00:00Z'; }
        if (path.includes('/Deliver/')) { assert.equal(order.status, 'Shipped'); assert.equal(body.confirmCashCollected, true); order.status = 'Delivered'; order.paymentStatus = 'Paid'; order.deliveredDate = '2026-11-03T11:00:00Z'; }
      }
      data = order;
    }
    return { config, status: 200, headers: {}, data: JSON.stringify({ success: true, data, message: read ? null : 'Order updated successfully' }) };
  } });
  const flush = async (ms = 65) => act(async () => { await delay(ms); });
  async function mount(role = 'Admin', options = {}) {
    if (root) await act(async () => root.unmount()); window.sessionStorage.clear(); localStorage.clear();
    window.sessionStorage.setItem(SESSION_KEY, 'test.' + Buffer.from(JSON.stringify({ sub: 'order-manager', name: 'Manager', role, exp: Math.floor(Date.now() / 1000) + 1800 })).toString('base64url') + '.test');
    window.history.replaceState({}, '', role === 'SuperAdmin' ? '/superadmin/orders' : '/admin/orders');
    orders = structuredClone(options.orders || [savedOrder]); calls = []; errors = options.errors || {}; mutationError = null; holdReads = Boolean(options.holdReads); holdMutations = false; pending = [];
    root = createRoot(document.getElementById('root')); await act(async () => root.render(React.createElement(React.StrictMode, null, React.createElement(App, { client, services: fixtureServices().services })))); await flush();
  }
  async function click(selector) { const node = typeof selector === 'string' ? document.querySelector(selector) : selector; assert(node, `Click target ${selector}`); await act(async () => { node.focus(); node.click(); }); await flush(); }
  async function input(selector, value) { const node = document.querySelector(selector); assert(node, selector); await act(async () => { const prototype = node.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(prototype, 'value').set.call(node, value); node.dispatchEvent(new window.Event(node.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); }); }
  async function submit(selector) { await act(async () => document.querySelector(selector).dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }))); await flush(); }
  const mutations = () => calls.filter(call => call.method !== 'get');
  const open = () => click('[aria-label="View order 41"]');
  const action = text => click([...document.querySelectorAll('.orders-details .orders-actions button')].find(node => node.textContent === text));
  try {
    await t.test('both roles have protected listing and statistics; Customer denial and existing navigation remain intact', async () => {
      for (const role of ['Admin','SuperAdmin']) {
        await mount(role); assert.equal(document.querySelector('main h1').textContent, 'Orders Management'); assert.equal(document.querySelectorAll('.orders-table tbody tr').length, 1);
        assert.match(document.querySelector('.orders-table').textContent, /Cash on delivery/); assert.match(document.querySelector('.orders-table').textContent, /1 Nov 2026/); assert.match(document.querySelector('.orders-table').textContent, /240/);
        assert.equal(calls.length, 2); assert.equal(mutations().length, 0);
        assert(document.querySelector(`.dashboard-nav-item[href="/${role.toLowerCase()}/bundles"]`)); assert.equal(Boolean(document.querySelector('.dashboard-nav-item[href="/superadmin/admin-management"]')), role === 'SuperAdmin');
      }
      await mount('Customer'); assert.match(document.querySelector('[role="alert"]').textContent, /do not have access/); assert.equal(calls.length, 0);
    });
    await t.test('loading, aborts, empty states and independent statistics/list errors have real retry controls', async () => {
      await mount('Admin', { holdReads: true }); assert(document.querySelector('[aria-label="Loading orders"]')); assert(document.querySelector('[aria-label="Loading order statistics"]')); const started = [...calls]; await act(async () => root.unmount()); root = null; assert(started.every(call => call.signal.aborted));
      await mount('Admin', { orders: [] }); assert.match(document.querySelector('.orders-empty').textContent, /No orders to display/); assert.match(document.querySelector('.orders-count').textContent, /0 matching/);
      await mount('Admin', { errors: { '/api/Admin/AdminOrders/Statistics': { status: 503 } } }); assert(document.querySelector('.orders-table')); assert.match(document.querySelector('[role="alert"]').textContent, /Request denied/); errors = {}; await click('.orders-error button'); assert(document.querySelector('.orders-statistics'));
      await mount('Admin', { errors: { '/api/Admin/AdminOrders/GetAll': { status: 403 } } }); assert(document.querySelector('.orders-statistics')); assert.equal(document.querySelector('.orders-table'), null); assert.match(document.querySelector('[role="alert"]').textContent, /permission/); errors = {}; await click('.orders-error button'); assert(document.querySelector('.orders-table'));
    });
    await t.test('all API order and payment statuses use identical semantic badges in listing and details for both roles', async () => {
      const tones = { Pending: 'amber', Approved: 'blue', Shipped: 'purple', Delivered: 'green', Canceled: 'red', Paid: 'green', Failed: 'red', Refunded: 'purple' };
      const records = [
        ...orderStatuses.map(status => ({ ...savedOrder, status, paymentStatus: 'Pending' })),
        ...paymentStatuses.map(paymentStatus => ({ ...savedOrder, status: 'Pending', paymentStatus })),
      ].map((order, index) => ({ ...order, id: 41 + index }));
      const check = (badge, status) => {
        assert(badge, `${status} badge exists`);
        assert.equal(badge.textContent, status, 'API labels must not be renamed');
        assert.equal(badge.className, 'orders-status orders-status--' + tones[status]);
      };
      for (const role of ['Admin', 'SuperAdmin']) {
        await mount(role, { orders: records });
        for (const order of records) {
          const row = [...document.querySelectorAll('.orders-table tbody tr')].find(row => row.querySelector('th').textContent === '#' + order.id);
          const badges = row.querySelectorAll('.orders-status');
          check(badges[0], order.paymentStatus); check(badges[1], order.status);
          await click(`[aria-label="View order ${order.id}"]`);
          const detail = label => [...document.querySelectorAll('.orders-fields dt')].find(node => node.textContent === label).parentElement.querySelector('.orders-status');
          check(detail('Order status'), order.status); check(detail('Payment status'), order.paymentStatus);
          await click('.modal-content [aria-label="Close dialog"]');
        }
        assert.equal(mutations().length, 0, 'Badge rendering must never change order or payment state');
      }
    });
    await t.test('server pagination and filters send exact parameters without filtering one page as a complete dataset', async () => {
      const records = Array.from({ length: 21 }, (_, i) => ({ ...savedOrder, id: i + 41, status: i === 20 ? 'Canceled' : 'Pending' }));
      await mount('Admin', { orders: records }); assert.equal(document.querySelectorAll('.orders-table tbody tr').length, 20); assert.match(document.querySelector('.orders-count').textContent, /21 matching/);
      await click('.orders-pagination button:last-child'); assert.equal(document.querySelectorAll('.orders-table tbody tr').length, 1); assert.match(document.querySelector('.orders-count').textContent, /Page 2/);
      await input('[name="status"]', 'Canceled'); await submit('.orders-filters'); assert.match(document.querySelector('.orders-count').textContent, /1 matching orders · Page 1/);
      let url = new URL(calls.filter(c => c.url.includes('/GetAll')).at(-1).url); assert.equal(url.searchParams.get('Status'), 'Canceled'); assert.equal(url.searchParams.get('Page'), '1');
      await input('[name="from"]', '2026-11-01'); await input('[name="to"]', '2026-11-21'); await submit('.orders-filters'); url = new URL(calls.filter(c => c.url.includes('/GetAll')).at(-1).url); assert.equal(url.searchParams.get('From'), '2026-11-01'); assert.equal(url.searchParams.get('To'), '2026-11-21');
      const before = calls.length; await input('[name="from"]', '2026-11-22'); await submit('.orders-filters'); assert.equal(calls.length, before); assert.match(document.querySelector('[role="alert"]').textContent, /From must/);
      await click('.orders-filters button[type="button"]'); assert.match(document.querySelector('.orders-count').textContent, /21 matching orders · Page 1/);
    });
    await t.test('details use saved customer/delivery/price and bundle snapshots with no current-product requests', async () => {
      await mount(); await open(); const details = document.querySelector('.orders-details');
      for (const text of ['Order Customer','+970599123456','customer@example.test','Nablus','Saved street','Saved controller','10%','Saved bundle','Version 3','Saved accessory','Final order total']) assert(details.textContent.includes(text), text);
      assert.match(details.querySelector('.orders-table').textContent, /100/); assert.match(details.querySelector('.orders-table').textContent, /90/); assert.match(details.querySelector('.orders-table').textContent, /180/); assert.equal(details.querySelector('img').src, savedOrder.bundleItems[0].image);
      assert.equal(calls.length, 3); assert.equal(mutations().length, 0); assert.equal(document.querySelector('.orders-confirmation'), null);
      assert.match(details.textContent, /Cancellation is disabled/); assert(![...details.querySelectorAll('button')].some(node => /Cancel order|Paid/.test(node.textContent)));
    });
    await t.test('missing optional details and details errors remain honest and retryable', async () => {
      await mount('Admin', { orders: [{ ...savedOrder, customerName: null, customerEmail: null, customerPhoneNumber: null, city: null, street: null, items: [{ ...savedOrder.items[0], originalPrice: null, discount: null }], bundleItems: [] }] }); await open(); assert.match(document.querySelector('.orders-details').textContent, /Not provided/); assert.equal(document.querySelector('.orders-details img'), null);
      await mount('Admin', { errors: { '/api/Admin/AdminOrders/GetById/41': { status: 404, message: 'Order not found' } } }); await open(); assert.equal(document.querySelector('.orders-details'), null); assert.match(document.querySelector('.modal-content [role="alert"]').textContent, /Order not found/); errors = {}; await click('.modal-content .orders-error button'); assert(document.querySelector('.orders-details'));
    });
    await t.test('confirmation dismissal does not mutate; approval prevents duplicates, close and reload while pending, then refreshes all resources', async () => {
      await mount(); await open(); await action('Approve order'); await click('.orders-confirmation button[type="button"]'); assert.equal(mutations().length, 0); assert.equal(document.querySelector('.orders-confirmation'), null);
      await action('Approve order'); holdMutations = true; await submit('.orders-confirmation'); await submit('.orders-confirmation'); assert.equal(mutations().length, 1); assert.equal(orders[0].status, 'Pending'); assert(document.querySelector('.orders-confirmation button[type="submit"]').disabled);
      assert(document.querySelector('.orders-details .orders-actions button').disabled); await click('[aria-label="Close dialog"]'); assert(document.querySelector('.orders-details'));
      await act(async () => { holdMutations = false; for (const release of pending) release(); }); await flush();
      assert.equal(orders[0].status, 'Approved'); assert.equal(document.querySelector('.orders-confirmation'), null); assert.match(document.querySelector('.orders-details').textContent, /Order updated successfully/); assert.match(document.querySelector('.orders-details').textContent, /Approved/);
      assert.equal(calls.filter(c => c.url.includes('/GetById/')).length, 2); assert.equal(calls.filter(c => c.url.includes('/GetAll')).length, 2); assert.equal(calls.filter(c => c.url.includes('/Statistics')).length, 2); assert.equal(orders[0].paymentStatus, 'Pending');
    });
    await t.test('shipping and cash delivery require valid fields and explicit collection, only backend response changes payment', async () => {
      await mount('Admin', { orders: [{ ...savedOrder, status: 'Approved' }] }); await open(); await action('Ship order'); await submit('.orders-confirmation'); assert.equal(mutations().length, 0); assert.match(document.querySelector('.orders-confirmation [role="alert"]').textContent, /Carrier/);
      await input('[name="carrierName"]', ' Local Carrier '); await input('[name="trackingNumber"]', ' TRACK-41 '); await submit('.orders-confirmation'); assert.equal(orders[0].status, 'Shipped'); assert.equal(orders[0].paymentStatus, 'Pending'); assert.match(document.querySelector('.orders-details').textContent, /TRACK-41/);
      await action('Deliver order'); await submit('.orders-confirmation'); assert.equal(mutations().length, 1); assert.match(document.querySelector('.orders-confirmation [role="alert"]').textContent, /Confirm actual cash/);
      await click('[name="confirmCashCollected"]'); await submit('.orders-confirmation'); assert.equal(mutations().length, 2); assert.equal(orders[0].status, 'Delivered'); assert.equal(orders[0].paymentStatus, 'Paid'); assert.match(document.querySelector('.orders-details').textContent, /Delivered/); assert.equal(document.querySelector('.orders-confirmation'), null);
      assert(![...document.querySelectorAll('.orders-details button')].some(button => /Approve order|Ship order|Deliver order|Cancel order|Mark/.test(button.textContent)));
    });
    await t.test('API rejection preserves saved status; uncertain outcomes block further writes until a successful read', async () => {
      await mount(); await open(); await action('Approve order'); mutationError = { status: 409, code: 'INVALID_ORDER_STATE', message: 'Cannot approve this order' }; await submit('.orders-confirmation'); assert.equal(orders[0].status, 'Pending'); assert.match(document.querySelector('.orders-confirmation [role="alert"]').textContent, /Cannot approve/); assert.equal(mutations().length, 1);
      mutationError = { network: true }; await submit('.orders-confirmation'); assert.equal(mutations().length, 2); assert.equal(orders[0].status, 'Pending'); assert.match(document.querySelector('.orders-details [role="alert"]').textContent, /may have changed/); assert.equal(document.querySelector('.orders-confirmation'), null); assert([...document.querySelectorAll('.orders-details button')].find(node => node.textContent === 'Approve order').disabled);
      errors = { '/api/Admin/AdminOrders/GetById/41': { status: 503 } }; await action('Reload order details'); assert.equal(document.querySelector('.orders-details'), null); assert.equal(mutations().length, 2);
      errors = {}; mutationError = null; await click('.modal-content .orders-error button'); assert(![...document.querySelectorAll('.orders-details button')].find(node => node.textContent === 'Approve order').disabled);
    });
    await t.test('all statuses prohibit cancellation and unsupported payment actions, including product-only orders', async () => {
      for (const status of ['Pending','Approved','Shipped','Delivered','Canceled']) {
        await mount('Admin', { orders: [{ ...savedOrder, status, bundleItems: [] }] }); await open();
        assert(![...document.querySelectorAll('.orders-details button')].some(button => /Cancel order|Refund|Mark.*Paid/.test(button.textContent))); assert.equal(mutations().length, 0);
        assert.match(document.querySelector('.orders-policy').textContent, status === 'Pending' ? /does not safely enforce Pending-only/ : new RegExp(`order is ${status}`));
      }
      await mount('Admin', { orders: [{ ...savedOrder, paymentMethod: 'Visa', paymentStatus: 'Pending' }] }); await open(); assert(![...document.querySelectorAll('.orders-details button')].some(button => button.textContent === 'Approve order')); assert.match(document.querySelector('.orders-details').textContent, /Visa payment must be Paid/);
      assert.equal(calls.filter(c => c.method !== 'get').length, 0);
    });
    assert.deepEqual(warnings, []);
  } finally {
    console.error = originalError; if (root) await act(async () => root.unmount()); await vite.close(); dom.window.close();
    for (const [name, descriptor] of originals) if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name];
  }
});
