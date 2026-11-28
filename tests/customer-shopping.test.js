import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { GUEST_KEY, MERGE_KEY } from '../src/utils/guestMerge.js';
import { adaptCart, adaptWishlist } from '../src/adapters/shoppingAdapter.js';

const product = { id: 2, name: 'Saved console', stockQuantity: 10 };
const line = { productId: 2, productName: product.name, mainImage: 'https://fixture.test/console.png',
  count: 1, originalPrice: 100, discount: 10, price: 90 };
const cart = () => ({ items: [{ ...line }], bundles: [], cartTotal: 90 });
const wishlist = () => ({ items: [{ ...line, mainImageUrl: line.mainImage, unitPrice: 90, isAvailable: false, isInStock: false }], bundles: [] });
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

test('shopping adapters independently validate domains and retain unavailable wishlist items', () => {
  assert.equal(adaptCart(cart()).cartTotal, 90);
  const saved = adaptWishlist(wishlist()).wishlistItems[0];
  assert.equal(saved.id, 2);
  assert.equal(saved.isAvailable, false);
  assert.equal(saved.isInStock, false);
  assert.throws(() => adaptWishlist({ items: null, bundles: [] }), /invalid wishlist items/);
  assert.throws(() => adaptCart({ items: [], bundles: [], cartTotal: '90' }), /invalid cart total/);
});

