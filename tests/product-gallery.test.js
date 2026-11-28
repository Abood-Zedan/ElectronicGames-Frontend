import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { adaptProduct } from '../src/adapters/productAdapter.js';

const require = createRequire(import.meta.url);
const css = require('postcss').parse(readFileSync(new URL('../src/styles/product-gallery.css', import.meta.url), 'utf8'));
function style(selector, property, width, reduced = false) {
  let value;
  css.walkRules(rule => {
    if (!rule.selectors.includes(selector)) return;
    for (let parent = rule.parent; parent; parent = parent.parent) {
      if (parent.type !== 'atrule' || parent.name !== 'media') continue;
      if (parent.params.includes('prefers-reduced-motion') && !reduced) return;
      for (const [, kind, limit] of parent.params.matchAll(/(min|max)-width:\s*(\d+)px/g)) {
        if (kind === 'max' ? width > +limit : width < +limit) return;
      }
    }
    rule.walkDecls(property, declaration => { value = declaration.value; });
  });
  return value;
}
for (const width of [320, 375, 390, 428, 768, 1024, 1440]) {
  test(`gallery preserves containment, touch scrolling and responsive thumbnail columns at ${width}px`, () => {
    assert.equal(style('.product-gallery', 'min-width', width), '0');
    assert.equal(style('.product-gallery', 'width', width), '100%');
    assert.equal(style('.product-gallery-stage', 'overflow', width), 'hidden');
    assert.equal(style('.product-gallery-stage', 'touch-action', width), 'pan-y');
    assert.equal(style('.product-gallery-thumbnails', 'grid-template-columns', width), `repeat(${width <= 700 ? 3 : 6}, minmax(0, 1fr))`);
    assert.equal(style('.product-gallery .product-gallery-media > img', 'object-fit', width), 'contain');
    assert.equal(style('.product-gallery-thumbnail.is-selected', 'border-color', width), 'var(--coral)');
    assert.equal(style('.product-gallery :is(button, [tabindex]):focus-visible', 'outline', width), '2px solid var(--coral)');
    assert.equal(style('.product-gallery-thumbnail', 'transition', width, true), 'none');
  });
}

