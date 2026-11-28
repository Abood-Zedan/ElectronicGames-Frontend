import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { fixtureServices } from './fixtures/publicApi.js';
import { createApiClient } from '../src/api/apiClient.js';
import { SESSION_KEY } from '../src/utils/auth.js';

const require = createRequire(import.meta.url);
const css = require('postcss').parse(readFileSync(new URL('../src/styles/customer-orders.css', import.meta.url), 'utf8'));
for (const width of [320, 375, 390, 428, 768, 1024, 1440]) test(`customer order layout remains contained and readable at ${width}px`, () => {
  function style(selector, property) {
    let value;
    css.walkRules(rule => {
      if (!rule.selectors.includes(selector)) return;
      if (rule.parent.type === 'atrule' && width > Number(/max-width:\s*(\d+)px/.exec(rule.parent.params)?.[1])) return;
      rule.walkDecls(property, declaration => { value = declaration.value; });
    });
    return value;
  }
  assert.equal(style('.customer-orders-card', 'min-width'), '0');
  assert.equal(style('.customer-orders-card', 'overflow-wrap'), 'anywhere');
  assert.equal(style('.customer-orders-summary', 'grid-template-columns'), width <= 600 ? 'repeat(2, minmax(0, 1fr))' : 'repeat(auto-fit, minmax(140px, 1fr))');
  assert.equal(style('.customer-orders-image', 'object-fit'), 'contain');
  assert.equal(style('.customer-orders a:focus-visible', 'outline'), '3px solid #ee4c67');
});

