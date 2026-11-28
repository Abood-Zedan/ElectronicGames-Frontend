import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { adaptBundle } from '../src/adapters/bundleAdapter.js';

const require = createRequire(import.meta.url);
const sheet = require('postcss').parse(readFileSync(new URL('../src/styles/storefront.css', import.meta.url), 'utf8'));
for (const width of [320, 375, 390, 428, 768, 1024, 1440]) test(`bundle artwork fills a consistent centered stage without distortion at ${width}px`, () => {
  function style(selector, property) {
    let result;
    sheet.walkRules(rule => {
      if (!rule.selectors.includes(selector)) return;
      for (let parent = rule.parent; parent; parent = parent.parent) {
        if (parent.type !== 'atrule' || parent.name !== 'media') continue;
        if ([...parent.params.matchAll(/(min|max)-width:\s*(\d+)px/g)].some(([, kind, limit]) => kind === 'min' ? width < +limit : width > +limit)) return;
      }
      rule.walkDecls(property, declaration => { result = declaration.value; });
    });
    return result;
  }
  assert.equal(style('.bundle-image', 'height'), width <= 700 ? '232px' : '218px');
  assert.equal(style('.bundle-image', 'overflow'), 'hidden');
  assert.equal(style('.bundle-image', 'border-radius'), '5px');
  assert.equal(style('.bundle-card .bundle-image', 'padding'), '12px 12px 26px');
  assert.equal(style('.bundle-primary', 'place-items'), 'center');
  assert.equal(style('.bundle-primary', 'min-height'), '0');
  assert.equal(style('.bundle-image--uploaded .bundle-primary', 'width'), '100%');
  assert.equal(style('.bundle-image--uploaded .bundle-primary', 'flex'), '1');
  for (const selector of ['.bundle-primary img', '.bundle-extras img']) {
    assert.equal(style(selector, 'object-fit'), 'contain');
    assert.equal(style(selector, 'object-position'), 'center');
    assert.equal(style(selector, 'width'), '100%');
    assert.equal(style(selector, 'height'), '100%');
  }
  assert.equal(style('.bundle-image--cover .bundle-primary img', 'object-fit'), 'cover');
  assert.equal(style('.bundle-image--uploaded .bundle-primary img', 'mix-blend-mode'), 'normal');
  assert.equal(style('.panel-image .bundle-image', 'height'), '80px', 'Compact cart images retain their dimensions');
  assert.equal(style('.bundle-detail > .bundle-gallery > .bundle-image', 'height'), width <= 700 ? '290px' : '440px');
  assert.equal(style('.bundle-component-thumbnail', 'width'), '48px');
  assert.equal(style('.bundle-component-thumbnail', 'height'), '48px');
  assert.equal(style('.bundle-component-thumbnail', 'flex'), '0 0 48px');
  assert.equal(style('.bundle-component-thumbnail img', 'object-fit'), 'contain');
  assert.equal(style('.bundle-gallery', 'min-width'), '0');
  assert.equal(style('.bundle-gallery-thumbnails', 'grid-template-columns'), 'repeat(auto-fill, minmax(56px, 1fr))');
  assert.equal(style('.bundle-gallery-thumbnail img', 'object-fit'), 'contain');
  assert.equal(style('.bundle-gallery-thumbnail.is-active', 'border-color'), '#EE4C67');
  assert.equal(style('.bundle-gallery-thumbnail:focus-visible', 'outline'), '3px solid #101F49');
});

