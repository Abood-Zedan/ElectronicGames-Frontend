import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { setTimeout as delay } from 'node:timers/promises';
import { fixtureServices } from './fixtures/publicApi.js';
import { createApiClient } from '../src/api/apiClient.js';
import { createAuthService } from '../src/services/authService.js';
import { SESSION_KEY } from '../src/utils/auth.js';
import { GUEST_KEY } from '../src/utils/guestMerge.js';
import { emptyOverviewResponses } from './fixtures/dashboardOverview.js';

test('Dashboard foundation: role guards, navigation, session lifecycle, mobile drawer and storefront isolation', async t => {
  const dom = new JSDOM('<html><body><div id="root"></div></body></html>', { url: 'http://localhost/', pretendToBeVisual: true });
  const { window } = dom;
  const originals = new Map();
  const globals = { window, document: window.document, getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: window.requestAnimationFrame.bind(window), cancelAnimationFrame: window.cancelAnimationFrame.bind(window), IS_REACT_ACT_ENVIRONMENT: true };
  for (const name of ['HTMLElement', 'HTMLInputElement', 'HTMLButtonElement', 'Element', 'Node', 'NodeFilter', 'MutationObserver', 'CustomEvent', 'Event', 'MouseEvent', 'KeyboardEvent', 'FocusEvent', 'FormData', 'localStorage']) globals[name] = window[name];
  for (const [name, value] of Object.entries(globals)) {
    originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  const mediaListeners = new Set();
  window.matchMedia = query => ({ matches: query.includes('max-width') && window.innerWidth <= 900, media: query,
    addEventListener: (_event, listener) => mediaListeners.add(listener), removeEventListener: (_event, listener) => mediaListeners.delete(listener) });
  window.scrollTo = () => {};
  for (const name of ['ResizeObserver', 'IntersectionObserver']) {
    originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    globalThis[name] = window[name] = class { observe() {} unobserve() {} disconnect() {} };
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' });
  const { default: React, act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { default: App } = await vite.ssrLoadModule('/src/App.jsx');
  const token = (roles, extra = {}) => 'test.' + Buffer.from(JSON.stringify({ sub: 'dashboard-user', name: 'Actual JWT Name', role: roles, exp: Math.floor(Date.now() / 1000) + 1800, ...extra })).toString('base64url') + '.test';
  let root, publicCalls = 0, httpCalls = [], loginRoles = 'Admin', routeKey = 0;
  const errors = [], originalError = console.error;
  console.error = (...args) => { errors.push(args.join(' ')); originalError(...args); };
  const services = Object.fromEntries(Object.entries(fixtureServices().services).map(([domain, methods]) => [domain,
    Object.fromEntries(Object.entries(methods).map(([name, run]) => [name, (...args) => { publicCalls++; return run(...args); }]))]));
  const navigationResponses = { ...emptyOverviewResponses, '/api/Admin/Banners': [], '/api/Admin/TrendingOffers/GetAll': [] };
  const isOverviewRead = config => config.method === 'get' && config.apiAuth === true && Object.hasOwn(navigationResponses, new URL(config.url).pathname);
  const client = createApiClient({ baseUrl: 'https://dashboard.fixture.test', adapter: async config => {
    httpCalls.push(config);
    if (isOverviewRead(config)) {
      const url = new URL(config.url), fixture = navigationResponses[url.pathname];
      const data = url.pathname === '/api/Admin/Bundles/GetAll' ? { ...fixture, pageSize: Number(url.searchParams.get('PageSize')) } : fixture;
      return { config, status: 200, headers: { 'Content-Type': 'application/json' }, data: JSON.stringify({ success: true, data }) };
    }
    assert(config.url.endsWith('/Login'), 'Dashboard must not dispatch any management or shopping request');
    return { config, status: 200, headers: { 'Content-Type': 'application/json' }, data: JSON.stringify({ success: true, data: { token: token(loginRoles) } }) };
  } });
  const flush = async (ms = 40) => act(async () => { await delay(ms); });
  async function mount(path, jwt, preserve = false) {
    if (root) await act(async () => root.unmount());
    if (!preserve) { window.sessionStorage.clear(); window.localStorage.clear(); }
    if (jwt) window.sessionStorage.setItem(SESSION_KEY, jwt);
    window.history.replaceState({}, '', path);
    publicCalls = 0; httpCalls = [];
    root = createRoot(document.getElementById('root'));
    await act(async () => root.render(React.createElement(React.StrictMode, null, React.createElement(App, { services, client, authService: createAuthService(client),
      shoppingService: { getCart: async () => ({ items: [], bundles: [] }), getWishlist: async () => ({ items: [], bundles: [] }) } }))));
    await flush();
  }
  async function click(node) {
    if (typeof node === 'string') node = document.querySelector(node);
    assert(node, 'Click target exists');
    await act(async () => { node.focus(); node.click(); }); await flush();
  }
  async function input(name, value) {
    const node = document.querySelector(`[name="${name}"]`);
    await act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(node, value);
      node.dispatchEvent(new window.Event('input', { bubbles: true }));
    });
  }
  async function navigate(path) {
    await act(async () => {
      window.history.pushState({ idx: ++routeKey, key: 'dashboard-test-' + routeKey }, '', path);
      window.dispatchEvent(new window.PopStateEvent('popstate'));
    }); await flush();
  }
  const sidebar = () => document.querySelector('.dashboard-sidebar');
  function isolated() {
    assert.equal(document.querySelector('.site-header'), null);
    assert.equal(document.querySelector('footer'), null);
    assert.equal(publicCalls, 0, 'Dashboard must not mount PublicCatalogProvider');
    assert.equal(httpCalls.filter(config => !isOverviewRead(config)).length, 0, 'Dashboard may only read verified overview endpoints; no shopping, management mutations or unrelated requests');
  }
  try {
    await t.test('anonymous and expired sessions redirect to existing Login, preserving deep-link destination', async () => {
      for (const path of ['/admin', '/superadmin', '/admin/bundles', '/superadmin/admin-management', '/admin/banners', '/superadmin/banners', '/admin/trending-offers', '/superadmin/trending-offers']) {
        await mount(path);
        assert.equal(window.location.pathname, '/login');
        assert.equal(window.history.state.usr.from, path);
        assert(document.querySelector('.auth-card'));
        assert.equal(document.querySelector('.dashboard-shell'), null);
      }
      await mount('/admin', token('Admin', { exp: 1 }));
      assert.equal(window.location.pathname, '/login');
      assert.equal(window.sessionStorage.getItem(SESSION_KEY), null);
    });
    await t.test('Customers and the other administrative role cannot enter protected roots or child routes', async () => {
      for (const [role, base] of [['Customer', '/admin'], ['Customer', '/superadmin'], ['Admin', '/superadmin'], ['SuperAdmin', '/admin']]) {
        for (const path of [base, base + '/products', base + '/admin-management', base + '/banners', base + '/trending-offers']) {
          await mount(path, token(role));
          assert.match(document.querySelector('[role="alert"]').textContent, /do not have access/);
          assert.equal(document.querySelector('.dashboard-shell'), null);
          isolated();
        }
      }
      await mount('/admin');
      localStorage.setItem('role', 'Admin');
      await navigate('/admin');
      assert.equal(window.location.pathname, '/login');
    });
    await t.test('both roles use one isolated layout with real identity, correct menus, active links and honest sections', async () => {
      const shared = ['Overview', 'Products', 'Categories', 'Brands', 'Orders', 'Customers', 'Hero Banners', 'Trending Offers', 'Bundles'];
      for (const [role, base] of [['Admin', '/admin'], ['SuperAdmin', '/superadmin']]) {
        await mount(base, token(role));
        assert.equal(document.querySelector('.dashboard-shell').dataset.dashboardRole, role);
        assert.equal(document.querySelector('.dashboard-account-copy > span').textContent, 'Actual JWT Name');
        assert.equal(document.querySelector('.dashboard-account-copy small').textContent, role);
        assert.match(document.querySelector('main h1').textContent, /Actual JWT Name/);
        assert(!document.querySelector('.dashboard-shell').textContent.includes(window.sessionStorage.getItem(SESSION_KEY)));
        const expected = role === 'SuperAdmin' ? [...shared, 'Admin Management'] : shared;
        assert.deepEqual([...sidebar().querySelectorAll('.dashboard-nav-item span')].map(node => node.textContent), expected);
        assert.equal(sidebar().querySelector('[aria-current="page"]').textContent, 'Overview');
        for (const link of [...sidebar().querySelectorAll('.dashboard-nav-item')].slice(1)) {
          const label = link.textContent;
          await click(link);
          assert.equal(document.querySelector('.dashboard-page-title').textContent, label);
          assert.equal(document.querySelector('main h1').textContent, ['Products','Categories','Brands','Orders','Customers','Bundles','Hero Banners','Trending Offers'].includes(label) ? `${label} Management` : label);
          if (label === 'Products') assert(document.querySelector('.products-management'), 'Products navigation opens the implemented management page');
          else if (label === 'Categories') assert(document.querySelector('.categories-management'), 'Categories navigation opens the implemented management page');
          else if (label === 'Brands') assert(document.querySelector('.brands-management'), 'Brands navigation opens the implemented management page');
          else if (label === 'Orders') assert(document.querySelector('.orders-management'), 'Orders navigation opens the implemented management page');
          else if (label === 'Customers') assert(document.querySelector('.customers-management'), 'Customers navigation opens the implemented management page');
          else if (label === 'Bundles') assert(document.querySelector('.bundle-management'), 'Bundles navigation opens the implemented management page');
          else if (label === 'Hero Banners') { assert(document.querySelector('.banner-management'), 'Hero Banners navigation opens the implemented management page'); assert.equal(window.location.pathname, base + '/banners'); }
          else if (label === 'Trending Offers') { assert(document.querySelector('.trending-management'), 'Trending Offers navigation opens the implemented management page'); assert.equal(window.location.pathname, base + '/trending-offers'); }
          else assert.match(document.querySelector('.dashboard-section-state p').textContent, /not implemented yet/);
          assert.equal(sidebar().querySelectorAll('[aria-current="page"]').length, 1);
          assert.equal(sidebar().querySelector('[aria-current="page"]').textContent, label);
          assert.equal(document.querySelector('.dashboard-section-state button'), null);
          isolated();
        }
        await mount(window.location.pathname, undefined, true);
        assert.equal(document.querySelector('.dashboard-account-copy small').textContent, role);
        isolated();
      }
      await mount('/admin/admin-management', token('Admin'));
      assert.match(document.querySelector('main h1').textContent, /not found/);
      assert.equal([...sidebar().querySelectorAll('a')].find(node => node.textContent === 'Admin Management'), undefined);
      await click('.dashboard-return');
      assert.equal(window.location.pathname, '/admin');
    });
    await t.test('mobile drawer opens, closes by navigation, Escape, overlay and desktop resize, and restores focus', async () => {
      window.innerWidth = 390;
      await mount('/admin', token('Admin'));
      const toggle = document.querySelector('.dashboard-mobile-toggle');
      console.log('Drawer diagnostic: opening');
      await click(toggle);
      console.log('Drawer diagnostic: opened');
      let dialog = document.querySelector('[role="dialog"]');
      assert(dialog);
      assert.equal(toggle.getAttribute('aria-expanded'), 'true');
      assert(dialog.contains(document.activeElement));
      await act(async () => dialog.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
      await flush();
      console.log('Drawer diagnostic: Escape dispatched');
      assert.equal(document.querySelector('[role="dialog"]'), null);
      assert(document.activeElement === toggle, `Drawer must return focus to its trigger; active element: ${document.activeElement.tagName}`);
      await click(toggle);
      console.log('Drawer diagnostic: navigating');
      await click('[role="dialog"] a[href="/admin/bundles"]');
      console.log('Drawer diagnostic: navigated');
      assert.equal(window.location.pathname, '/admin/bundles');
      assert.equal(document.querySelector('[role="dialog"]'), null);
      await click(toggle);
      await click('[aria-label="Close dashboard navigation"]');
      console.log('Drawer diagnostic: close button');
      assert.equal(document.querySelector('[role="dialog"]'), null);
      await click(toggle);
      await act(async () => {
        const overlay = document.querySelector('.dashboard-sidebar-overlay');
        overlay.dispatchEvent(new window.MouseEvent('pointerdown', { bubbles: true, button: 0 }));
        overlay.dispatchEvent(new window.MouseEvent('pointerup', { bubbles: true, button: 0 }));
        overlay.click();
      });
      await flush();
      console.log('Drawer diagnostic: overlay dispatched');
      assert.equal(document.querySelector('[role="dialog"]'), null);
      await click(toggle);
      await act(async () => { window.innerWidth = 1024; for (const listener of mediaListeners) listener({ matches: false }); });
      await flush();
      assert.equal(document.querySelector('[role="dialog"]'), null);
      isolated();
    });
    await t.test('existing Login can complete a protected deep link without changing authentication behavior', async () => {
      loginRoles = 'SuperAdmin';
      await mount('/superadmin/bundles');
      await input('identifier', 'admin@example.test'); await input('password', 'Pass12');
      await act(async () => document.querySelector('.auth-card form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })));
      await flush();
      assert.equal(window.location.pathname, '/superadmin/bundles');
      assert.equal(document.querySelector('.dashboard-account-copy small').textContent, 'SuperAdmin');
      const loginCalls = httpCalls.filter(config => !isOverviewRead(config));
      assert.equal(loginCalls.length, 1);
      assert(loginCalls[0].url.endsWith('/Login'));
      assert.deepEqual(httpCalls.filter(isOverviewRead).map(config => [config.method, new URL(config.url).pathname, new URL(config.url).searchParams.get('PageSize')]), [['get', '/api/Admin/Bundles/GetAll', '20']]);
    });
    await t.test('successful login routes each actual JWT role to its landing page and rejects unauthorized return destinations', async () => {
      for (const [role, landing] of [['Customer', '/'], ['Admin', '/admin'], ['SuperAdmin', '/superadmin']]) {
        loginRoles = role;
        for (const path of ['/login', '/login?returnTo=' + encodeURIComponent(role === 'SuperAdmin' ? '/admin/products' : '/superadmin/products')]) {
          await mount(path);
          await input('identifier', 'player@example.test');
          await input('password', 'Pass12');
          await act(async () => document.querySelector('.auth-card form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })));
          await flush();
          assert.equal(window.location.pathname, landing);
          assert(window.sessionStorage.getItem(SESSION_KEY));
          assert.equal(httpCalls.filter(config => config.url.endsWith('/Login')).length, 1);
          if (role === 'Customer') {
            assert(document.querySelector('.site-header'));
            assert.equal(document.querySelector('.dashboard-shell'), null);
            assert.equal([...document.querySelectorAll('.header-account-menu a')].some(link => link.textContent === 'لوحة التحكم'), false);
          } else assert.equal(document.querySelector('.dashboard-shell').dataset.dashboardRole, role);
        }
      }
    });
    await t.test('Header dashboard navigation follows roles on desktop and mobile and round trips without logout', async () => {
      for (const width of [390, 1440]) {
        window.innerWidth = width;
        for (const [role, base] of [['Admin', '/admin'], ['SuperAdmin', '/superadmin']]) {
          const jwt = token(role);
          await mount('/', jwt);
          await click('.header-account-trigger');
          const link = [...document.querySelectorAll('.header-account-menu a')].find(node => node.textContent === 'لوحة التحكم');
          assert(link);
          assert.equal(link.getAttribute('href'), base);
          await click(link);
          assert.equal(window.location.pathname, base);
          if (width === 390) await click('.dashboard-mobile-toggle');
          const back = document.querySelector(width === 390 ? '.dashboard-mobile-sidebar .dashboard-store-link' : '.dashboard-sidebar .dashboard-store-link');
          assert.equal(back.textContent, 'العودة إلى المتجر');
          await click(back);
          assert.equal(window.location.pathname, '/');
          assert.equal(window.sessionStorage.getItem(SESSION_KEY), jwt);
          assert.equal(document.querySelector('.header-account-name').textContent, 'Actual JWT Name');
        }
        for (const jwt of [undefined, token('Customer')]) {
          await mount('/', jwt);
          if (jwt) await click('.header-account-trigger');
          assert.equal([...document.querySelectorAll('.site-header a')].some(link => link.textContent === 'لوحة التحكم'), false);
        }
      }
    });
    await t.test('fallback identity, logout and expired sessions use AuthProvider and preserve guest snapshots', async () => {
      await mount('/admin', token('Admin', { name: '' }));
      assert.equal(document.querySelector('.dashboard-account-copy > span').textContent, 'Signed in');
      assert.equal(document.querySelector('main h1').textContent, 'Welcome to your dashboard.');
      const guest = { cart: { 1: 2 }, wishlist: [1] };
      localStorage.setItem(GUEST_KEY, JSON.stringify(guest));
      await click('.dashboard-logout');
      assert.equal(window.location.pathname, '/login');
      assert.equal(window.sessionStorage.getItem(SESSION_KEY), null);
      assert.equal(document.querySelector('.dashboard-shell'), null);
      assert.deepEqual(JSON.parse(localStorage.getItem(GUEST_KEY)), guest);
      assert(document.querySelector('.header-account-guest'));
      assert.equal(document.querySelector('[aria-label="Open cart, 2 items"] b').textContent, '2');
      assert.equal(document.querySelector('[aria-label="Open wishlist, 1 items"] b').textContent, '1');
      await mount('/admin', token('Admin', { exp: Math.floor(Date.now() / 1000) + 2 }));
      assert(document.querySelector('.dashboard-shell'));
      await flush(2100); await flush();
      assert.equal(window.location.pathname, '/login');
      assert.equal(document.querySelector('.dashboard-shell'), null);
      assert.equal(window.sessionStorage.getItem(SESSION_KEY), null);
      assert.match(document.querySelector('.auth-error').textContent, /expired/);
    });
    await t.test('returning to the storefront keeps HeaderAccount and public navigation intact', async () => {
      await mount('/superadmin', token('SuperAdmin'));
      await click('.dashboard-store-link');
      assert.equal(window.location.pathname, '/');
      assert.equal(document.querySelector('.dashboard-shell'), null);
      assert(document.querySelector('.site-header'));
      assert(document.querySelector('footer'));
      assert.equal(document.querySelector('.header-account-name').textContent, 'Actual JWT Name');
      assert(publicCalls > 0);
      assert.equal(httpCalls.filter(config => !isOverviewRead(config)).length, 0);
    });
    assert.deepEqual(errors, []);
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
