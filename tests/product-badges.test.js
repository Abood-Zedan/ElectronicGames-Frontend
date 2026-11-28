import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { productBadges, productCreationDate } from '../src/utils/productBadges.js';
import { adaptProduct } from '../src/adapters/productAdapter.js';

const now = Date.parse('2026-11-24T12:00:00Z');
const product = { id: 9, price: 90, originalPrice: 100, discountPercent: 10, condition: 1 };
const labels = (value, options = {}) => productBadges(value, { now, ...options }).promotional.map(badge => badge.label);
test('Trending and Best Seller badges require explicit membership, not arbitrary flags or IDs', () => {
  assert.deepEqual(labels({ ...product, trending: true, bestSeller: true, offer: true }), ['DISCOUNT 10%']);
  assert.deepEqual(labels(product, { trendingIds: new Set([9]), bestSellerIds: new Set([9]) }), ['TRENDING', 'BEST SELLER', 'DISCOUNT 10%']);
  assert.deepEqual(labels(product, { trendingIds: new Set([8]), bestSellerIds: new Set([8]) }), ['DISCOUNT 10%']);
  assert.deepEqual(labels(product, { trendingIds: new Set(['9']) }), ['DISCOUNT 10%']);
});
test('JUST ARRIVED uses a rolling 14-day window, including its exact boundary and excluding future timestamps', () => {
  for (const date of ['2026-11-24T12:00:00Z', '2026-11-20T10:00:00Z', '2026-11-10T12:00:00Z']) assert(labels({ ...product, arrivedAt: date }).includes('JUST ARRIVED'));
  for (const date of ['2026-11-10T11:59:59.999Z', '2026-11-25T12:00:00Z']) assert(!labels({ ...product, arrivedAt: date }).includes('JUST ARRIVED'));
});
test('creation timestamps normalize UTC, SQL dates and explicit timezone offsets consistently', () => {
  for (const value of ['2026-11-10T12:00:00Z', '2026-11-10T12:00:00', '2026-11-10T14:00:00+02:00', '2026-11-10T07:00:00-05:00']) {
    assert.equal(productCreationDate(value), '2026-11-10T12:00:00.000Z');
    assert(labels({ ...product, arrivedAt: value }).includes('JUST ARRIVED'));
  }
  assert.equal(productCreationDate('2024-02-29T10:00:00.1234567Z'), '2024-02-29T10:00:00.123Z');
});
test('missing, invalid and impossible calendar timestamps never produce freshness', () => {
  for (const value of [undefined, null, '', 1, 'yesterday', '2026-11-24', '2026-02-29T12:00:00Z', '2026-11-31T12:00:00Z', '2026-00-01T12:00:00Z', '2026-11-24T24:00:00Z', '2026-11-24T12:00:00+25:00']) {
    assert.equal(productCreationDate(value), null, String(value));
    assert(!labels({ ...product, arrivedAt: value }).includes('JUST ARRIVED'));
  }
});
test('adapter maps only the actual createdAt field, keeps missing dates null and maps exact Backend condition enums', () => {
  const dto = { id: 9, name: 'Console', description: 'Console details', price: 100, discount: 10, quantity: 2, condition: 1 };
  assert.equal(adaptProduct({ ...dto, createdAt: '2026-11-24T14:00:00+02:00' }).arrivedAt, '2026-11-24T12:00:00.000Z');
  assert.equal(adaptProduct({ ...dto, createdAt: 'invalid' }).arrivedAt, null);
  assert.equal(adaptProduct({ ...dto, arrivalDate: '2026-11-24T12:00:00Z' }).arrivedAt, null);
  for (const [condition, label] of [[1, 'NEW'], [2, 'USED']]) {
    const adapted = adaptProduct({ ...dto, condition });
    assert.equal(adapted.condition, condition); assert.equal(productBadges(adapted).condition.label, label);
  }
  for (const condition of [undefined, null, 0, 3, 'New', '1', 'Used']) {
    assert.equal(adaptProduct({ ...dto, condition }).condition, null);
    assert.equal(productBadges({ ...product, condition }).condition, null);
  }
});
test('discount badges retain actual fractional percentages and require a genuine valid reduction', () => {
  assert.deepEqual(labels({ ...product, discountPercent: 12.5 }), ['DISCOUNT 12.5%']);
  assert.deepEqual(labels({ ...product, discountPercent: 100, price: 0 }), ['DISCOUNT 100%']);
  for (const discountPercent of [0, -1, 101, NaN, Infinity, null, '10']) assert.deepEqual(labels({ ...product, discountPercent }), []);
  for (const values of [{ price: 100 }, { price: 110 }, { price: -1 }, { originalPrice: NaN }]) assert.deepEqual(labels({ ...product, ...values }), []);
});
test('all applicable badges coexist and unsupported membership defaults to absent', () => {
  const badges = productBadges({ ...product, condition: 2, arrivedAt: '2026-11-20T12:00:00Z' }, { now, trendingIds: new Set([9]) });
  assert.deepEqual(badges.promotional.map(badge => badge.label), ['TRENDING', 'JUST ARRIVED', 'DISCOUNT 10%']);
  assert.equal(badges.condition.label, 'USED');
  const card = readFileSync(new URL('../src/components/product/ProductCard.jsx', import.meta.url), 'utf8');
  assert(!card.includes('TOP PICK')); assert(!card.includes('JUST LANDED')); assert(!card.includes('isNew'));
});

const require = createRequire(import.meta.url);
const css = require('postcss').parse(readFileSync(new URL('../src/styles/product-badges.css', import.meta.url), 'utf8'));
for (const width of [320, 375, 390, 428, 768, 1024, 1440]) test(`badge wrapping reserves wishlist space and preserves image/card sizing at ${width}px`, () => {
  function style(selector, property) {
    let value;
    css.walkRules(rule => {
      if (!rule.selectors.includes(selector)) return;
      if (rule.parent.type === 'atrule' && width > Number(/max-width:\s*(\d+)px/.exec(rule.parent.params)?.[1])) return;
      rule.walkDecls(property, declaration => { value = declaration.value; });
    });
    return value;
  }
  const right = Number.parseFloat(style('.product-badges-overlay', 'right'));
  assert(right > (width <= 428 ? 1 + 32 : 5 + 35), 'Badge group ends before the wishlist hit area');
  assert.equal(style('.product-badges', 'flex-wrap'), 'wrap');
  assert.equal(style('.product-badges', 'pointer-events'), 'none');
  assert.equal(style('.product-badge', 'max-width'), '100%');
  assert.equal(style('.product-badge', 'overflow-wrap'), 'anywhere');
  assert.equal(style('.product-badges-overlay', 'position'), 'absolute');
  assert.equal(style('.product-badge', 'position'), undefined, 'Badges participate in wrapping instead of overlapping each other');
  assert.equal(style('.product-badge--discount', 'font-size'), '13px');
  assert.equal(style('.product-image-wrap', 'height'), undefined, 'Badge stylesheet does not resize product images');
});