test('customer shopping domains remain independent under StrictMode and preserve merge safety', async t => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://fixture.test', pretendToBeVisual: true });
  const { window } = dom;
  const originals = new Map();
  for (const [name, value] of Object.entries({ window, document: window.document, localStorage: window.localStorage,
    HTMLElement: window.HTMLElement, Node: window.Node, IS_REACT_ACT_ENVIRONMENT: true })) {
    originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  // Model the same exclusive lock for both merge domains.
  let queue = Promise.resolve();
  Object.defineProperty(window.navigator, 'locks', { value: { request: (_name, _options, run) => {
    const result = queue.then(run); queue = result.catch(() => {}); return result;
  } } });
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' });
  const { default: React, act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { default: Provider } = await vite.ssrLoadModule('/src/context/CustomerStoreProvider.jsx');
  const { AuthContext } = await vite.ssrLoadModule('/src/context/AuthContext.js');
  const { PublicCatalogContext } = await vite.ssrLoadModule('/src/context/PublicCatalogContext.js');
  const { useStore } = await vite.ssrLoadModule('/src/context/StoreContext.js');
  let root, current, service, mutations, merges;
  const auth = { user: { id: 'customer-1' }, signal: new AbortController().signal };
  function Probe() { current = useStore(); return React.createElement('span', null, current.cartTotal); }
  const flush = () => act(async () => { await new Promise(done => setTimeout(done, 10)); });
  async function mount(overrides = {}, { preserve = false } = {}) {
    if (root) await act(async () => root.unmount());
    if (!preserve) localStorage.clear();
    mutations = []; merges = [];
    service = { getCart: async () => cart(), getWishlist: async () => wishlist(),
      add: async item => mutations.push(['add', item.id]),
      quantity: async (item, count) => mutations.push(['quantity', item.id, count]),
      wish: async (item, remove) => mutations.push(['wish', item.id, remove]),
      mergeCart: async () => { merges.push('cart'); throw new Error('Unexpected cart merge'); },
      mergeWishlist: async () => { merges.push('wishlist'); throw new Error('Unexpected wishlist merge'); }, ...overrides };
    root = createRoot(document.getElementById('root'));
    await act(async () => root.render(React.createElement(React.StrictMode, null,
      React.createElement(AuthContext.Provider, { value: auth },
        React.createElement(PublicCatalogContext.Provider, { value: { lookup: { products: [product] } } },
          React.createElement(Provider, { service }, React.createElement(Probe)))))));
    await flush();
  }
  try {
    await t.test('pending wishlist does not delay cart loading, purchasing, quantities or refresh', async () => {
      const pending = deferred(); let reads = 0;
      await mount({ getCart: async () => { reads++; return cart(); }, getWishlist: () => pending.promise });
      assert.equal(reads, 2, 'StrictMode reuses one cart initialization');
      assert.equal(current.cartLoading, false);
      assert.equal(current.wishlistLoading, true);
      assert.equal(current.cartTotal, 90);
      assert.equal(current.getMaximumQuantity(product), 10);
      await act(async () => current.addToCart(product));
      await act(async () => current.dispatch({ type: 'quantity', id: '2', quantity: 2 }));
      assert.deepEqual(mutations, [['add', 2], ['quantity', 2, 2]]);
      assert.equal(current.cartError, '');
      await act(async () => pending.resolve(wishlist()));
      await flush();
      assert.equal(current.wishlistLoading, false);
      assert.equal(current.wishlistItems.length, 1);
    });
    for (const malformed of [false, true]) await t.test(`${malformed ? 'malformed' : 'failed'} wishlist does not block cart`, async () => {
      await mount({ getWishlist: async () => { if (malformed) return { items: [null], bundles: [] }; throw new Error('Wishlist unavailable'); } });
      assert.equal(current.cartLines.length, 1);
      assert.equal(current.cartTotal, 90);
      assert.equal(current.cartError, '');
      assert(current.wishlistError);
      await act(async () => current.addToCart(product));
      assert.deepEqual(mutations, [['add', 2]]);
      assert.equal(current.cartTotal, 90);
    });
    await t.test('failed cart leaves wishlist usable, including removal of unavailable entries', async () => {
      await mount({ getCart: async () => { throw new Error('Cart unavailable'); } });
      assert.match(current.cartError, /Cart unavailable/);
      assert.equal(current.wishlistError, '');
      assert.equal(current.wishlistItems[0].isAvailable, false);
      await act(async () => current.toggleWish(current.wishlistItems[0]));
      assert.deepEqual(mutations, [['wish', 2, true]]);
      assert.equal(current.wishlistItems.length, 1, 'Only a confirmed server response determines saved entries');
      await assert.rejects(current.addToCart(product), /not ready/);
    });
    await t.test('malformed cart does not prevent wishlist loading', async () => {
      await mount({ getCart: async () => ({ items: null, bundles: [], cartTotal: 0 }) });
      assert(current.cartError);
      assert.equal(current.wishlistItems.length, 1);
      assert.equal(current.wishlistError, '');
    });
    await t.test('explicit GET reload updates cart despite wishlist failure and never merges', async () => {
      await mount();
      service.getCart = async () => ({ ...cart(), cartTotal: 180, items: [{ ...line, count: 2 }] });
      service.getWishlist = async () => { throw new Error('Wishlist refresh failed'); };
      await act(async () => current.refreshShopping());
      assert.equal(current.cart['2'], 2);
      assert.equal(current.cartTotal, 180);
      assert.equal(current.cartError, '');
      assert.match(current.wishlistError, /Wishlist refresh failed/);
      assert.equal(current.wishlistItems.length, 1, 'Failed refresh retains previously loaded entries');
      assert.deepEqual(merges, []);
    });
    await t.test('unresolved cart merge is exposed and retained across GET reloads and remounts', async () => {
      const guest = { cart: { 2: 2 }, wishlist: [], bundleVersions: {} };
      const journal = { 'customer-1': { cart: { status: 'pending', body: { requestId: 'uncertain' }, snapshot: guest } } };
      localStorage.setItem(GUEST_KEY, JSON.stringify(guest));
      localStorage.setItem(MERGE_KEY, JSON.stringify(journal));
      const overrides = { getWishlist: async () => { throw new Error('Wishlist failed'); } };
      await mount(overrides, { preserve: true });
      assert.equal(current.cartLines.length, 1);
      assert.match(current.cartMergeIssues.join(' '), /previous merge needs review/);
      await act(async () => current.refreshShopping());
      await mount(overrides, { preserve: true });
      assert.deepEqual(merges, []);
      assert.deepEqual(JSON.parse(localStorage.getItem(GUEST_KEY)), guest);
      assert.deepEqual(JSON.parse(localStorage.getItem(MERGE_KEY)), journal);
      assert.match(current.cartMergeIssues.join(' '), /No request was resent/);
    });
    await t.test('cart merge succeeds despite wishlist failure and preserves unmerged guest wishlist', async () => {
      localStorage.clear();
      localStorage.setItem(GUEST_KEY, JSON.stringify({ cart: { 2: 1 }, wishlist: [3], bundleVersions: {} }));
      let sent = 0;
      await mount({ getWishlist: async () => { throw new Error('Wishlist failed'); },
        mergeCart: async body => { sent++; return { requestId: body.requestId, added: [{ productId: 2, guestCount: 1 }],
          updated: [], mergedBundles: [], skippedBundles: [], skipped: [] }; } }, { preserve: true });
      assert.equal(sent, 1, 'StrictMode must send the confirmed cart merge exactly once');
      assert.equal(current.cartError, '');
      assert.equal(current.cartLines.length, 1);
      assert.deepEqual(JSON.parse(localStorage.getItem(GUEST_KEY)), { cart: {}, wishlist: [3], bundleVersions: {} });
      assert.equal(JSON.parse(localStorage.getItem(MERGE_KEY))['customer-1'].wishlist, undefined);
    });
    await t.test('uncertain cart merge keeps its snapshot and warning without blocking valid server cart', async () => {
      localStorage.clear();
      const guest = { cart: { 2: 1 }, wishlist: [], bundleVersions: {} };
      localStorage.setItem(GUEST_KEY, JSON.stringify(guest));
      let sent = 0;
      const overrides = { mergeCart: async () => { sent++; throw Object.assign(new Error('Merge timed out'), { outcomeUnknown: true }); } };
      await mount(overrides, { preserve: true });
      assert.equal(current.cartError, '');
      assert.equal(current.cartTotal, 90);
      assert.match(current.cartMergeIssues.join(' '), /Merge timed out/);
      assert.equal(JSON.parse(localStorage.getItem(MERGE_KEY))['customer-1'].cart.status, 'pending');
      await act(async () => current.refreshShopping());
      await mount(overrides, { preserve: true });
      assert.equal(sent, 1);
      assert.deepEqual(JSON.parse(localStorage.getItem(GUEST_KEY)), guest);
      assert.match(current.cartMergeIssues.join(' '), /previous merge needs review/);
    });
    await t.test('partial cart merge keeps unavailable guest quantities and is never replayed', async () => {
      localStorage.clear();
      const guest = { cart: { 2: 1, 3: 2 }, wishlist: [], bundleVersions: {} };
      localStorage.setItem(GUEST_KEY, JSON.stringify(guest));
      let sent = 0;
      const overrides = { mergeCart: async body => { sent++; return { requestId: body.requestId,
        added: [{ productId: 2, guestCount: 1 }], updated: [], mergedBundles: [], skippedBundles: [],
        skipped: [{ productId: 3, count: 2, reason: 'PRODUCT_UNAVAILABLE' }] }; } };
      await mount(overrides, { preserve: true });
      assert.equal(sent, 1);
      assert.deepEqual(JSON.parse(localStorage.getItem(GUEST_KEY)).cart, { 3: 2 });
      assert.match(current.cartMergeIssues.join(' '), /not accepted/);
      await act(async () => current.refreshShopping());
      await mount(overrides, { preserve: true });
      assert.equal(sent, 1);
      assert.deepEqual(JSON.parse(localStorage.getItem(GUEST_KEY)).cart, { 3: 2 });
      assert.match(current.cartMergeIssues.join(' '), /not merged/);
    });
    await t.test('confirmed cart merge followed by failed GET retains its warning and does not replay', async () => {
      localStorage.clear();
      localStorage.setItem(GUEST_KEY, JSON.stringify({ cart: { 2: 1 }, wishlist: [] }));
      let reads = 0, sent = 0;
      await mount({ getCart: async () => { if (++reads > 1) throw new Error('Cart refresh failed'); return cart(); },
        mergeCart: async body => { sent++; return { requestId: body.requestId, added: [], updated: [], mergedBundles: [], skippedBundles: [], skipped: [{ productId: 2 }] }; } }, { preserve: true });
      assert.equal(sent, 1);
      assert.match(current.cartError, /Cart refresh failed/);
      assert.match(current.cartMergeIssues.join(' '), /not accepted/);
      assert.deepEqual(JSON.parse(localStorage.getItem(GUEST_KEY)).cart, { 2: 1 });
    });
  } finally {
    if (root) await act(async () => root.unmount());
    await vite.close();
    dom.window.close();
    for (const [name, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name];
    }
  }
});
