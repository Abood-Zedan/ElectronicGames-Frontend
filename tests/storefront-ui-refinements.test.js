import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { productBadges } from '../src/utils/productBadges.js';

const require = createRequire(import.meta.url);
const css = require('postcss');
const sheets = ['storefront', 'product-badges', 'checkout'].map(name => css.parse(readFileSync(new URL(`../src/styles/${name}.css`, import.meta.url), 'utf8')));
test('COMING SOON requires a real zero quantity, preserves other promotions and never invents a restock date', () => {
  const product = { id: 9, stockQuantity: 0, condition: 2, discountPercent: 10, originalPrice: 100, price: 90 };
  assert.deepEqual(productBadges(product, { trendingIds: new Set([9]) }).promotional.map(badge => badge.label), ['COMING SOON', 'TRENDING', 'DISCOUNT 10%']);
  for (const stockQuantity of [undefined, null, '0', -1, 1, NaN]) assert(!productBadges({ ...product, stockQuantity }).promotional.some(badge => badge.kind === 'coming-soon'));
});
for (const width of [320, 375, 390, 428, 768, 1024, 1440]) test(`stock indicators, cart actions and checkout confirmation remain aligned at ${width}px`, () => {
  function style(selector, property) {
    let value;
    for (const sheet of sheets) sheet.walkRules(rule => {
      if (!rule.selectors.includes(selector)) return;
      for (let parent = rule.parent; parent; parent = parent.parent) {
        if (parent.type !== 'atrule' || parent.name !== 'media') continue;
        if ([...parent.params.matchAll(/(max|min)-width:\s*(\d+)px/g)].some(([, kind, size]) => kind === 'max' ? width > +size : width < +size)) return;
      }
      rule.walkDecls(property, declaration => { value = declaration.value; });
    });
    return value;
  }
  assert.equal(style('.product-stock-label', 'font-size'), '12px');
  assert.equal(style('.product-stock-label', 'align-items'), 'center');
  assert.equal(style('.product-stock-label', 'gap'), '7px');
  assert.equal(style('.product-stock .stock-dot', 'width'), '7px');
  assert.equal(style('.product-stock .stock-dot', 'background'), '#166534');
  assert.equal(style('.product-badge--coming-soon', 'background'), '#ee4c67');
  assert.equal(style('.product-badge--coming-soon', 'color'), '#fff');
  assert.equal(style('.cart-summary > .button', 'display'), 'flex');
  assert.equal(style('.cart-summary > .button', 'justify-content'), 'center');
  assert.equal(style('.cart-summary > .button', 'align-items'), 'center');
  assert.equal(style('.cart-summary > .button', 'gap'), '8px');
  assert.equal(style('.cart-summary > .button', 'white-space'), 'nowrap');
  assert.equal(style('.cart-summary > .button + a', 'margin-top'), '20px');
  assert.equal(style('.cart-summary > a', 'text-align'), 'center');
  assert.equal(style('.checkout-dialog-actions', 'flex-wrap'), 'wrap');
  assert.equal(style('.checkout-dialog-actions .button', 'min-height'), '44px');
  assert.equal(style('.checkout-order-dialog', 'overflow-wrap'), 'anywhere');
  assert.equal(style('.checkout-order-dialog :focus-visible', 'outline'), '3px solid #ee4c67');
});
