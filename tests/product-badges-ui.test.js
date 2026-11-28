import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';

test('shared badges follow API membership across cards and quick view without affecting shopping controls', async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://badge.fixture.test' });
  const originals = new Map();
  for (const [name, value] of Object.entries({ window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, Node: dom.window.Node, IS_REACT_ACT_ENVIRONMENT: true })) {
    originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { value, writable: true, configurable: true });
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' });
  const { default: React, act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { MemoryRouter } = await import('react-router');
  const { StoreContext } = await vite.ssrLoadModule('/src/context/StoreContext.js');
  const { PublicCatalogContext } = await vite.ssrLoadModule('/src/context/PublicCatalogContext.js');
  const { default: ProductCard } = await vite.ssrLoadModule('/src/components/product/ProductCard.jsx');
  const { default: ProductDetails } = await vite.ssrLoadModule('/src/components/product/ProductDetails.jsx');
  const root = createRoot(document.getElementById('root'));
  const product = { id: 9, name: 'Saved console', type: 'product', detail: 'Console details', stockQuantity: 3, condition: 2, price: 87.5, originalPrice: 100, discountPercent: 12.5, arrivedAt: new Date(Date.now() - 3600000).toISOString() };
  let wishes = [], count = 0, quick = false, full = false;
  const store = { get wishlist() { return wishes; }, toggleWish: item => { wishes = wishes.includes(item.id) ? [] : [item.id]; }, getAvailableQuantity: item => item.stockQuantity - count,
    addToCart: () => { count++; }, notify: () => {} };
  const render = async (offers = [], item = product) => act(async () => root.render(React.createElement(MemoryRouter, null,
    React.createElement(PublicCatalogContext.Provider, { value: { offers: { data: offers } } },
      React.createElement(StoreContext.Provider, { value: store },
        quick || full ? React.createElement(ProductDetails, { product: item, quick }) : React.createElement(ProductCard, { product: item, onQuickView: () => { quick = true; } }))))));
  const labels = () => [...document.querySelectorAll('.product-badge')].map(node => node.textContent);
  try {
    await render();
    assert.deepEqual(labels(), ['JUST ARRIVED', 'DISCOUNT 12.5%', 'USED']);
    assert(document.querySelector('.product-body [aria-label="Product condition"]'));
    assert.equal(document.querySelector('.product-image-link').getAttribute('href'), '/product/9');
    await render([{ id: 9 }]);
    assert.deepEqual(labels(), ['TRENDING', 'JUST ARRIVED', 'DISCOUNT 12.5%', 'USED']);
    assert.equal(document.querySelectorAll('.product-badges-overlay').length, 1);
    assert(!document.body.textContent.includes('TOP PICK'));
    assert(!labels().includes('BEST SELLER'));
    await act(async () => document.querySelector('.wishlist-button').click());
    await render([{ id: 9 }]);
    assert.deepEqual(wishes, [9]); assert.equal(document.querySelector('.wishlist-button').getAttribute('aria-pressed'), 'true');
    await act(async () => document.querySelector('.purchase-button').click());
    assert.equal(count, 1); assert.equal(document.querySelector('.purchase-button').dataset.purchaseState, 'added');
    assert(document.querySelector('.price-group del')); assert.match(document.querySelector('.product-availability').textContent, /IN STOCK/);
    await act(async () => document.querySelector('.quick-view').click()); await render([{ id: 9 }]);
    assert(document.querySelector('.details-image .product-badges-overlay'));
    assert.deepEqual(labels(), ['TRENDING', 'JUST ARRIVED', 'DISCOUNT 12.5%', 'USED']);
    await render([]);
    assert(!labels().includes('TRENDING'), 'Removing membership removes the badge on every surface');
    quick = false;
    await render([], { ...product, condition: null, stockQuantity: 0, arrivedAt: null, discountPercent: 0, price: 100 });
    assert.deepEqual(labels(), ['COMING SOON']); assert.equal(document.querySelector('.purchase-button').disabled, true);
    assert.equal(document.querySelector('.product-image-wrap .product-badge--coming-soon').textContent, 'COMING SOON');
    assert(!document.body.textContent.includes('Out of stock'));
    await act(async () => document.querySelector('.wishlist-button').click());
    await render([], { ...product, condition: null, stockQuantity: 0, arrivedAt: null, discountPercent: 0, price: 100 });
    assert.deepEqual(wishes, [], 'Unavailable products remain removable from wishlist');
    await act(async () => document.querySelector('.wishlist-button').click());
    assert.deepEqual(wishes, [9], 'Unavailable products remain saveable');
    quick = true;
    const unavailable = { ...product, stockQuantity: 0 };
    await render([], unavailable);
    assert(document.querySelector('.details-image .product-badge--coming-soon'));
    assert.equal(document.querySelector('.purchase-button').disabled, true);
    await act(async () => document.querySelector('.purchase-button').click());
    assert.equal(count, 1, 'Quick view cannot add an unavailable product');
    quick = false; full = true; await render([], unavailable);
    assert(document.querySelector('.product-gallery-stage .product-badge--coming-soon'));
    assert.equal(document.querySelector('.purchase-button').disabled, true);
    await act(async () => document.querySelector('.purchase-button').click());
    assert.equal(count, 1, 'Product details cannot add an unavailable product');
  } finally {
    await act(async () => root.unmount()); await vite.close(); dom.window.close();
    for (const [name, original] of originals) { if (original) Object.defineProperty(globalThis, name, original); else delete globalThis[name]; }
  }
});