test('product details gallery uses actual DTO images, supports selection, navigation, failures and purchase controls', async t => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://api.example.test', pretendToBeVisual: true });
  const { window } = dom;
  const originals = new Map();
  for (const [name, value] of Object.entries({ window, document: window.document, HTMLElement: window.HTMLElement, Node: window.Node, IS_REACT_ACT_ENVIRONMENT: true })) {
    originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' });
  const { default: React, act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { MemoryRouter } = await import('react-router');
  const { default: ProductDetails } = await vite.ssrLoadModule('/src/components/product/ProductDetails.jsx');
  const { StoreContext } = await vite.ssrLoadModule('/src/context/StoreContext.js');
  const root = createRoot(document.getElementById('root'));
  const image = index => `https://galleryfixture.blob.core.windows.net/storefront-media/products/image-${index}.png`;
  const product = adaptProduct({ id: 1, name: 'API Console', description: 'Backend description', brandId: null, price: 100, discount: 10, quantity: 3, mainImageUrl: image(0), subImagesUrl: [image(1), image(0), image(2), image(1)] });
  const cart = [], wishlist = [];
  const store = { wishlist: [], getAvailableQuantity: () => 3, addToCart: item => cart.push(item), toggleWish: item => wishlist.push(item), notify: () => {} };
  const render = async (item = product, quick = false) => act(async () => root.render(
    React.createElement(React.StrictMode, null, React.createElement(MemoryRouter, null,
      React.createElement(StoreContext.Provider, { value: store }, React.createElement(ProductDetails, { product: item, quick }))))));
  const main = () => document.querySelector('.product-gallery-stage img');
  const thumbnails = () => [...document.querySelectorAll('.product-gallery-thumbnail')];
  async function click(selector) {
    const element = typeof selector === 'string' ? document.querySelector(selector) : selector;
    assert(element, 'Interaction target exists');
    await act(async () => element.click());
  }
  async function keyboard(key) {
    await act(async () => document.querySelector('.product-gallery-stage').dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })));
  }
  async function pointer(type, x, y, pointerType = 'touch') {
    const event = new window.Event(type, { bubbles: true });
    for (const [name, value] of Object.entries({ pointerId: 1, pointerType, button: 0, clientX: x, clientY: y })) Object.defineProperty(event, name, { value });
    await act(async () => document.querySelector('.product-gallery-stage').dispatchEvent(event));
  }
  try {
    await t.test('main/sub-image DTO mapping, deduplication, loading feedback and thumbnail selection', async () => {
      await render();
      assert.equal(main().src, image(0));
      assert.equal(thumbnails().length, 3);
      assert.deepEqual(thumbnails().map(button => button.querySelector('img').src), [image(0), image(1), image(2)]);
      assert.equal(thumbnails()[0].getAttribute('aria-pressed'), 'true');
      assert(document.querySelector('[aria-label="Loading product image"]'));
      await act(async () => main().dispatchEvent(new window.Event('load')));
      assert.equal(document.querySelector('[aria-label="Loading product image"]'), null);
      await click(thumbnails()[1]);
      assert.equal(main().src, image(1));
      assert.equal(document.querySelectorAll('.product-gallery-thumbnail.is-selected').length, 1);
      assert.equal(thumbnails()[1].getAttribute('aria-pressed'), 'true');
      assert.match(document.querySelector('.product-gallery [aria-live]').textContent, /Image 2 of 3/);
    });
    await t.test('previous/next wrap and keyboard navigation work without moving focus', async () => {
      await keyboard('Home');
      await click('[aria-label="Previous product image"]');
      assert.equal(main().src, image(2));
      await click('[aria-label="Next product image"]');
      assert.equal(main().src, image(0));
      await keyboard('ArrowRight'); assert.equal(main().src, image(1));
      await keyboard('ArrowLeft'); assert.equal(main().src, image(0));
      await keyboard('End'); assert.equal(main().src, image(2));
    });
    await t.test('touch/mouse swipes change images while vertical gestures and cancellation do not', async () => {
      await keyboard('Home');
      await pointer('pointerdown', 200, 100); await pointer('pointerup', 100, 105);
      assert.equal(main().src, image(1));
      await pointer('pointerdown', 100, 100, 'mouse'); await pointer('pointerup', 200, 105, 'mouse');
      assert.equal(main().src, image(0));
      await pointer('pointerdown', 200, 100); await pointer('pointerup', 195, 210);
      assert.equal(main().src, image(0));
      await pointer('pointerdown', 200, 100); await pointer('pointercancel', 100, 100); await pointer('pointerup', 100, 100);
      assert.equal(main().src, image(0));
    });
    await t.test('view more reveals every image, navigation reveals its selected thumbnail, and collapse stays consistent', async () => {
      await render({ ...product, subImages: Array.from({ length: 8 }, (_, index) => image(index + 1)) });
      assert.equal(thumbnails().length, 6);
      assert.equal(document.querySelector('.product-gallery-more').getAttribute('aria-expanded'), 'false');
      await click('.product-gallery-more'); assert.equal(thumbnails().length, 9);
      await click(thumbnails()[8]); assert.equal(main().src, image(8));
      await click('.product-gallery-more'); assert.equal(thumbnails().length, 6); assert.equal(main().src, image(0));
      await click('[aria-label="Previous product image"]');
      assert.equal(main().src, image(8)); assert.equal(thumbnails().length, 9);
      assert.equal(thumbnails()[8].getAttribute('aria-pressed'), 'true');
    });
    await t.test('failed main/thumbnail images show existing placeholders and another image remains selectable', async () => {
      await render();
      await act(async () => main().dispatchEvent(new window.Event('error')));
      assert(document.querySelector('.product-gallery-stage .image-fallback'));
      assert.equal(document.querySelector('[aria-label="Loading product image"]'), null);
      await act(async () => thumbnails()[0].querySelector('img').dispatchEvent(new window.Event('error')));
      assert(thumbnails()[0].querySelector('.image-fallback'));
      await click(thumbnails()[1]); assert.equal(main().src, image(1));
      await render({ ...product, id: 2, image: image(4) });
      assert.equal(main().src, image(4));
    });
    await t.test('no sub-images or duplicate-only sub-images show no empty thumbnails or arrows', async () => {
      for (const subImages of [[], [image(0), image(0)], [null, '/images/legacy.png']]) {
        await render({ ...product, subImages });
        assert.equal(main().src, image(0));
        assert.equal(document.querySelector('.product-gallery-thumbnails'), null);
        assert.equal(document.querySelector('.product-gallery-arrow'), null);
        assert.equal(document.querySelector('.product-gallery-more'), null);
      }
      await render({ ...product, image: null, subImages: [] });
      assert(document.querySelector('.product-gallery-stage .image-fallback'));
      await render({ ...product, image: null, subImages: [image(1)] });
      assert.equal(main().src, image(1));
    });
    await t.test('pricing, stock, wishlist and shared purchase confirmation remain unchanged; quick view stays single-image', async () => {
      await render();
      const price = document.querySelector('.details-pricing').textContent;
      await click(thumbnails()[2]);
      assert.equal(document.querySelector('.details-pricing').textContent, price);
      assert.equal(document.querySelector('h1').textContent, product.name);
      assert.match(document.querySelector('.availability').textContent, /IN STOCK/);
      await click('.details-heart'); assert.deepEqual(wishlist, [product]);
      await click('.purchase-button'); assert.deepEqual(cart, [product]);
      assert.equal(document.querySelector('.purchase-button').dataset.purchaseState, 'added');
      await render(product, true);
      assert.equal(document.querySelector('.product-gallery'), null);
      assert.equal(document.querySelector('.details-image img').src, image(0));
      assert.equal(document.querySelector('.details-copy a').getAttribute('href'), '/product/1');
    });
  } finally {
    await act(async () => root.unmount());
    await vite.close(); window.close();
    for (const [name, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  }
});