test('customer order history, details, menu and authorization interactions', async t => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://orders.fixture.test', pretendToBeVisual: true });
  const { window } = dom;
  const originals = new Map();
  const install = (name, value) => { originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name)); Object.defineProperty(globalThis, name, { value, configurable: true, writable: true }); };
  for (const name of ['window', 'document', 'HTMLElement', 'HTMLButtonElement', 'HTMLInputElement', 'Element', 'Node', 'NodeFilter', 'MutationObserver', 'CustomEvent', 'Event', 'MouseEvent', 'KeyboardEvent', 'FocusEvent', 'FormData', 'localStorage']) install(name, name === 'window' ? window : window[name]);
  install('getComputedStyle', window.getComputedStyle.bind(window));
  install('requestAnimationFrame', window.requestAnimationFrame.bind(window));
  install('cancelAnimationFrame', window.cancelAnimationFrame.bind(window));
  install('IS_REACT_ACT_ENVIRONMENT', true);
  window.scrollTo = () => {};
  window.matchMedia = media => ({ matches: media.includes('prefers-reduced-motion'), media, addEventListener() {}, removeEventListener() {} });
  install('ResizeObserver', window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} });
  install('IntersectionObserver', window.IntersectionObserver = class { observe() {} disconnect() {} });
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' });
  const { default: React, act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { default: App } = await vite.ssrLoadModule('/src/App.jsx');
  const summary = id => ({ orderId: id, orderDate: '2026-11-24T10:00:00Z', orderStatus: 'Approved', paymentMethod: 'Cash', paymentStatus: 'Pending', totalAmount: 290, city: 'Nablus', street: 'Saved street' });
  const detail = id => ({ ...summary(id), orderItems: [{ productId: 5, productName: 'Historical console', originalPrice: 100, discount: 10, quantity: 2, unitPrice: 90, lineTotal: 180 }], bundleItems: [{ bundleId: 8, version: 3, name: 'Historical bundle', description: 'Saved description', quantity: 1, unitPrice: 110, lineTotal: 110, image: 'https://egmedia.blob.core.windows.net/storefront-media/bundles/saved.png', components: [{ productId: 9, productName: 'Historical component', quantityPerBundle: 2, image: 'https://egmedia.blob.core.windows.net/storefront-media/products/saved.png' }] }] });
  let root, calls, respond;
  const flush = () => act(async () => { await new Promise(done => setTimeout(done, 30)); });
  async function mount({ path = '/account/orders', role = 'Customer', reply } = {}) {
    if (root) await act(async () => root.unmount());
    localStorage.clear(); window.sessionStorage.clear(); calls = []; respond = reply;
    if (role) window.sessionStorage.setItem(SESSION_KEY, 'fixture.' + Buffer.from(JSON.stringify({ sub: 'order-customer', name: 'Customer', role, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.fixture');
    window.history.replaceState({}, '', path);
    const client = createApiClient({ baseUrl: 'https://orders.fixture.test', adapter: async config => {
      calls.push(config); const path = new URL(config.url).pathname;
      assert.equal(config.method, 'get', 'Browsing orders must never mutate shopping or order data');
      let result = await respond?.(path);
      if (!result) {
        if (path.endsWith('/Cart/Get')) result = { data: { items: [], bundles: [], cartTotal: 0 } };
        else if (path.endsWith('/Wishlist/Get')) result = { status: 503, message: 'Wishlist unavailable' };
        else if (path === '/api/Customer/Orders') result = { data: [summary(1), summary(2)] };
        else if (/\/api\/Customer\/Orders\/\d+$/.test(path)) result = { data: detail(Number(path.split('/').at(-1))) };
        else throw new Error('Unexpected request: ' + path);
      }
      return { config, status: result.status || 200, headers: { 'content-type': 'application/json' }, data: JSON.stringify({ success: !result.status || result.status < 400, ...result }) };
    } });
    root = createRoot(document.getElementById('root'));
    await act(async () => root.render(React.createElement(React.StrictMode, null, React.createElement(App, { services: fixtureServices().services, client }))));
    await flush();
  }
  async function click(selector) { const element = document.querySelector(selector); assert(element, selector); await act(async () => element.click()); await flush(); }
  try {
    await t.test('guests and administrative roles cannot access either customer route or menu link', async () => {
      for (const path of ['/account/orders', '/account/orders/1']) {
        for (const role of [null, 'Admin', 'SuperAdmin', ['Customer', 'Admin']]) {
          await mount({ path, role });
          assert.equal(document.querySelector('[href="/account/orders"]'), null);
          if (!role) assert.equal(window.location.pathname, '/login');
          else assert.match(document.querySelector('main').textContent, /do not have access/);
          assert.equal(calls.filter(call => call.url.includes('/Customer/Orders')).length, 0);
        }
      }
    });
    await t.test('sorted history, counts, statuses and customer menu render independently of wishlist errors', async () => {
      await mount();
      assert.deepEqual([...document.querySelectorAll('.customer-orders-card h2')].map(item => item.textContent), ['Order #2', 'Order #1']);
      assert.match(document.querySelector('.customer-orders-card').textContent, /Cash on delivery/);
      assert.equal(document.querySelector('.customer-orders-card .customer-orders-summary > div:nth-child(4) dd').textContent, '3');
      assert(document.querySelector('.orders-status--blue'));
      assert.deepEqual([...document.querySelectorAll('.header-account-menu [role="menuitem"]')].map(item => item.textContent), ['My Account', 'My Orders', 'Logout']);
      await click('.header-account-trigger'); await click('.header-account-menu [href="/account/orders"]');
      assert.equal(document.querySelector('.header-account-trigger').getAttribute('aria-expanded'), 'false');
      assert(window.sessionStorage.getItem(SESSION_KEY));
    });
    await t.test('details use historical products and bundle snapshots without catalog-price requests', async () => {
      await mount({ path: '/account/orders/1' });
      const main = document.querySelector('main');
      for (const label of ['Order #1', 'Historical console', 'Historical bundle', 'Historical component', 'Saved description', 'Saved version: 3', '2 per bundle', 'Saved street', 'Original price', '10%', 'Final order total']) assert(main.textContent.includes(label), label);
      assert.equal(document.querySelectorAll('.customer-orders-image').length, 2);
      assert.equal(document.querySelectorAll('.customer-orders-card')[1].querySelector('img'), null, 'Regular product DTO does not expose image URLs');
      assert(calls.filter(call => call.url.includes('/Orders')).every(call => call.url.endsWith('/api/Customer/Orders/1')));
      await click('.customer-orders-back'); assert.equal(window.location.pathname, '/account/orders');
    });
    await t.test('empty history has a shopping action and no detail reads', async () => {
      await mount({ reply: path => path === '/api/Customer/Orders' ? { data: [] } : null });
      assert.match(document.querySelector('main').textContent, /No orders yet/);
      assert.equal(document.querySelector('.customer-orders-state a').getAttribute('href'), '/shop');
      assert.equal(calls.filter(call => /\/Orders\/\d/.test(call.url)).length, 0);
    });
    await t.test('list loading skeleton and retry after API failure', async () => {
      let finish;
      const pending = new Promise(resolve => { finish = resolve; });
      await mount({ reply: path => path === '/api/Customer/Orders' ? pending : null });
      assert.equal(document.querySelectorAll('.customer-orders-skeleton').length, 3);
      await act(async () => finish({ status: 503 })); await flush();
      assert.match(document.querySelector('.customer-orders-state').textContent, /could not load/);
      respond = () => null;
      await click('.customer-orders-state button'); assert.equal(document.querySelectorAll('.customer-orders-list article').length, 2);
    });
    await t.test('count failures do not hide orders and retry independently', async () => {
      await mount({ reply: path => path.endsWith('/Orders/1') ? { status: 503 } : null });
      assert.equal(document.querySelectorAll('.customer-orders-list article').length, 2);
      assert.match(document.querySelector('[aria-label="Order 1"]').textContent, /Unavailable/);
      const listReads = calls.filter(call => call.url.endsWith('/Orders')).length;
      respond = () => null;
      await click('[aria-label="Retry item count for order 1"]');
      assert.equal(document.querySelector('[aria-label="Order 1"] .customer-orders-summary > div:nth-child(4) dd').textContent, '3');
      assert.equal(calls.filter(call => call.url.endsWith('/Orders')).length, listReads);
    });
    await t.test('missing or foreign order produces safe 404 message', async () => {
      await mount({ path: '/account/orders/999', reply: path => path.endsWith('/Orders/999') ? { status: 404, errorCode: 'ORDER_NOT_FOUND' } : null });
      assert.match(document.querySelector('main').textContent, /Order not found/);
      assert.equal(document.querySelector('.customer-orders-total'), null);
    });
    await t.test('legacy empty details and missing optional prices remain readable', async () => {
      const dto = detail(1); dto.orderItems[0].originalPrice = null; dto.orderItems[0].discount = null; dto.bundleItems = []; dto.city = null;
      await mount({ path: '/account/orders/1', reply: path => path.endsWith('/Orders/1') ? { data: dto } : null });
      assert.match(document.querySelector('main').textContent, /Not recorded/);
      assert.match(document.querySelector('main').textContent, /No bundle lines recorded/);
    });
    await t.test('client pagination limits count requests to visible orders', async () => {
      await mount({ reply: path => path === '/api/Customer/Orders' ? { data: Array.from({ length: 11 }, (_, index) => summary(index + 1)) } : null });
      assert.equal(document.querySelectorAll('.customer-orders-list article').length, 10);
      assert.equal(calls.some(call => call.url.endsWith('/Orders/1')), false);
      await click('.customer-orders-pagination button:last-child');
      assert.equal(document.querySelectorAll('.customer-orders-list article').length, 1);
      assert.match(document.querySelector('.customer-orders-card h2').textContent, /Order #1/);
    });
  } finally {
    if (root) await act(async () => root.unmount());
    await vite.close(); window.close();
    for (const [name, descriptor] of originals) { if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name]; }
  }
});