test('uploaded product compositions and promotional artwork use the full stage while preserving fallbacks and component quantities', async t => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://bundle.fixture.test' });
  const originals = new Map();
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, Node: dom.window.Node, IS_REACT_ACT_ENVIRONMENT: true })) {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' });
  const { default: React, act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { default: BundleImage } = await vite.ssrLoadModule('/src/components/product/BundleImage.jsx');
  const root = createRoot(document.getElementById('root'));
  const media = name => `https://bundlemedia.blob.core.windows.net/storefront-media/bundles/${name}.png`;
  const components = [{ productId: 1, quantity: 2, product: { name: 'Console', image: media('console') } }, { productId: 2, quantity: 3, product: { name: 'Controller', image: media('controller') } }];
  const render = async (image, fit, entries = components) => act(async () => root.render(React.createElement(BundleImage, { bundle: { name: 'Gaming set', image, components: entries }, fit })));
  try {
    for (const [name, width, height] of [['square-composition', 900, 900], ['portrait-composition', 600, 1000], ['promotional-banner', 1600, 600]]) {
      await render(media(name));
      const image = document.querySelector('img');
      Object.defineProperties(image, { naturalWidth: { value: width, configurable: true }, naturalHeight: { value: height, configurable: true } });
      await act(async () => image.dispatchEvent(new dom.window.Event('load')));
      assert.equal(document.querySelectorAll('.bundle-primary').length, 1);
      assert.equal(document.querySelectorAll('.bundle-extras').length, 0, 'An uploaded image must not reserve an empty component column');
      assert.equal(document.querySelectorAll('img').length, 1);
      assert(document.querySelector('.bundle-image--uploaded'));
      assert.equal(document.querySelector('.bundle-image--cover'), null, 'Aspect ratio alone never authorizes cropping');
      assert.equal(image.alt, 'Gaming set'); assert.equal(image.src, media(name));
    }
    await render(media('promotional-banner'), 'cover');
    assert(document.querySelector('.bundle-image--uploaded.bundle-image--cover'));
    await render(media('square-composition'), 'invalid');
    assert.equal(document.querySelector('.bundle-image--cover'), null);
    await act(async () => document.querySelector('img').dispatchEvent(new dom.window.Event('error')));
    assert(document.querySelector('.bundle-primary .image-fallback'));
    assert.equal(document.querySelector('.bundle-extras'), null);
    await render(media('replacement'));
    assert.equal(document.querySelector('img').src, media('replacement'));
    await render(null);
    assert(document.querySelector('.bundle-image--components'));
    assert.equal(document.querySelectorAll('.bundle-primary img').length, 1);
    assert.equal(document.querySelectorAll('.bundle-extras img').length, 1);
    assert.deepEqual([...document.querySelectorAll('.bundle-image-quantity')].map(node => node.textContent), ['×2', '×3']);
    await render(null, undefined, components.slice(0, 1));
    assert.equal(document.querySelector('.bundle-extras'), null);
    assert(document.querySelector('.bundle-primary img'));
    await t.test('bundle gallery selects API secondary images, deduplicates and handles missing or broken media', async () => {
      const { default: BundleGallery } = await vite.ssrLoadModule('/src/components/product/BundleGallery.jsx');
      const bundle = { id: 9, name: 'Gaming set', image: media('main'), subImages: [{ id: 11, imageUrl: media('side') }, { id: 12, imageUrl: media('main') }, { id: 13, imageUrl: 'javascript:alert(1)' }], components };
      const renderGallery = value => act(async () => root.render(React.createElement(BundleGallery, { bundle: value })));
      await renderGallery(bundle);
      const primary = () => document.querySelector('.bundle-gallery > .bundle-image .bundle-primary img');
      const buttons = () => [...document.querySelectorAll('.bundle-gallery-thumbnail')];
      assert.equal(primary().src, media('main'));
      assert.equal(buttons().length, 2);
      assert.equal(buttons()[0].getAttribute('aria-pressed'), 'true');
      assert.equal(buttons()[1].querySelector('img').src, media('side'));
      await act(async () => { buttons()[1].focus(); buttons()[1].click(); });
      assert.equal(primary().src, media('side'));
      assert.equal(buttons()[1].getAttribute('aria-pressed'), 'true');
      assert(buttons()[1].classList.contains('is-active'));
      assert.equal(buttons()[0].getAttribute('aria-pressed'), 'false');
      assert.equal(document.activeElement, buttons()[1]);
      await act(async () => primary().dispatchEvent(new dom.window.Event('error')));
      assert(document.querySelector('.bundle-gallery > .bundle-image .image-fallback'));
      await act(async () => buttons()[0].click());
      assert.equal(primary().src, media('main'));
      await act(async () => buttons()[1].querySelector('img').dispatchEvent(new dom.window.Event('error')));
      assert(buttons()[1].querySelector('.image-fallback'));
      await renderGallery({ ...bundle, subImages: [] });
      assert.equal(document.querySelector('.bundle-gallery-thumbnails'), null);
      assert.equal(primary().src, media('main'));
      await renderGallery({ ...bundle, subImages: undefined });
      assert.equal(document.querySelector('.bundle-gallery-thumbnails'), null);
      await renderGallery({ ...bundle, image: null, subImages: [{ id: 11, imageUrl: media('side') }] });
      assert.equal(primary().src, media('side'), 'An actual secondary image can be displayed when the main URL is missing');
      await renderGallery({ ...bundle, image: null, subImages: [] });
      assert(document.querySelector('.bundle-image--components'));
      assert.equal(document.querySelector('.bundle-gallery-thumbnails'), null);
    });
    await t.test('Bundle Details renders each actual component image beside its name and quantity, retaining purchase and pricing behavior', async () => {
      const { MemoryRouter, Routes, Route } = await import('react-router');
      const { StoreContext } = await vite.ssrLoadModule('/src/context/StoreContext.js');
      const { PublicCatalogContext } = await vite.ssrLoadModule('/src/context/PublicCatalogContext.js');
      const { default: BundlesPage } = await vite.ssrLoadModule('/src/pages/BundlesPage.jsx');
      const bundle = adaptBundle({ id: 9, name: 'Gaming set', description: 'Saved bundle description', version: 1, categoryId: 1,
        price: 150, individualTotal: 200, savings: 50, availableQuantity: 2, canAddToCart: true, imageUrl: media('main'),
        subImages: [{ id: 11, imageUrl: media('side') }], items: [
          { productId: 1, productName: 'Console', imageUrl: media('console'), quantity: 2, isDeleted: false },
          { productId: 2, productName: 'Controller', imageUrl: null, quantity: 3, isDeleted: false },
        ] });
      let added = 0;
      const store = { getAvailableQuantity: () => 2, addToCart: item => { assert.equal(item, bundle); added++; }, notify: () => {} };
      const catalog = { services: { bundleService: { getBundle: async id => { assert.equal(id, '9'); return bundle; } } }, rememberBundles: () => {} };
      await act(async () => root.render(React.createElement(MemoryRouter, { initialEntries: ['/bundles/9'] },
        React.createElement(StoreContext.Provider, { value: store }, React.createElement(PublicCatalogContext.Provider, { value: catalog },
          React.createElement(Routes, null, React.createElement(Route, { path: '/bundles/:id', element: React.createElement(BundlesPage) })))))));
      await act(async () => { await new Promise(done => setTimeout(done, 25)); });
      const rows = [...document.querySelectorAll('.bundle-detail .bundle-components li')];
      assert.equal(rows.length, 2);
      assert.equal(rows[0].querySelector('.bundle-component-thumbnail img').src, media('console'));
      assert.equal(rows[0].querySelector('a').textContent, 'Console');
      assert.equal(rows[0].querySelector('a').getAttribute('href'), '/product/1');
      assert.equal(rows[0].querySelector('.component-quantity').textContent, '2×');
      assert(rows[1].querySelector('.bundle-component-thumbnail .image-fallback'));
      assert.equal(rows[1].querySelector('a').textContent, 'Controller');
      await act(async () => rows[0].querySelector('img').dispatchEvent(new dom.window.Event('error')));
      assert(rows[0].querySelector('.bundle-component-thumbnail .image-fallback'));
      assert(document.querySelector('.bundle-detail .bundle-gallery-thumbnails'));
      assert.match(document.querySelector('.details-pricing').textContent, /150/);
      assert.equal(document.querySelector('.purchase-button').disabled, false);
      await act(async () => document.querySelector('.purchase-button').click());
      assert.equal(added, 1);
      assert.equal(document.querySelector('.purchase-button').dataset.purchaseState, 'added');
    });
  } finally {
    await act(async () => root.unmount()); await vite.close(); dom.window.close();
    for (const [key, original] of originals) { if (original) Object.defineProperty(globalThis, key, original); else delete globalThis[key]; }
  }
});
