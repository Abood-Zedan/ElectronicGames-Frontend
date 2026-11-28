import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { setTimeout as delay } from 'node:timers/promises';
import { createApiClient } from '../src/api/apiClient.js';
import { SESSION_KEY } from '../src/utils/auth.js';
import { fixtureServices } from './fixtures/publicApi.js';
import { accountRecords, managedCustomer, secondCustomer, customerPage, contact } from './fixtures/customerManagement.js';
import { savedOrder, orderSummary, orderPage } from './fixtures/adminOrders.js';

test('Customers Management preserves role separation, accurate scope, private details, read-only history and safe activation', async t => {
  const dom = new JSDOM('<html><body><div id="root"></div></body></html>', { url: 'http://localhost/superadmin/customers', pretendToBeVisual: true });
  const { window } = dom, originals = new Map();
  const globals = { window, document: window.document, getComputedStyle: window.getComputedStyle.bind(window), requestAnimationFrame: window.requestAnimationFrame.bind(window), cancelAnimationFrame: window.cancelAnimationFrame.bind(window), IS_REACT_ACT_ENVIRONMENT: true };
  for (const name of ['HTMLElement','HTMLInputElement','HTMLSelectElement','HTMLButtonElement','Element','Node','NodeFilter','MutationObserver','CustomEvent','Event','MouseEvent','KeyboardEvent','FocusEvent','FormData','FileReader','localStorage']) globals[name] = window[name];
  for (const name of ['ResizeObserver','IntersectionObserver']) globals[name] = class { observe() {} unobserve() {} disconnect() {} };
  for (const [name, value] of Object.entries(globals)) { originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name)); Object.defineProperty(globalThis, name, { value, configurable: true, writable: true }); }
  window.scrollTo = () => {}; window.matchMedia = media => ({ matches: false, media, addEventListener() {}, removeEventListener() {} });
  const vite = await createServer({ server: { middlewareMode: true, ws: false, watch: null }, appType: 'custom' });
  const { default: React, act } = await import('react'), { createRoot } = await import('react-dom/client'), { default: App } = await vite.ssrLoadModule('/src/App.jsx');
  const originalError = console.error, warnings = []; console.error = (...args) => { warnings.push(args.join(' ')); originalError(...args); };
  let root, users, orders, originalOrders, calls, errors, mutationError, holdPaths, holdMutations, pending, mountedRole;
  const eligible = user => user.roles.includes('Customer') && !user.roles.some(role => ['Admin','SuperAdmin'].includes(role));
  const client = createApiClient({ baseUrl: 'https://customers-ui.fixture.test', adapter: async config => {
    calls.push(config); assert(config.apiAuth); assert.equal(config.headers.get('Authorization'), 'Bearer ' + window.sessionStorage.getItem(SESSION_KEY));
    const url = new URL(config.url), path = url.pathname, read = config.method === 'get';
    assert.match(path, /^\/api\/Admin\/(Users\/(GetAll|GetById\/[^/]+|Customers(?:\/[^/]+)?|Enable\/[^/]+|Disable\/[^/]+)|AdminOrders\/(GetAll|GetById\/\d+))$/);
    assert(read || config.method === 'patch'); if (!read) { assert.equal(mountedRole, 'SuperAdmin'); assert.match(path, /\/Users\/(Enable|Disable)\//); assert.equal(config.data, undefined); }
    if (read && holdPaths.has(path) || !read && holdMutations) await new Promise(resolve => { pending.push({ path, resolve }); config.signal?.addEventListener('abort', resolve, { once: true }); });
    const failure = read ? errors[path] : mutationError;
    if (failure && !failure.network) return { config, status: failure.status, headers: {}, data: JSON.stringify({ success: false, errorCode: failure.code || 'UNAVAILABLE', message: failure.message || 'Request denied' }) };
    let data;
    if (path === '/api/Admin/Users/GetAll' || path === '/api/Admin/Users/Customers') {
      assert(read); if (path.endsWith('/GetAll')) assert.equal(mountedRole, 'SuperAdmin');
      let matches = path.endsWith('/GetAll') ? users : users.filter(user => eligible(user) && orders.some(order => order.userId === user.id));
      const search = url.searchParams.get('Search')?.toLowerCase(); if (search) matches = matches.filter(user => [user.fullName,user.email,user.phoneNumber].some(value => value?.toLowerCase().includes(search)));
      const page = Number(url.searchParams.get('Page')); const sliced = matches.slice((page - 1) * 20, page * 20);
      data = customerPage(path.endsWith('/GetAll') ? sliced : sliced.map(contact), matches.length, page);
    } else if (path.startsWith('/api/Admin/Users/')) {
      const id = decodeURIComponent(path.split('/').pop()), user = users.find(user => user.id === id); assert(user);
      if (read) {
        if (path.includes('/GetById/')) { assert.equal(mountedRole, 'SuperAdmin'); data = { ...user, passwordHash: 'DO-NOT-EXPOSE-HASH', codeResetPasswordHash: 'DO-NOT-EXPOSE-RESET', token: 'DO-NOT-EXPOSE-TOKEN' }; }
        else { assert(eligible(user) && orders.some(order => order.userId === id)); data = contact(user); }
      } else {
        assert(eligible(user)); assert.notEqual(user.id, 'manager-account');
        if (!failure?.network || failure.commit) user.isActive = path.includes('/Enable/');
        if (failure?.network) throw new Error('Lost activation response');
        data = { id: user.id, isActive: user.isActive }; assert.deepEqual(orders, originalOrders, 'Activation must preserve every saved order');
      }
    } else if (path.endsWith('/GetAll')) {
      assert(read); assert.deepEqual([...url.searchParams.keys()], ['Page']); const page = Number(url.searchParams.get('Page'));
      data = orderPage(orders.slice((page - 1) * 20, page * 20).map(orderSummary), orders.length, page);
    } else { assert(read); data = orders.find(order => order.id === Number(path.split('/').pop())); assert(data); }
    return { config, status: 200, headers: {}, data: JSON.stringify({ success: true, data, message: read ? null : 'Account status updated successfully' }) };
  } });
  const flush = async (ms = 65) => act(async () => { await delay(ms); });
  async function mount(role = 'SuperAdmin', options = {}) {
    if (root) await act(async () => root.unmount()); window.sessionStorage.clear(); localStorage.clear();
    window.sessionStorage.setItem(SESSION_KEY, 'test.' + Buffer.from(JSON.stringify({ sub: 'manager-account', name: 'Manager', role, exp: Math.floor(Date.now() / 1000) + 1800 })).toString('base64url') + '.test');
    window.history.replaceState({}, '', role === 'SuperAdmin' ? '/superadmin/customers' : '/admin/customers');
    mountedRole = role; users = structuredClone(options.users || accountRecords); orders = structuredClone(options.orders || [{ ...savedOrder, userId: managedCustomer.id }]); originalOrders = structuredClone(orders);
    calls = []; errors = options.errors || {}; mutationError = null; holdPaths = new Set(options.holdPaths || []); holdMutations = false; pending = [];
    root = createRoot(document.getElementById('root')); await act(async () => root.render(React.createElement(React.StrictMode, null, React.createElement(App, { client, services: fixtureServices().services })))); await flush();
  }
  async function click(selector) { const node = typeof selector === 'string' ? document.querySelector(selector) : selector; assert(node, `Click target ${selector}`); await act(async () => { node.focus(); node.click(); }); await flush(); }
  async function input(selector, value) { const node = document.querySelector(selector); assert(node, selector); await act(async () => { const prototype = node.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(prototype, 'value').set.call(node, value); node.dispatchEvent(new window.Event(node.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); }); }
  async function apply() { await act(async () => document.querySelector('.customers-filters').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }))); await flush(); }
  const button = text => [...document.querySelectorAll('.customers-details button')].find(node => node.textContent === text);
  const open = name => click(`[aria-label="View customer ${name || managedCustomer.fullName}"]`);
  const close = () => click('[aria-label="Close dialog"]');
  const mutations = () => calls.filter(call => call.method !== 'get');
  try {
    await t.test('SuperAdmin includes customers without orders and excludes all administrative/mixed accounts; Admin has its honest limited scope', async () => {
      await mount(); assert.equal(document.querySelector('main h1').textContent, 'Customers Management'); assert.equal(document.querySelectorAll('.customers-table tbody tr').length, 2); assert.match(document.querySelector('.customers-count').textContent, /2 matching of 2 customer accounts/);
      assert.match(document.querySelector('.customers-table').textContent, /Bob Without Orders/); assert(!document.querySelector('.customers-table').textContent.includes('Admin Account')); assert(!document.querySelector('.customers-table').textContent.includes('Mixed')); assert.deepEqual([...document.querySelectorAll('.customers-status')].map(node => node.textContent), ['Active','Disabled']); assert.equal(calls.length, 1);
      assert(document.querySelector('.dashboard-nav-item[href="/superadmin/admin-management"]')); assert(document.querySelector('.dashboard-nav-item[href="/superadmin/bundles"]'));
      await mount('Admin'); assert.equal(document.querySelectorAll('.customers-table tbody tr').length, 1); assert.match(document.querySelector('.customers-count').textContent, /1 matching customers with orders/); assert.equal(document.querySelector('.customers-status'), null); assert.equal(document.querySelector('[name="active"]'), null); assert.equal(document.querySelector('[name="city"]'), null); assert.equal(document.querySelector('.dashboard-nav-item[href="/superadmin/admin-management"]'), null); assert(document.querySelector('.dashboard-nav-item[href="/admin/bundles"]')); assert(calls.every(c => c.url.includes('/Users/Customers')));
      await mount('Customer'); assert.match(document.querySelector('[role="alert"]').textContent, /do not have access/); assert.equal(calls.length, 0);
    });
    await t.test('loading, cancellation, zero counts, errors and retries do not produce partial or invented customers', async () => {
      await mount('SuperAdmin', { holdPaths: ['/api/Admin/Users/GetAll'] }); assert(document.querySelector('[aria-label="Loading customers"]')); assert.equal(document.querySelector('.customers-count'), null); const started = [...calls]; await act(async () => root.unmount()); root = null; assert(started.every(call => call.signal.aborted));
      for (const role of ['Admin','SuperAdmin']) { await mount(role, { users: [], orders: [] }); assert.match(document.querySelector('.customers-empty').textContent, /No customers found/); assert.match(document.querySelector('.customers-count').textContent, /0 matching/); }
      await mount('SuperAdmin', { errors: { '/api/Admin/Users/GetAll': { status: 403 } } }); assert.match(document.querySelector('[role="alert"]').textContent, /permission/); assert.equal(document.querySelector('.customers-count'), null); errors = {}; await click('.customers-error button'); assert.equal(document.querySelectorAll('.customers-table tbody tr').length, 2);
    });
    await t.test('complete SuperAdmin collection supports local pagination/search/status/city without counting a partial user page', async () => {
      const records = [...Array.from({ length: 21 }, (_, i) => ({ ...managedCustomer, id: 'complete-' + i, fullName: 'Customer ' + i })), ...accountRecords];
      await mount('SuperAdmin', { users: records }); assert.equal(calls.length, 2); assert.match(document.querySelector('.customers-count').textContent, /23 matching of 23/); assert.equal(document.querySelectorAll('.customers-table tbody tr').length, 20);
      await click('.customers-pagination button:last-child'); assert.equal(document.querySelectorAll('.customers-table tbody tr').length, 3); assert.equal(calls.length, 2);
      await input('[name="search"]', '+972599'); await apply(); assert.match(document.querySelector('.customers-table').textContent, /Bob Without Orders/); assert.match(document.querySelector('.customers-count').textContent, /1 matching of 23/); assert.equal(calls.length, 2);
      await input('[name="search"]', ''); await input('[name="active"]', 'disabled'); await input('[name="city"]', 'RAMALLAH'); await apply(); assert.equal(document.querySelectorAll('.customers-table tbody tr').length, 1);
      await input('[name="city"]', 'Unknown'); await apply(); assert.match(document.querySelector('.customers-empty').textContent, /No matching customers/); await click('.customers-empty button'); assert.match(document.querySelector('.customers-count').textContent, /23 matching of 23/);
    });
    await t.test('Admin pagination and server search preserve complete backend counts without sending invented status or city parameters', async () => {
      const records = Array.from({ length: 21 }, (_, i) => ({ ...managedCustomer, id: 'contact-' + i, fullName: 'Contact ' + i }));
      await mount('Admin', { users: records, orders: records.map((user, i) => ({ ...savedOrder, id: i + 1, userId: user.id })) }); assert.match(document.querySelector('.customers-count').textContent, /21 matching customers with orders/); assert.equal(document.querySelectorAll('.customers-table tbody tr').length, 20);
      await click('.customers-pagination button:last-child'); assert.equal(document.querySelectorAll('.customers-table tbody tr').length, 1); assert.equal(new URL(calls.at(-1).url).searchParams.get('Page'), '2');
      await input('[name="search"]', 'Contact 20'); await apply(); assert.match(document.querySelector('.customers-count').textContent, /1 matching customers with orders · Page 1/); assert.equal(new URL(calls.at(-1).url).searchParams.get('Search'), 'Contact 20'); assert.deepEqual([...new URL(calls.at(-1).url).searchParams.keys()], ['Page','Search']);
      errors = { '/api/Admin/Users/Customers': { status: 503 } }; await click('.customers-page-heading button'); assert.equal(document.querySelector('[name="search"]').value, 'Contact 20'); errors = {}; await click('.customers-error button'); assert.match(document.querySelector('.customers-count').textContent, /1 matching/);
    });
    await t.test('details expose only DTO-supported personal/address/status fields and never sensitive Identity properties', async () => {
      await mount(); await open(); const details = document.querySelector('.customers-details');
      for (const value of ['Alice Customer','+970599123456','alice@example.test','Nablus','Customer street','1 Oct 2026','Customer','Active']) assert(details.textContent.includes(value), value);
      for (const secret of ['DO-NOT-EXPOSE','passwordHash','codeResetPasswordHash','securityStamp']) assert(!document.querySelector('.modal-content').innerHTML.includes(secret));
      await close(); await open(secondCustomer.fullName); assert.match(document.querySelector('.customers-details').textContent, /Not provided/); assert.match(document.querySelector('.customers-history-count').textContent, /0 orders/); assert.match(document.querySelector('.customer-order-history').textContent, /has no orders/);
      await mount('Admin'); await open(); assert.equal(document.querySelector('.customers-details .customers-status'), null); assert.equal(button('Disable customer'), undefined); assert.equal(button('Enable customer'), undefined); assert.match(document.querySelector('.customers-details').textContent, /does not return address, registration date/); assert(calls.every(c => c.method === 'get')); assert(!calls.some(c => c.url.includes('/Users/GetById/')));
    });
    await t.test('customer details failure never fabricates a profile; history loading/error is independent of successful details', async () => {
      await mount('SuperAdmin', { errors: { '/api/Admin/Users/GetById/customer-1': { status: 404, message: 'User not found' } } }); await open(); assert.equal(document.querySelector('.customers-details'), null); assert.match(document.querySelector('.modal-content [role="alert"]').textContent, /User not found/); assert(!calls.some(c => c.url.includes('/AdminOrders/'))); errors = {}; await click('.modal-content .customers-error button'); assert(document.querySelector('.customers-details'));
      await mount('SuperAdmin', { holdPaths: ['/api/Admin/AdminOrders/GetAll'] }); await open(); assert(document.querySelector('[aria-label="Loading customer order history"]')); assert.match(document.querySelector('.customers-details').textContent, /Alice Customer/); assert.equal(document.querySelector('.customers-history-count'), null);
      holdPaths.clear(); errors = { '/api/Admin/AdminOrders/GetAll': { status: 503, message: 'History unavailable' } }; await act(async () => { for (const held of pending) held.resolve(); }); await flush(); assert.match(document.querySelector('.customer-order-history [role="alert"]').textContent, /History unavailable/); assert.match(document.querySelector('.customers-details').textContent, /Customer street/); errors = {}; await click('.customer-order-history .customers-error button'); assert.match(document.querySelector('.customers-history-count').textContent, /1 orders/);
    });
    await t.test('history loads all server pages before showing an accurate customer-only count and supports read-only saved order details', async () => {
      const records = Array.from({ length: 21 }, (_, i) => ({ ...savedOrder, id: i + 1, userId: i === 20 ? managedCustomer.id : 'other-customer', customerName: i === 20 ? managedCustomer.fullName : 'OTHER-CUSTOMER-NAME' }));
      await mount('SuperAdmin', { orders: records }); await open(); assert.equal(calls.filter(c => c.url.includes('/AdminOrders/GetAll')).length, 2); assert.match(document.querySelector('.customers-history-count').textContent, /1 orders/); assert.equal(document.querySelectorAll('.customer-order-history .customers-table tbody tr').length, 1); assert(!document.querySelector('.customers-details').textContent.includes('OTHER-CUSTOMER-NAME'));
      await click('[aria-label="View saved order 21"]'); const saved = document.querySelector('.customer-saved-order'); assert(saved); for (const value of ['Saved controller','100','10%','90','180','Saved bundle','Version 3','Saved accessory','240','Cash on delivery']) assert(saved.textContent.includes(value), value);
      assert(![...saved.querySelectorAll('button')].some(node => /Approve|Cancel|Ship|Deliver|Paid/.test(node.textContent))); assert(calls.every(c => c.method === 'get')); await click(button('Close saved order')); assert.equal(document.querySelector('.customer-saved-order'), null);
    });
    await t.test('customer history paginates the complete matching collection and rejects mismatched saved-order ownership', async () => {
      const records = Array.from({ length: 21 }, (_, i) => ({ ...savedOrder, id: i + 1, userId: managedCustomer.id }));
      await mount('Admin', { orders: records }); await open(); assert.match(document.querySelector('.customers-history-count').textContent, /21 orders/); assert.equal(document.querySelectorAll('.customer-order-history .customers-table tbody tr').length, 20); await click('.customer-order-history .customers-pagination button:last-child'); assert.equal(document.querySelectorAll('.customer-order-history .customers-table tbody tr').length, 1);
      orders[20].userId = 'another-customer'; await click('[aria-label="View saved order 21"]'); assert.equal(document.querySelector('.customer-saved-order'), null); assert.match(document.querySelector('.customer-order-history [role="alert"]').textContent, /ownership/); assert.match(document.querySelector('.customers-details').textContent, /Alice Customer/);
    });
    await t.test('disable confirmation can be dismissed; duplicate submissions and close/reload during activation are blocked, orders stay intact', async () => {
      await mount(); await open(); await click(button('Disable customer')); assert.match(document.querySelector('.customers-confirmation').textContent, /prevents new logins/); await click('.customers-confirmation button:first-child'); assert.equal(mutations().length, 0); assert.equal(document.querySelector('.customers-confirmation'), null);
      await click(button('Disable customer')); holdMutations = true; await click('.customers-confirmation button:last-child'); await click('.customers-confirmation button:last-child'); assert.equal(mutations().length, 1); assert.equal(users[0].isActive, true); assert(document.querySelector('.customers-confirmation button:last-child').disabled); assert(button('Reload customer details').disabled); await close(); assert(document.querySelector('.customers-details'));
      await act(async () => { holdMutations = false; for (const held of pending) held.resolve(); }); await flush(); assert.equal(users[0].isActive, false); assert.deepEqual(orders, originalOrders); assert.equal(document.querySelector('.customers-confirmation'), null); assert.match(document.querySelector('.customers-feedback').textContent, /Account status updated successfully/); assert(button('Enable customer')); assert.equal(document.querySelector('.customers-table .customers-status').textContent, 'Disabled');
      await click(button('Enable customer')); await click('.customers-confirmation button:last-child'); assert.equal(users[0].isActive, true); assert.equal(mutations().length, 2); assert.deepEqual(orders, originalOrders); assert(button('Disable customer')); assert.equal(mutations().filter(c => c.url.includes('/AdminOrders/')).length, 0);
    });
    await t.test('activation failure preserves real status and permits a deliberate retry; uncertain writes lock until a successful reload', async () => {
      await mount(); await open(); await click(button('Disable customer')); mutationError = { status: 403, code: 'FORBIDDEN' }; await click('.customers-confirmation button:last-child'); assert.equal(users[0].isActive, true); assert.match(document.querySelector('.customers-confirmation [role="alert"]').textContent, /permission/); assert.equal(mutations().length, 1);
      mutationError = { network: true, commit: true }; await click('.customers-confirmation button:last-child'); assert.equal(users[0].isActive, false); assert.equal(mutations().length, 2); assert.equal(document.querySelector('.customers-confirmation'), null); assert(button('Disable customer').disabled); assert.match(document.querySelector('.customers-details [role="alert"]').textContent, /may have changed/);
      errors = { '/api/Admin/Users/GetById/customer-1': { status: 503 } }; await click(button('Reload customer details')); assert.equal(document.querySelector('.customers-details'), null); assert.equal(mutations().length, 2); errors = {}; mutationError = null; await click('.modal-content .customers-error button'); assert(button('Enable customer')); assert(!button('Enable customer').disabled); assert.deepEqual(orders, originalOrders);
    });
    await t.test('fresh role/status checks prevent stale customer controls from modifying administrative or changed accounts', async () => {
      for (const replacement of [{ roles: ['Customer','Admin'] }, { roles: ['SuperAdmin'] }, { isActive: false }]) {
        await mount(); await open(); await click(button('Disable customer')); Object.assign(users[0], replacement); await click('.customers-confirmation button:last-child'); assert.equal(mutations().length, 0); assert.equal(document.querySelector('.customers-confirmation'), null); assert(button('Disable customer').disabled);
        await click(button('Reload customer details'));
        if (replacement.roles) { assert.equal(document.querySelector('.customers-details'), null); assert.match(document.querySelector('.modal-content [role="alert"]').textContent, /not eligible/); }
        else assert(button('Enable customer'));
      }
      assert.deepEqual(orders, originalOrders);
    });
    assert.deepEqual(warnings, []);
  } finally {
    console.error = originalError; if (root) await act(async () => root.unmount()); await vite.close(); dom.window.close();
    for (const [name, descriptor] of originals) if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name];
  }
});
