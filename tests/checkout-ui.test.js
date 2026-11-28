import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { fixtureServices, bundleDtos } from './fixtures/publicApi.js';
import { createApiClient } from '../src/api/apiClient.js';
import { createCustomerShoppingService } from '../src/services/customerShoppingService.js';
import { SESSION_KEY } from '../src/utils/auth.js';
import { readCheckoutAttempt } from '../src/utils/checkout.js';
import { GUEST_KEY, MERGE_KEY } from '../src/utils/guestMerge.js';

const require = createRequire(import.meta.url);
const css = require('postcss').parse(readFileSync(new URL('../src/styles/checkout.css', import.meta.url), 'utf8'));
for (const width of [320, 375, 390, 428, 768, 1024, 1440]) test(`checkout layout keeps flexible columns, image containment and keyboard focus at ${width}px`, () => {
  const style = (selector, property) => {
    let value;
    css.walkRules(rule => {
      if (!rule.selectors.includes(selector)) return;
      if (rule.parent.type === 'atrule' && rule.parent.name === 'media') {
        const limit = /max-width:\s*(\d+)px/.exec(rule.parent.params);
        if (limit && width > Number(limit[1])) return;
      }
      rule.walkDecls(property, declaration => { value = declaration.value; });
    });
    return value;
  };
  assert.equal(style('.checkout-layout', 'grid-template-columns'), width <= 768 ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1.15fr)');
  assert.equal(style('.checkout-summary', 'min-width'), '0');
  assert.equal(style('.checkout-image img', 'object-fit'), 'contain');
  assert.equal(style('.checkout-page :is(input, button, a):focus-visible', 'outline'), '2px solid var(--coral)');
});

