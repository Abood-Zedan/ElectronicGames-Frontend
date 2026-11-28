// DOM interaction tests use a local Axios test adapter, never Azure mutations.
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { setTimeout as delay } from 'node:timers/promises';
import { fixtureServices, productDtos, bundleDtos } from './fixtures/publicApi.js';
import { createApiClient } from '../src/api/apiClient.js';
import { createAuthService } from '../src/services/authService.js';
import { createCustomerShoppingService } from '../src/services/customerShoppingService.js';
import { SESSION_KEY } from '../src/utils/auth.js';
import { GUEST_KEY, MERGE_KEY } from '../src/utils/guestMerge.js';

const dom = new JSDOM('<html><body><div id="root"></div></body></html>', { url: 'http://localhost/login', pretendToBeVisual: true });
const { window } = dom;
for (const name of ['window','document','HTMLElement','HTMLButtonElement','HTMLInputElement','Element','Node','NodeFilter','MutationObserver','CustomEvent','Event','MouseEvent','KeyboardEvent','FocusEvent','FormData','localStorage']) Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
globalThis.getComputedStyle = window.getComputedStyle.bind(window);
globalThis.requestAnimationFrame = window.requestAnimationFrame.bind(window);
globalThis.cancelAnimationFrame = window.cancelAnimationFrame.bind(window);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = () => {};
// Model the browser's exclusive, cross-tab Web Lock around guest initialization.
Object.defineProperty(window.navigator, 'locks', { value: { request: async (_name, _options, run) => run() }, configurable: true });
window.matchMedia = query => ({ matches: query.includes('prefers-reduced-motion'), media: query, addEventListener() {}, removeEventListener() {} });
globalThis.ResizeObserver = window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
globalThis.IntersectionObserver = window.IntersectionObserver = class { observe() {} disconnect() {} };
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
const { default: React, act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { default: App } = await vite.ssrLoadModule('/src/App.jsx');
const jwt = (extra = {}) => 'test.' + Buffer.from(JSON.stringify({ sub: 'customer-1', name: 'Test Player', role: 'Customer', exp: Math.floor(Date.now() / 1000) + 1800, ...extra })).toString('base64url') + '.test';
let root, override, calls, remoteCart, remoteWish;
const failures = [];
const originalError = console.error;
console.error = (...args) => { failures.push(args.join(' ')); originalError(...args); };
function cartDto() {
  const items = Object.entries(remoteCart).filter(([key]) => !key.startsWith('bundle:')).map(([key, count]) => {
    const p = productDtos.find(product => product.id === Number(key));
    return { productId: p.id, productName: p.name, mainImage: p.mainImageUrl, count, originalPrice: p.price, discount: p.discount, price: Math.round(p.price * (1 - p.discount / 100) * 100) / 100 };
  });
  const bundles = Object.entries(remoteCart).filter(([key]) => key.startsWith('bundle:')).map(([key, count]) => ({ bundleId: Number(key.slice(7)), count, acknowledgedVersion: 7, requiresAcknowledgement: false, stockConflict: false, canCheckout: true, bundle: bundleDtos.find(bundle => bundle.id === Number(key.slice(7))) }));
  return { items, bundles, cartTotal: items.reduce((sum, item) => sum + item.count * item.price, 0) + bundles.reduce((sum, item) => sum + item.count * item.bundle.price, 0) };
}
function wishDto() {
  return { items: remoteWish.filter(id => typeof id === 'number').map(id => { const p = productDtos.find(product => product.id === id); return { productId: id, productName: p.name, mainImageUrl: p.mainImageUrl, originalPrice: p.price, discount: p.discount, unitPrice: Math.round(p.price * (1 - p.discount / 100) * 100) / 100, isAvailable: true, isInStock: true }; }),
    bundles: remoteWish.filter(id => typeof id === 'string').map(id => ({ bundleId: Number(id.slice(7)), bundle: bundleDtos.find(bundle => bundle.id === Number(id.slice(7))) })) };
}
const flush = async (ms = 40) => act(async () => { await delay(ms); });
async function mount(path, { token, guest, preserve = false, respond } = {}) {
  if (root) await act(async () => root.unmount());
  if (!preserve) { window.sessionStorage.clear(); localStorage.clear(); remoteCart = {}; remoteWish = []; }
  if (token) window.sessionStorage.setItem(SESSION_KEY, token);
  if (guest) localStorage.setItem(GUEST_KEY, JSON.stringify(guest));
  window.history.replaceState({}, '', path);
  calls = []; override = respond;
  const client = createApiClient({ baseUrl: 'https://auth.fixture.test', adapter: async config => {
    calls.push(config);
    let result = await override?.(config);
    const path = new URL(config.url).pathname;
    const body = config.data ? JSON.parse(config.data) : {};
    if (!result) {
      let data;
      if (path.endsWith('/Login')) data = { token: jwt() };
      else if (path.endsWith('/Register')) data = 'Registration successful';
      else if (path.endsWith('/Cart/Get')) data = cartDto();
      else if (path.endsWith('/Wishlist/Get')) data = wishDto();
      else if (path.endsWith('/Cart/Merge')) {
        const added = body.items.map(item => { remoteCart[item.productId] = (remoteCart[item.productId] || 0) + item.count; return { productId: item.productId, guestCount: item.count, previousCount: 0, count: remoteCart[item.productId] }; });
        const mergedBundles = body.bundles.map(item => { remoteCart['bundle:' + item.bundleId] = item.count; return { bundleId: item.bundleId, guestCount: item.count, count: item.count }; });
        data = { requestId: body.requestId, added, updated: [], skipped: [], mergedBundles, skippedBundles: [], cart: cartDto() };
      } else if (path.endsWith('/Wishlist/Merge')) {
        remoteWish = [...new Set([...remoteWish, ...body.productIds, ...body.bundleIds.map(id => 'bundle:' + id)])];
        data = { addedProductIds: body.productIds, alreadyPresentProductIds: [], skippedItems: [], addedBundleIds: body.bundleIds, alreadyPresentBundleIds: [], skippedBundles: [], wishlist: wishDto() };
      } else if (path.endsWith('/Cart/AddItem')) { remoteCart[body.productId] = (remoteCart[body.productId] || 0) + body.count; data = 'Item added'; }
      else if (path.endsWith('/Wishlist/AddItem')) { remoteWish = [...new Set([...remoteWish, body.productId])]; data = wishDto(); }
      else if (path.includes('/Wishlist/RemoveItem/')) { remoteWish = remoteWish.filter(id => id !== Number(path.split('/').at(-1))); data = wishDto(); }
      else if (path.endsWith('/forgot-password') || path.endsWith('/reset-password')) data = true;
      else throw new Error('Unexpected auth test route ' + path);
      result = { status: 200, body: { success: true, data } };
    }
    return { config, status: result.status, headers: { 'Content-Type': 'application/json' }, data: JSON.stringify(result.body) };
  } });
  root = createRoot(document.getElementById('root'));
  await act(async () => root.render(React.createElement(React.StrictMode, null, React.createElement(App, { services: fixtureServices().services, client, authService: createAuthService(client), shoppingService: createCustomerShoppingService(client) }))));
  await flush();
}
async function input(name, value) {
  const node = document.querySelector(`[name="${name}"]`);
  assert(node, 'Input exists: ' + name);
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(node, value);
    node.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
}
async function click(selector) {
  const node = typeof selector === 'string' ? document.querySelector(selector) : selector;
  assert(node, 'Click target exists: ' + selector);
  await act(async () => node.click()); await flush();
}
async function submit() { await act(async () => document.querySelector('.auth-card form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }))); await flush(); }
async function credentials() { await input('identifier', '0599123456'); await input('password', 'Pass12'); }
async function selectPrefix(prefix) {
  const select = document.querySelector('[name="phonePrefix"]');
  assert(select && !select.disabled);
  await act(async () => select.focus());
  assert.equal(document.activeElement, select, 'The native selector must remain keyboard focusable');
  await act(async () => {
    select.value = prefix;
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
}
function assertPrefixes() {
  const select = document.querySelector('[name="phonePrefix"]');
  assert.equal(select.value, '+970');
  assert.equal(select.getAttribute('aria-label'), 'Phone country code');
  assert.equal(select.tagName, 'SELECT');
  assert.equal(select.tabIndex, 0);
  assert.equal(select.parentElement.querySelector('input').name, window.location.pathname === '/register' ? 'phoneNumber' : 'identifier');
  assert.deepEqual([...select.options].map(option => [option.value, option.textContent]), [
    ['+970', '+970'], ['+972', '+972'],
  ]);
  assert.equal(select.selectedOptions[0].textContent, '+970');
}
function assertSignedIn(name = 'Test Player') {
  assert.equal(document.querySelector('.header-account-name')?.textContent, name);
  assert.match(document.querySelector('.header-account-status')?.textContent, /Signed in/);
  assert(document.querySelector('.header-account-trigger > svg'));
  assert.equal(document.querySelector('.header-account-guest'), null);
  assert(!document.querySelector('.site-header').textContent.includes(window.sessionStorage.getItem(SESSION_KEY)));
}
async function key(node, value) {
  await act(async () => node.dispatchEvent(new window.KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true })));
  await flush();
}
try {
  await mount('/shop');
  localStorage.setItem('customerName', 'Not an authenticated customer');
  assert.equal(document.querySelector('.header-account-guest span').textContent, 'Account');
  assert(document.querySelector('.header-account-guest svg'));
  assert.equal(document.querySelector('.header-account-trigger'), null);
  await click('.header-account-guest');
  assert.equal(window.location.pathname, '/login');
  console.log('PASS: guest Account icon and label navigate to Login; stored names do not authenticate');

  await mount('/register');
  assertPrefixes();
  await submit();
  assert.equal(calls.length, 0);
  assert(document.querySelector('[name="fullName"]').getAttribute('aria-invalid') === 'true');
  await input('fullName', 'Player'); await input('phoneNumber', '0599123456'); await input('password', 'Pass12'); await input('confirmPassword', 'Pass12');
  await click('[aria-label="Show password"]');
  assert.equal(document.querySelector('[name="password"]').type, 'text');
  await submit();
  assert.match(document.querySelector('.auth-success').textContent, /Registration successful/);
  assert.equal(window.sessionStorage.getItem(SESSION_KEY), null);
  assert.equal(JSON.parse(calls[0].data).email, null);
  assert.equal(JSON.parse(calls[0].data).phoneNumber, '+970599123456');
  assert.equal(calls.length, 1);
  assert(document.querySelector('.header-account-guest'));
  assert.equal(document.querySelector('.header-account-trigger'), null);
  console.log('PASS: registration validation, optional email, password visibility, exact payload and no automatic authentication');

  for (const register of [true, false]) {
    for (const prefix of ['+970', '+972']) {
      await mount(register ? '/register' : '/login');
      assertPrefixes();
      await selectPrefix(prefix);
      assert.equal(document.querySelector('[name="phonePrefix"]').selectedOptions[0].textContent, prefix);
      const phoneField = register ? 'phoneNumber' : 'identifier';
      const entered = prefix === '+970' ? '0599123456' : '+972 599 123 456';
      await input(phoneField, entered);
      await input('password', 'Pass12');
      if (register) { await input('fullName', 'Player'); await input('confirmPassword', 'Pass12'); }
      assert.equal(document.querySelector(`[name="${phoneField}"]`).value, entered, 'Editing values must not be rewritten');
      assert.match(document.querySelector(`#auth-${phoneField}-hint`).textContent, new RegExp(prefix.replace('+', '\\+') + '599123456'));
      await submit();
      const request = calls.find(config => config.url.endsWith(register ? '/Register' : '/Login'));
      assert(request);
      assert.equal(JSON.parse(request.data)[register ? 'phoneNumber' : 'emailOrPhoneNumber'], prefix + '599123456');
      console.log(`PASS: ${register ? 'Register' : 'Login'} defaults to +970 and submits ${prefix} without duplicating pasted prefixes`);
    }
    for (const invalid of ['', 'abc', '+972599123456']) {
      await mount(register ? '/register' : '/login');
      const field = register ? 'phoneNumber' : 'identifier';
      await input(field, invalid); await input('password', 'Pass12');
      if (register) { await input('fullName', 'Player'); await input('confirmPassword', 'Pass12'); }
      await submit();
      assert.equal(calls.length, 0);
      assert.equal(document.querySelector(`[name="${field}"]`).getAttribute('aria-invalid'), 'true');
    }
    console.log(`PASS: ${register ? 'Register' : 'Login'} rejects empty, malformed and prefix-mismatched numbers before sending`);
  }

  await mount('/login');
  await selectPrefix('+972'); await input('identifier', 'player@example.test'); await input('password', 'Pass12');
  assert(document.querySelector('[name="phonePrefix"]').disabled);
  await submit();
  assert.equal(JSON.parse(calls.find(config => config.url.endsWith('/Login')).data).emailOrPhoneNumber, 'player@example.test');
  console.log('PASS: email login ignores the country selector and sends the email unchanged');

  await mount('/login');
  await selectPrefix('+972'); await input('identifier', '0599 123-456'); await input('password', 'Pass12');
  await click('[name="legacyPhone"]');
  assert(document.querySelector('[name="phonePrefix"]').disabled);
  assert.equal(document.querySelector('[name="identifier"]').value, '0599 123-456');
  await submit();
  assert.equal(JSON.parse(calls.find(config => config.url.endsWith('/Login')).data).emailOrPhoneNumber, '0599 123-456');
  assert.equal(calls.filter(config => config.url.endsWith('/Login')).length, 1);
  console.log('PASS: explicit legacy login preserves the exact registered phone format without alternate login attempts');

  await mount('/register', { respond: () => ({ status: 400, body: { success: false, errorCode: 'DUPLICATE_PHONE', message: 'Phone already registered' } }) });
  await input('fullName', 'Player'); await input('phoneNumber', '0599123456'); await input('password', 'Pass12'); await input('confirmPassword', 'Pass12'); await submit();
  assert.match(document.querySelector('#auth-phoneNumber-error').textContent, /Phone already registered/);
  console.log('PASS: backend duplicate registration errors attach to the correct field');

  for (const [code, message] of [['INVALID_CREDENTIALS','Invalid credentials'],['ACCOUNT_DISABLED','Disabled'],['ACCOUNT_LOCKED','Try again in 4 minutes.'],['LOGIN_NOT_ALLOWED','Confirmation required']]) {
    await mount('/login', { respond: () => ({ status: 403, body: { success: false, errorCode: code, message } }) });
    await credentials(); await submit();
    assert(document.querySelector('.auth-error'));
    if (code === 'ACCOUNT_LOCKED') assert.match(document.querySelector('.auth-error').textContent, /4 minutes/);
    assert.equal(window.sessionStorage.getItem(SESSION_KEY), null);
  }
  console.log('PASS: invalid credentials, disabled, locked and confirmation-restricted login states');

  let release;
  await mount('/login', { respond: config => config.url.endsWith('/Login') ? new Promise(resolve => { release = resolve; }) : undefined });
  await credentials(); await submit(); await submit();
  assert.equal(calls.length, 1); assert(document.querySelector('fieldset').disabled);
  await act(async () => release({ status: 401, body: { success: false, message: 'Incorrect password' } })); await flush();
  assert.equal(document.querySelector('fieldset').disabled, false);
  console.log('PASS: duplicate submissions are locked and controls recover after failure');

  const registrationTimeout = 'The request outcome could not be confirmed. Please try signing in before submitting registration again.';
  const generalTimeout = 'The request outcome could not be confirmed. No request was retried. Please check your connection before trying again.';
  for (const scenario of ['registration', 'login', 'forgot-password', 'reset-password']) {
    const path = scenario === 'registration' ? '/register' : scenario === 'login' ? '/login' : '/forgot-password';
    await mount(path, { respond: () => { throw Object.assign(new Error('Simulated transport timeout'), { code: 'ETIMEDOUT' }); } });
    if (scenario === 'registration') {
      await input('fullName', 'Player'); await input('phoneNumber', '0599123456');
      await input('password', 'Pass12'); await input('confirmPassword', 'Pass12');
    } else if (scenario === 'login') await credentials();
    else {
      await input('email', 'player@example.test');
      if (scenario === 'reset-password') {
        await click([...document.querySelectorAll('button')].find(button => button.textContent === 'I already have a code'));
        await input('code', '123456'); await input('password', 'New123'); await input('confirmPassword', 'New123');
      }
    }
    await submit();
    assert.equal(document.querySelector('.auth-error').textContent, scenario === 'registration' ? registrationTimeout : generalTimeout);
    assert.equal(calls.length, 1, 'A timed-out request must not be replayed');
    assert.equal(document.querySelector('fieldset').disabled, false);
    assert.equal(window.sessionStorage.getItem(SESSION_KEY), null);
    console.log(`PASS: ${scenario} timeout shows the correct message without retrying`);
  }

  await mount('/account', { guest: { cart: { 1: 2, 'bundle:101': 1 }, wishlist: [1, 'bundle:101'], bundleVersions: { 'bundle:101': 7 } } });
  assert.equal(window.location.pathname, '/login');
  await credentials(); await submit(); await flush(100);
  assert.equal(window.location.pathname, '/account');
  assert.match(document.querySelector('main h1').textContent, /Test Player/);
  assert(window.sessionStorage.getItem(SESSION_KEY));
  assertSignedIn();
  assert.equal(localStorage.getItem(SESSION_KEY), null);
  assert.deepEqual(JSON.parse(localStorage.getItem(GUEST_KEY)).cart, {});
  assert.deepEqual(JSON.parse(localStorage.getItem(GUEST_KEY)).wishlist, []);
  assert.equal(calls.filter(config => config.url.endsWith('/Cart/Merge')).length, 1);
  assert.equal(calls.filter(config => config.url.endsWith('/Wishlist/Merge')).length, 1);
  assert.equal(document.querySelector('[aria-label="Open cart, 3 items"] b').textContent, '3');
  assert.equal(document.querySelector('[aria-label="Open wishlist, 2 items"] b').textContent, '2');
  assert(calls.filter(config => config.apiAuth).every(config => config.headers.get('Authorization').startsWith('Bearer ')));
  await mount('/account', { preserve: true });
  assertSignedIn();
  assert.equal(calls.filter(config => config.url.includes('/Merge')).length, 0);
  assert.equal(document.querySelector('[aria-label="Open cart, 3 items"] b').textContent, '3');
  console.log('PASS: intended destination, JWT persistence, product/bundle merges, live badges and reload without replay');

  await click(document.querySelector('.auth-account-actions a'));
  const addButton = document.querySelector('[data-product-id="2"] .purchase-button');
  assert(addButton && !addButton.disabled);
  await click(addButton);
  assert.equal(remoteCart[2], 1);
  assert.equal(document.querySelector('[aria-label="Open cart, 4 items"] b').textContent, '4');
  await click('[data-product-id="2"] .wishlist-button');
  assert(remoteWish.includes(2));
  assert.equal(document.querySelector('[aria-label="Open wishlist, 3 items"] b').textContent, '3');
  await click('[data-product-id="2"] .wishlist-button');
  assert(!remoteWish.includes(2));
  console.log('PASS: authenticated cart and wishlist changes use server state and update header counts');

  await click('.header-account-trigger');
  await click('.header-account-menu a');
  assert.equal(window.location.pathname, '/account');
  assert.equal(document.querySelector('.header-account-trigger').getAttribute('aria-expanded'), 'false');
  await click(document.querySelector('.auth-account-actions button'));
  assert.equal(window.sessionStorage.getItem(SESSION_KEY), null);
  assert.equal(window.location.pathname, '/login');
  assert.equal(document.querySelector('[aria-label="Open cart, 0 items"] b'), null);
  console.log('PASS: sign-out clears the tab session without leaking account cart data into guest storage');

  await mount('/shop', { token: jwt() });
  const trigger = document.querySelector('.header-account-trigger');
  const menu = document.querySelector('.header-account-menu');
  const items = [...menu.querySelectorAll('[role="menuitem"]')];
  assert.deepEqual(items.map(item => item.textContent), ['My Account', 'My Orders', 'Logout']);
  assert.equal(items[0].getAttribute('href'), '/account');
  assert.equal(items[1].getAttribute('href'), '/account/orders');
  assert.equal(trigger.getAttribute('aria-haspopup'), 'menu');
  assert.equal(trigger.getAttribute('aria-controls'), menu.id);
  assert.equal(menu.getAttribute('aria-labelledby'), trigger.id);
  assert.equal(menu.getAttribute('aria-hidden'), 'true');
  await click(trigger);
  assert.equal(trigger.getAttribute('aria-expanded'), 'true');
  assert.equal(document.activeElement, items[0]);
  await key(items[0], 'ArrowDown'); assert.equal(document.activeElement, items[1]);
  await key(items[1], 'ArrowDown'); assert.equal(document.activeElement, items[2]);
  await key(items[2], 'ArrowDown'); assert.equal(document.activeElement, items[0]);
  await key(items[0], 'ArrowUp'); assert.equal(document.activeElement, items[2]);
  await key(items[2], 'Home'); assert.equal(document.activeElement, items[0]);
  await key(items[0], 'End'); assert.equal(document.activeElement, items[2]);
  await key(items[2], 'Escape');
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');
  assert.equal(document.activeElement, trigger);
  await key(trigger, 'ArrowUp'); assert.equal(document.activeElement, items[2]);
  await key(items[2], 'Tab');
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');
  await click(trigger); await click(trigger);
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');
  await click(trigger);
  await act(async () => document.querySelector('main').dispatchEvent(new window.Event('pointerdown', { bubbles: true })));
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');
  await key(trigger, 'ArrowDown');
  const search = document.querySelector('header input');
  await act(async () => search.focus());
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');
  assert.equal(document.activeElement, search);
  console.log('PASS: accessible account dropdown toggles, focuses, navigates by keyboard and closes outside, on Tab and Escape');

  for (const [index, path] of ['/', '/shop', '/shop?category=1', '/product/1', '/brands', '/shop?brand=1', '/bundles', '/bundles/101', '/about-us', '/warranty-maintenance', '/cancellation-policy', '/account'].entries()) {
    await click('.header-account-trigger');
    await act(async () => {
      window.history.pushState({ idx: index, key: 'header-route-' + index }, '', path);
      window.dispatchEvent(new window.PopStateEvent('popstate'));
    });
    await flush();
    assertSignedIn();
    assert.equal(document.querySelector('.header-account-trigger').getAttribute('aria-expanded'), 'false');
  }
  for (const panel of ['cart', 'wishlist']) {
    await click(`[aria-label="Open ${panel}, 0 items"]`);
    assert(document.querySelector('[role="dialog"]'));
    assertSignedIn();
    await key(document.querySelector('[role="dialog"]'), 'Escape');
  }
  console.log('PASS: authenticated identity persists across all storefront routes and cart/wishlist panels; route changes close the menu');

  await mount('/shop', { token: jwt({ name: '' }) });
  assertSignedIn('Signed in');
  const customerName = 'أحمد محمد — Customer with a long name';
  await mount('/shop', { token: jwt({ name: customerName }) });
  assertSignedIn(customerName);
  assert.equal(document.querySelector('.header-account-name').title, customerName);
  console.log('PASS: name comes from current JWT claims with an honest fallback and complete accessible long name');

  Object.defineProperty(window.navigator, 'locks', { value: undefined, configurable: true });
  try {
    const guest = { cart: { 1: 1 }, wishlist: [1] };
    await mount('/shop', { token: jwt(), guest });
    assert.equal(calls.filter(config => config.url.includes('/Merge')).length, 0);
    await click('.header-account-trigger');
    await click('.header-account-menu button');
    assert.equal(window.sessionStorage.getItem(SESSION_KEY), null);
    assert.equal(window.location.pathname, '/');
    assert(document.querySelector('.header-account-guest'));
    assert.deepEqual(JSON.parse(localStorage.getItem(GUEST_KEY)), guest);
    assert.equal(document.querySelector('[aria-label="Open cart, 1 items"] b').textContent, '1');
    assert.equal(document.querySelector('[aria-label="Open wishlist, 1 items"] b').textContent, '1');
    await click('[aria-label="Search store"]');
    assert.equal(window.location.pathname, '/shop');
    const requestCount = calls.length;
    await click('[data-product-id="2"] .purchase-button');
    await click('[data-product-id="2"] .wishlist-button');
    assert.equal(document.querySelector('[aria-label="Open cart, 2 items"] b').textContent, '2');
    assert.equal(document.querySelector('[aria-label="Open wishlist, 2 items"] b').textContent, '2');
    assert.equal(JSON.parse(localStorage.getItem(GUEST_KEY)).cart[2], 1);
    assert(JSON.parse(localStorage.getItem(GUEST_KEY)).wishlist.includes(2));
    assert.equal(calls.length, requestCount, 'Guest shopping must not send authenticated mutations');
  } finally {
    Object.defineProperty(window.navigator, 'locks', { value: { request: async (_name, _options, run) => run() }, configurable: true });
  }
  console.log('PASS: dropdown logout clears the session, preserves guest snapshots and keeps guest cart/wishlist and live badges working');

  for (const unavailableFlag of ['isAvailable', 'isInStock']) {
    const product = productDtos.find(product => product.id === 2);
    assert(product.quantity > 0, 'Catalog stock must be positive so the server wishlist flag is tested independently');
    let seeded = false;
    await mount('/account', { token: jwt(), respond: config => {
      if (!config.url.endsWith('/Wishlist/Get')) return;
      if (!seeded) { remoteWish = [product.id]; seeded = true; }
      const data = wishDto();
      data.items = data.items.map(item => ({ ...item, [unavailableFlag]: false }));
      return { status: 200, body: { success: true, data } };
    } });
    await click('[aria-label="Open wishlist, 1 items"]');
    const purchase = document.querySelector('[role="dialog"] .wishlist-purchase');
    assert(purchase?.disabled, `${unavailableFlag} === false must disable purchasing`);
    await click(purchase);
    assert.equal(calls.filter(config => config.url.includes('/Cart/Add')).length, 0);
    assert.deepEqual(remoteCart, {});
    const remove = [...document.querySelectorAll('[role="dialog"] .remove-item')].find(button => button.getAttribute('aria-label') === `Remove ${product.name} from wishlist`);
    assert(remove && !remove.disabled, 'Removing an unavailable item must remain enabled');
    await click(remove);
    assert.deepEqual(remoteWish, []);
    assert.equal(document.querySelector('[role="dialog"] .wishlist-item'), null);
    assert.equal(document.querySelector('[aria-label="Open wishlist, 0 items"] b'), null);
    assert.equal(calls.filter(config => config.method === 'delete' && config.url.endsWith('/Wishlist/RemoveItem/2')).length, 1);
    console.log(`PASS: ${unavailableFlag} === false prevents purchasing while wishlist removal and badge updates still work`);
  }

  const unresolvedGuest = { cart: { 3: 2 }, wishlist: [], bundleVersions: {} };
  let seededCheckoutCart = false;
  await mount('/shop', { token: jwt(), guest: unresolvedGuest, respond: config => {
    if (config.url.endsWith('/Cart/Get') && !seededCheckoutCart) {
      seededCheckoutCart = true;
      remoteCart = { 2: 1 };
      localStorage.setItem(MERGE_KEY, JSON.stringify({ 'customer-1': { cart: {
        status: 'pending', body: { requestId: 'unresolved-checkout-test' }, snapshot: unresolvedGuest,
      } } }));
    }
    if (config.url.endsWith('/Wishlist/Get')) return { status: 503, body: { success: false, message: 'Wishlist temporarily unavailable' } };
  } });
  await click('[aria-label="Open cart, 1 items"]');
  assert(document.querySelector('[role="dialog"] [data-cart-key="2"]'), 'Valid cart remains visible despite wishlist failure');
  assert.match(document.querySelector('[role="dialog"]').textContent, /Saved cart items need attention/);
  assert.match(document.querySelector('[role="dialog"]').textContent, /previous merge needs review/);
  assert.equal(document.querySelector('[role="dialog"] [role="alert"]'), null, 'Wishlist failure does not become a cart error');
  assert.equal(document.querySelector('[role="dialog"] .quantity button:last-child').disabled, false);
  assert.equal(calls.filter(config => config.url.includes('/Merge')).length, 0);
  assert.deepEqual(JSON.parse(localStorage.getItem(GUEST_KEY)), unresolvedGuest);
  await click('[role="dialog"] [aria-label="Close dialog"]');
  await click('[data-product-id="2"] .purchase-button');
  assert.equal(remoteCart[2], 2, 'Cart purchases still work while wishlist is unavailable');
  assert.equal(document.querySelector('[aria-label="Open cart, 2 items"] b').textContent, '2');
  assert.deepEqual(JSON.parse(localStorage.getItem(GUEST_KEY)), unresolvedGuest);
  console.log('PASS: wishlist failure leaves cart purchases and badge updates usable; unresolved merge is visible in the cart and never resent');

  await mount('/account', { token: jwt({ exp: 1 }) });
  assert.equal(window.location.pathname, '/login'); assert.equal(window.sessionStorage.getItem(SESSION_KEY), null); assert.equal(calls.length, 0);
  await mount('/account', { token: jwt(), guest: { cart: { 1: 1 }, wishlist: [] }, respond: () => ({ status: 401, body: { success: false, message: 'Token rejected' } }) }); await flush(100);
  assert.equal(window.location.pathname, '/login'); assert.equal(window.sessionStorage.getItem(SESSION_KEY), null);
  assert.equal(JSON.parse(localStorage.getItem(GUEST_KEY)).cart[1], 1); assert.equal(localStorage.getItem(MERGE_KEY), null);
  console.log('PASS: expired and server-rejected sessions return to login without losing guest selections');

  await mount('/account', { token: jwt({ exp: Math.floor(Date.now() / 1000) + 3 }) });
  assert.equal(window.location.pathname, '/account');
  await flush(3100);
  await flush();
  assert.equal(window.location.pathname, '/login');
  assert.equal(window.sessionStorage.getItem(SESSION_KEY), null);
  assert.match(document.querySelector('.auth-error').textContent, /expired/);
  assert(document.querySelector('.header-account-guest'));
  assert.equal(document.querySelector('.header-account-trigger'), null);
  console.log('PASS: an active session expires automatically and protected routes return to login under StrictMode');

  Object.defineProperty(window.navigator, 'locks', { value: undefined, configurable: true });
  try {
    const guest = { cart: { 1: 1 }, wishlist: [1] };
    await mount('/account', { token: jwt(), guest });
    assert.equal(calls.filter(config => config.url.includes('/Merge')).length, 0);
    assert.deepEqual(JSON.parse(localStorage.getItem(GUEST_KEY)), guest);
    assert.equal(localStorage.getItem(MERGE_KEY), null);
    assert.match(document.querySelector('.account-card').textContent, /requires browser locking support/);
    console.log('PASS: missing Web Locks preserves guest snapshots without dispatching either merge');
  } finally {
    Object.defineProperty(window.navigator, 'locks', { value: { request: async (_name, _options, run) => run() }, configurable: true });
  }

  await mount('/login?returnTo=%2Fshop%3Fbrand%3D2', { token: jwt({ role: ['Admin', 'SuperAdmin'] }) });
  assert.equal(window.location.pathname, '/shop'); assert.equal(window.location.search, '?brand=2'); assert.equal(calls.length, 0);
  console.log('PASS: existing authenticated role claims are preserved and avoid Customer-only shopping APIs');

  await mount('/forgot-password'); await input('email', 'player@example.test'); await submit();
  assert.match(document.querySelector('[role="status"]').textContent, /eligible confirmed account/);
  await input('code', '123456'); await input('password', 'New123'); await input('confirmPassword', 'New123'); await submit();
  assert.match(document.querySelector('[role="status"]').textContent, /password has been changed/);
  assert.equal(calls[1].method, 'patch');
  console.log('PASS: email recovery and reset code workflow uses actual bool response contract');

  assert.deepEqual(failures, []);
} finally {
  if (root) await act(async () => root.unmount());
  console.error = originalError;
  await vite.close(); dom.window.close();
}