test('customer checkout interactions use protected real contracts and durable idempotent attempts', async t => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://checkout.fixture.test', pretendToBeVisual: true });
  const { window } = dom;
  const originals = new Map();
  const globals = ['window', 'document', 'HTMLElement', 'HTMLButtonElement', 'HTMLInputElement', 'Element', 'Node', 'NodeFilter', 'MutationObserver', 'CustomEvent', 'Event', 'MouseEvent', 'KeyboardEvent', 'FocusEvent', 'FormData', 'localStorage'];
  const install = (name, value) => { originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name)); Object.defineProperty(globalThis, name, { value, configurable: true, writable: true }); };
  for (const name of globals) install(name, name === 'window' ? window : window[name]);
  install('getComputedStyle', window.getComputedStyle.bind(window));
  install('requestAnimationFrame', window.requestAnimationFrame.bind(window));
  install('cancelAnimationFrame', window.cancelAnimationFrame.bind(window));
  install('IS_REACT_ACT_ENVIRONMENT', true);
  window.scrollTo = () => {};
  window.matchMedia = media => ({ matches: media.includes('prefers-reduced-motion'), media, addEventListener() {}, removeEventListener() {} });
  install('ResizeObserver', window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} });
  install('IntersectionObserver', window.IntersectionObserver = class { observe() {} disconnect() {} });
  let queue = Promise.resolve();
  Object.defineProperty(window.navigator, 'locks', { value: { request: (_name, lockOptions, run) => {
    if (lockOptions.ifAvailable && lockOptions.signal !== undefined) {
      throw new DOMException("Failed to execute 'request' on 'LockManager': The 'signal' and 'ifAvailable' options cannot be used together.", 'NotSupportedError');
    }
    const result = queue.then(() => run({})); queue = result.catch(() => {}); return result;
  } } });
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' });
  const { default: React, act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { default: App } = await vite.ssrLoadModule('/src/App.jsx');
  const token = role => 'fixture.' + Buffer.from(JSON.stringify({ sub: 'checkout-customer', name: 'Customer', role, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') + '.fixture';
  const initialCart = () => ({ items: [{ productId: 2, productName: 'Server console', mainImage: 'https://fixture.test/console.png', count: 2, originalPrice: 100, discount: 10, price: 90 }],
    bundles: [{ bundleId: bundleDtos[0].id, count: 1, acknowledgedVersion: 7, requiresAcknowledgement: false, stockConflict: false, canCheckout: true, bundle: structuredClone(bundleDtos[0]) }], cartTotal: 180 + bundleDtos[0].price });
  let root, remote, calls, reply, wishlistFailure, refreshFailure, confirmed;
  const flush = () => act(async () => { await new Promise(done => setTimeout(done, 30)); });
  const receipt = body => ({ orderId: 77, orderDate: '2026-11-24T12:00:00Z', orderStatus: 'Pending', paymentMethod: 'Cash', paymentStatus: 'Pending',
    city: body.city, street: body.street, totalAmount: remote.cartTotal,
    orderItems: remote.items.map(item => ({ productId: item.productId, productName: item.productName, quantity: item.count, unitPrice: item.price, lineTotal: item.price * item.count })),
    bundleItems: remote.bundles.map(item => ({ bundleId: item.bundleId, name: item.bundle.name, quantity: item.count, unitPrice: item.bundle.price, lineTotal: item.bundle.price * item.count })) });
  async function mount({ role = 'Customer', path = '/checkout', preserve = false, respond, failWishlist = false, failRefresh = false, guest } = {}) {
    if (root) await act(async () => root.unmount());
    if (!preserve) { localStorage.clear(); window.sessionStorage.clear(); remote = initialCart(); }
    if (role) window.sessionStorage.setItem(SESSION_KEY, token(role));
    if (guest) localStorage.setItem(GUEST_KEY, JSON.stringify(guest));
    calls = []; reply = respond; wishlistFailure = failWishlist; refreshFailure = failRefresh; confirmed = false;
    window.history.replaceState({}, '', path);
    const client = createApiClient({ baseUrl: 'https://checkout.fixture.test', adapter: async config => {
      calls.push(config);
      const path = new URL(config.url).pathname, body = config.data ? JSON.parse(config.data) : {};
      let result = await reply?.(path, body, config);
      if (!result) {
        if (path.endsWith('/Cart/Get')) result = confirmed && refreshFailure ? { status: 503, errorCode: 'UNAVAILABLE', message: 'Cart refresh unavailable' } : { data: remote };
        else if (path.endsWith('/Wishlist/Get')) result = wishlistFailure ? { status: 503, message: 'Wishlist unavailable' } : { data: { items: [], bundles: [] } };
        else if (path.endsWith('/PlaceOrder')) {
          assert.equal(readCheckoutAttempt(localStorage, 'checkout-customer').status, 'pending', 'Persistence precedes HTTP dispatch');
          result = { data: receipt(body) }; confirmed = true; remote = { items: [], bundles: [], cartTotal: 0 };
        } else if (path.includes('/AcknowledgeBundle/')) {
          const bundle = remote.bundles.find(item => item.bundleId === Number(path.split('/').at(-1)));
          assert.equal(body.version, bundle.bundle.version);
          bundle.requiresAcknowledgement = false; bundle.canCheckout = true; bundle.acknowledgedVersion = body.version;
          result = { data: remote };
        } else throw new Error('Unexpected checkout fixture request: ' + path);
      }
      return { config, status: result.status || 200, headers: { 'content-type': 'application/json' }, data: JSON.stringify({ success: !result.status || result.status < 400, ...result }) };
    } });
    root = createRoot(document.getElementById('root'));
    await act(async () => root.render(React.createElement(React.StrictMode, null, React.createElement(App, { services: fixtureServices().services, client, shoppingService: createCustomerShoppingService(client) }))));
    await flush();
  }
  async function input(name, value) {
    const element = document.querySelector(`[name="${name}"]`);
    assert(element);
    await act(async () => { Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(element, value); element.dispatchEvent(new window.Event('input', { bubbles: true })); });
  }
  async function click(selector) {
    const element = typeof selector === 'string' ? document.querySelector(selector) : selector;
    assert(element, 'Clickable control exists: ' + selector);
    await act(async () => element.click()); await flush();
  }
  async function submit(twice = false, confirm = true) {
    const form = document.querySelector('.checkout-page form'); assert(form);
    await act(async () => {
      form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
      if (twice) form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    }); await flush();
    if (confirm && document.querySelector('.checkout-dialog-confirm')) {
      const button = document.querySelector('.checkout-dialog-confirm');
      await act(async () => { button.click(); if (twice) button.click(); }); await flush();
    }
  }
  const posts = () => calls.filter(config => config.url.endsWith('/PlaceOrder'));
  try {
    await t.test('guests go to Login, administrative and mixed roles cannot enter checkout', async () => {
      await mount({ role: null });
      assert.equal(window.location.pathname, '/login'); assert.equal(posts().length, 0);
      for (const role of ['Admin', 'SuperAdmin', ['Customer', 'Admin']]) {
        await mount({ role });
        assert.match(document.querySelector('main').textContent, /do not have access/);
        assert.equal(document.querySelector('.checkout-page'), null); assert.equal(posts().length, 0);
      }
    });
    await t.test('cart CTA takes customers to checkout and guests to account/login', async () => {
      await mount({ path: '/shop' });
      await click('[aria-label^="Open cart,"]');
      assert.equal(document.querySelector('[role="dialog"] .cart-summary .button').getAttribute('href'), '/checkout');
      assert.equal(document.querySelector('.cart-summary .button svg').previousSibling.textContent, 'Checkout');
      await click('.cart-summary > a[href="/shop"]');
      assert.equal(window.location.pathname, '/shop'); assert.equal(document.querySelector('[role="dialog"]'), null);
      await click('[aria-label^="Open cart,"]');
      await click('[role="dialog"] .cart-summary .button');
      assert(document.querySelector('.checkout-page'));
      await mount({ role: null, path: '/shop', guest: { cart: { 2: 1 }, wishlist: [] } });
      await click('[aria-label^="Open cart,"]');
      assert.equal(document.querySelector('[role="dialog"] .cart-summary .button').getAttribute('href'), '/account');
      await click('[role="dialog"] .cart-summary .button'); assert.equal(window.location.pathname, '/login');
    });
    await t.test('confirmation is accessible, Cancel and Escape preserve delivery details without a request or checkout journal', async () => {
      await mount(); await input('city', 'Nablus'); await input('street', 'Main street');
      const trigger = document.querySelector('.auth-submit');
      await act(async () => trigger.focus());
      await submit(false, false);
      const dialog = document.querySelector('[role="dialog"]'); assert(dialog);
      assert.match(dialog.textContent, /Confirm your order/);
      assert.match(dialog.textContent, /Are you sure you want to place this order\?/);
      assert.match(dialog.textContent, /Cash on Delivery/);
      assert.equal(dialog.querySelector('dd:last-child')?.textContent, 'Cash on Delivery');
      assert.equal(dialog.querySelector('dl > div:last-child dd').textContent, document.querySelector('.checkout-total strong').textContent);
      assert(dialog.contains(document.activeElement));
      await act(async () => {
        document.querySelector('.checkout-dialog-confirm').focus();
        document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
      });
      assert.equal(document.activeElement, dialog.querySelector('[aria-label="Close dialog"]'), 'Tab wraps inside the confirmation dialog');
      assert.equal(posts().length, 0); assert.equal(readCheckoutAttempt(localStorage, 'checkout-customer'), null);
      await click('.checkout-dialog-cancel');
      assert.equal(document.querySelector('[role="dialog"]'), null);
      assert.equal(document.activeElement, trigger);
      assert.equal(document.querySelector('[name="city"]').value, 'Nablus');
      assert.equal(document.querySelector('[name="street"]').value, 'Main street');
      assert.equal(posts().length, 0); assert.equal(readCheckoutAttempt(localStorage, 'checkout-customer'), null);
      await submit(false, false);
      await act(async () => document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
      await flush(); assert.equal(document.querySelector('[role="dialog"]'), null);
      assert.equal(posts().length, 0); assert.equal(readCheckoutAttempt(localStorage, 'checkout-customer'), null);
    });
    await t.test('Confirm dispatches once, persists before sending, and locks dismissal while submitting', async () => {
      let finish;
      await mount({ respond: (path, body) => path.endsWith('/PlaceOrder') ? new Promise(resolve => { finish = () => resolve({ data: receipt(body) }); }) : undefined });
      await input('city', 'Nablus'); await input('street', 'Main street'); await submit(false, false);
      assert.equal(posts().length, 0); assert.equal(readCheckoutAttempt(localStorage, 'checkout-customer'), null);
      const confirm = document.querySelector('.checkout-dialog-confirm');
      await act(async () => { confirm.click(); confirm.click(); }); await flush();
      assert.equal(posts().length, 1); assert.equal(readCheckoutAttempt(localStorage, 'checkout-customer').status, 'pending');
      assert.match(document.querySelector('[role="dialog"]').textContent, /Submitting your order/);
      assert.equal(document.querySelector('.checkout-dialog-cancel').disabled, true);
      assert.equal(document.querySelector('[aria-label="Close dialog"]').disabled, true);
      await click('.checkout-dialog-cancel');
      await act(async () => document.querySelector('[role="dialog"]').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
      assert(document.querySelector('[role="dialog"]'));
      await act(async () => {
        const overlay = document.querySelector('.modal-overlay');
        for (const type of ['pointerdown', 'pointerup', 'click']) overlay.dispatchEvent(new window.MouseEvent(type, { bubbles: true, button: 0 }));
      });
      assert(document.querySelector('[role="dialog"]'), 'Outside interaction cannot dismiss an in-flight submission');
      await act(async () => finish()); await flush();
      assert.equal(posts().length, 1); assert.equal(document.querySelector('[role="dialog"]'), null);
      assert.match(document.querySelector('.checkout-confirmation').textContent, /Order confirmed/);
    });
    await t.test('server prices, quantities and bundles render; invalid form is rejected; successful COD clears only server cart', async () => {
      await mount({ failWishlist: true });
      assert.match(document.querySelector('.checkout-summary').textContent, /Server console/);
      assert.match(document.querySelector('.checkout-summary').textContent, /Quantity: 2/);
      assert.match(document.querySelector('.checkout-summary').textContent, /90/);
      assert.match(document.querySelector('.checkout-summary').textContent, new RegExp(bundleDtos[0].name));
      assert.equal(document.querySelector('.auth-submit').disabled, false, 'Wishlist failure cannot block checkout');
      await submit(); assert.equal(posts().length, 0);
      assert.equal(document.querySelectorAll('.auth-field-error').length, 2);
      const guest = '{"cart":{"legacy-id":3},"wishlist":[99]}', merge = '{"historical":"retained"}';
      localStorage.setItem(GUEST_KEY, guest); localStorage.setItem(MERGE_KEY, merge);
      await input('city', ' Nablus '); await input('street', ' Main street '); await submit(true);
      assert.equal(posts().length, 1, 'Repeated submit events do not duplicate the order');
      assert.match(document.querySelector('main').textContent, /Order confirmed/); assert.match(document.querySelector('main').textContent, /#77/);
      const body = JSON.parse(posts()[0].data);
      assert.equal(body.paymentMethod, 1); assert.equal(body.city, 'Nablus'); assert.equal(body.street, 'Main street');
      assert.deepEqual(Object.keys(body).sort(), ['city', 'paymentMethod', 'requestId', 'street']);
      assert.equal(readCheckoutAttempt(localStorage, 'checkout-customer').status, 'succeeded');
      assert.equal(document.querySelector('[aria-label="Open cart, 0 items"] b'), null);
      assert.equal(localStorage.getItem(GUEST_KEY), guest); assert.equal(localStorage.getItem(MERGE_KEY), merge);
      assert.equal(calls.filter(config => config.url.endsWith('/Clear')).length, 0);
    });
    await t.test('uncertain order survives reload and explicit resume uses identical body despite empty current cart', async () => {
      await mount({ respond: path => { if (path.endsWith('/PlaceOrder')) throw new Error('Connection lost'); } });
      await input('city', 'Nablus'); await input('street', 'Main street'); await submit();
      assert.equal(posts().length, 1);
      const original = posts()[0].data;
      assert.equal(readCheckoutAttempt(localStorage, 'checkout-customer').status, 'uncertain');
      assert.match(document.querySelector('main').textContent, /Saved checkout needs confirmation/);
      const savedReceipt = receipt(JSON.parse(original));
      remote = { items: [], bundles: [], cartTotal: 0 };
      await mount({ preserve: true, respond: path => path.endsWith('/PlaceOrder') ? { data: savedReceipt } : undefined });
      assert.equal(posts().length, 0, 'Mount and StrictMode never retry checkout');
      assert.equal(document.querySelector('[name="city"]').matches(':disabled'), true);
      await click([...document.querySelectorAll('button')].find(button => button.textContent === 'Resume saved checkout'));
      assert.equal(posts().length, 1); assert.equal(posts()[0].data, original);
      assert.match(document.querySelector('main').textContent, /Order confirmed/);
    });
    await t.test('successful order followed by failed cart refresh stays confirmed and reload is GET-only', async () => {
      await mount({ failRefresh: true }); await input('city', 'Nablus'); await input('street', 'Main street'); await submit();
      assert.match(document.querySelector('main').textContent, /Order confirmed/);
      assert.match(document.querySelector('main').textContent, /cart refresh failed/);
      assert.equal(readCheckoutAttempt(localStorage, 'checkout-customer').status, 'succeeded');
      assert.equal(posts().length, 1);
      refreshFailure = false;
      await click([...document.querySelectorAll('button')].find(button => button.textContent === 'Reload cart'));
      assert.equal(posts().length, 1); assert.equal(calls.filter(config => config.url.endsWith('/Clear')).length, 0);
      assert.equal(document.querySelector('[aria-label="Open cart, 0 items"] b'), null);
    });
    await t.test('BUNDLE_VERSION_CHANGED refreshes current bundle; explicit acknowledgement enables a new checkout', async () => {
      let reject = true;
      await mount({ respond: path => {
        if (path.endsWith('/PlaceOrder') && reject) {
          reject = false; remote.bundles[0].bundle.version = 8; remote.bundles[0].requiresAcknowledgement = true; remote.bundles[0].canCheckout = false;
          return { status: 409, errorCode: 'BUNDLE_VERSION_CHANGED', message: 'Bundle changed' };
        }
      } });
      await input('city', 'Nablus'); await input('street', 'Main street'); await submit();
      assert.equal(readCheckoutAttempt(localStorage, 'checkout-customer').status, 'rejected');
      assert.match(document.querySelector('main').textContent, /BUNDLE_VERSION_CHANGED/);
      assert.equal(document.querySelector('.auth-submit').disabled, true);
      await click([...document.querySelectorAll('button')].find(button => button.textContent === 'Accept updated bundle'));
      const acknowledgements = calls.filter(config => config.url.includes('/AcknowledgeBundle/'));
      assert.equal(acknowledgements.length, 1); assert.deepEqual(JSON.parse(acknowledgements[0].data), { version: 8 });
      assert.equal(document.querySelector('.auth-submit').disabled, false);
      await submit(); assert.equal(posts().length, 2);
      assert.notEqual(JSON.parse(posts()[0].data).requestId, JSON.parse(posts()[1].data).requestId);
      assert.match(document.querySelector('main').textContent, /Order confirmed/);
    });
    await t.test('server City/Street validation appears inline and never clears cart', async () => {
      await mount({ respond: path => path.endsWith('/PlaceOrder') ? { status: 400, title: 'Validation failed', errors: { City: ['City rejected'], Street: ['Street rejected'] } } : undefined });
      await input('city', 'Nablus'); await input('street', 'Main street'); await submit();
      assert.match(document.querySelector('#checkout-city-error').textContent, /City rejected/);
      assert.match(document.querySelector('#checkout-street-error').textContent, /Street rejected/);
      assert.equal(remote.items.length, 1); assert.equal(posts().length, 1);
    });
    await t.test('order #1 for PS5 Pro and GTA VI never replaces a second checkout for FC 27 and Xbox Series S', async () => {
      const cartFor = (items, cartTotal) => ({ items: items.map(([productId, productName, price]) => ({ productId, productName, price,
        originalPrice: price, discount: 0, count: 1, mainImage: `https://fixture.test/product-${productId}.png` })), bundles: [], cartTotal });
      const firstCart = cartFor([[701, 'PlayStation 5 Pro', 5400], [702, 'GTA VI', 500]], 5900);
      const secondCart = cartFor([[703, 'EA SPORTS FC 27', 400], [704, 'Xbox Series S', 1600]], 2000);
      const orders = new Map(), bodies = [];
      let seeded = false;
      const respond = (path, body) => {
        if (path.endsWith('/Cart/Get') && !seeded) { seeded = true; remote = structuredClone(firstCart); }
        if (path.endsWith('/PlaceOrder')) {
          bodies.push(structuredClone(body));
          if (!orders.has(body.requestId)) {
            orders.set(body.requestId, { ...receipt(body), orderId: orders.size + 1 });
            remote = { items: [], bundles: [], cartTotal: 0 };
          }
          return { data: orders.get(body.requestId) };
        }
      };
      await mount({ respond });
      await input('city', 'Nablus'); await input('street', 'Main street'); await submit();
      assert.match(document.querySelector('.checkout-confirmation').textContent, /#1/);
      assert.match(document.querySelector('.checkout-confirmation').textContent, /PlayStation 5 Pro/);
      assert.match(document.querySelector('.checkout-confirmation').textContent, /GTA VI/);
      assert.match(document.querySelector('.checkout-total').textContent, /5,900/);
      const first = structuredClone(readCheckoutAttempt(localStorage, 'checkout-customer'));
      const firstOrder = JSON.stringify(orders.get(first.request.requestId));
      await click('.checkout-confirmation a[href="/shop"]');
      remote = structuredClone(secondCart);
      await mount({ path: '/shop', preserve: true, respond });
      await click('[aria-label^="Open cart,"]');
      await click('[role="dialog"] .cart-summary .button');
      assert(document.querySelector('.checkout-page form'), 'A new checkout must show the current cart form, not order #1');
      assert.equal(document.querySelector('.checkout-confirmation'), null);
      assert.match(document.querySelector('.checkout-summary').textContent, /EA SPORTS FC 27/);
      assert.match(document.querySelector('.checkout-summary').textContent, /Xbox Series S/);
      assert.doesNotMatch(document.querySelector('main').textContent, /PlayStation 5 Pro|GTA VI/);
      assert.equal(posts().length, 0, 'Entering a new checkout never submits automatically');
      await submit(true);
      assert.equal(posts().length, 1); assert.equal(bodies.length, 2);
      assert.notEqual(bodies[0].requestId, bodies[1].requestId);
      assert.match(document.querySelector('.checkout-confirmation').textContent, /#2/);
      assert.match(document.querySelector('.checkout-confirmation').textContent, /EA SPORTS FC 27/);
      assert.match(document.querySelector('.checkout-confirmation').textContent, /Xbox Series S/);
      assert.doesNotMatch(document.querySelector('.checkout-confirmation').textContent, /PlayStation 5 Pro|GTA VI|#1/);
      assert.equal(JSON.stringify(orders.get(first.request.requestId)), firstOrder, 'The first completed order remains immutable');
      assert.equal(readCheckoutAttempt(localStorage, 'checkout-customer').receipt.orderId, 2);
      await click([...document.querySelectorAll('button')].find(button => button.textContent === 'Start another order'));
      assert(document.querySelector('.checkout-page form'));
      assert.equal(document.querySelector('.checkout-confirmation'), null);
      assert.equal(bodies.length, 2);
      await mount({ preserve: true, respond });
      assert(document.querySelector('.checkout-page form'), 'Reloading the new checkout must not restore the completed confirmation');
      assert.equal(document.querySelector('.checkout-confirmation'), null);
      assert.equal(posts().length, 0);
    });
    await t.test('Checkout from the cart drawer starts a new visit even when already on the confirmation URL', async () => {
      let orderNumber = 76;
      await mount({ respond: (path, body) => {
        if (path.endsWith('/PlaceOrder')) {
          // Model new server-cart items arriving after checkout commits, before
          // its GET refresh, without mutating the confirmed receipt snapshot.
          const data = { ...receipt(body), orderId: ++orderNumber };
          remote = initialCart();
          return { data };
        }
      } });
      await input('city', 'Nablus'); await input('street', 'Main street'); await submit();
      assert.match(document.querySelector('.checkout-confirmation').textContent, /#77/);
      const firstId = JSON.parse(posts()[0].data).requestId;
      await click('[aria-label^="Open cart,"]');
      await click('[role="dialog"] .cart-summary .button');
      assert.equal(window.location.pathname, '/checkout');
      assert(document.querySelector('.checkout-page form'));
      assert.equal(document.querySelector('.checkout-confirmation'), null);
      assert.equal(posts().length, 1, 'Navigation alone must not send another order');
      await submit(true);
      assert.equal(posts().length, 2);
      assert.notEqual(JSON.parse(posts()[1].data).requestId, firstId);
      assert.match(document.querySelector('.checkout-confirmation').textContent, /#78/);
    });
    await t.test('unresolved guest merge requires explicit server-cart review and never resends or clears guest data', async () => {
      const guest = { cart: { 3: 2 }, wishlist: [], bundleVersions: {} };
      let seeded = false;
      await mount({ guest, failWishlist: true, respond: path => {
        if (path.endsWith('/Cart/Get') && !seeded) {
          seeded = true;
          localStorage.setItem(MERGE_KEY, JSON.stringify({ 'checkout-customer': { cart: { status: 'pending', snapshot: guest } } }));
        }
      } });
      assert.match(document.querySelector('main').textContent, /previous merge needs review/);
      await input('city', 'Nablus'); await input('street', 'Main street');
      assert.equal(document.querySelector('.auth-submit').disabled, true);
      await submit(); assert.equal(posts().length, 0);
      await click('.checkout-review input');
      assert.equal(document.querySelector('.auth-submit').disabled, false);
      await submit(); assert.equal(posts().length, 1);
      assert.equal(calls.filter(config => config.url.endsWith('/Merge')).length, 0);
      assert.deepEqual(JSON.parse(localStorage.getItem(GUEST_KEY)), guest);
      assert.equal(JSON.parse(localStorage.getItem(MERGE_KEY))['checkout-customer'].cart.status, 'pending');
    });
  } finally {
    if (root) await act(async () => root.unmount());
    await vite.close(); dom.window.close();
    for (const [name, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name];
    }
  }
});
