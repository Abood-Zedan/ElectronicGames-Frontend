import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { orderStatuses } from '../src/adapters/dashboardOverviewAdapter.js';
import { paymentStatuses } from '../src/adapters/adminOrderAdapter.js';
const require = createRequire(import.meta.url), tree = require('postcss').parse(readFileSync(new URL('../src/styles/dashboard/orders.css', import.meta.url), 'utf8'));
function value(selector, property, width, reduced = false) {
  let result;
  tree.walkRules(rule => {
    if (!rule.selectors.includes(selector)) return;
    for (let parent = rule.parent; parent; parent = parent.parent) {
      if (parent.type !== 'atrule' || parent.name !== 'media') continue;
      if (parent.params.includes('prefers-reduced-motion') && !reduced) return;
      for (const [,kind,size] of parent.params.matchAll(/(min|max)-width:\s*(\d+)px/g)) if (kind === 'max' ? width > +size : width < +size) return;
    }
    rule.walkDecls(property, declaration => { result = declaration.value; });
  });
  return result;
}
for (const width of [320, 375, 390, 428, 768, 1024, 1440]) test(`Order table, filters and details contain overflow at ${width}px`, () => {
  assert.equal(value('.orders-management', 'min-width', width), '0'); assert.equal(value('.orders-panel', 'min-width', width), '0');
  assert.equal(value('.orders-table-scroll', 'overflow-x', width), 'auto'); assert.equal(value('.orders-table-scroll', 'max-width', width), '100%');
  assert.equal(value('.orders-filters', 'flex-wrap', width), 'wrap'); assert.equal(value('.orders-actions', 'flex-wrap', width), 'wrap');
  assert.equal(value('.orders-fields', 'grid-template-columns', width), width <= 428 ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))');
  assert.equal(value('.orders-details', 'overflow-wrap', width), 'anywhere'); assert.equal(value('.orders-snapshot-image', 'object-fit', width), 'contain');
});
test('Orders styles preserve the approved palette, scope, keyboard focus and reduced motion', () => {
  assert.equal(value('.orders-button', 'background', 1440), '#101F49'); assert.equal(value('.orders-button:hover:not(:disabled)', 'background', 1440), '#102653'); assert.equal(value('.orders-button:hover:not(:disabled)', 'border-color', 1440), '#EE4C67');
  assert.equal(value('.orders-details :focus-visible', 'outline', 390), '3px solid #EE4C67'); assert.equal(value('.orders-button', 'transition', 390, true), 'none');
  tree.walkRules(rule => assert(rule.selectors.every(selector => selector.startsWith('.orders-'))));
});

const tones = { Pending: 'amber', Approved: 'blue', Shipped: 'purple', Delivered: 'green', Canceled: 'red', Paid: 'green', Failed: 'red', Refunded: 'purple' };
const luminance = hex => {
  const channels = hex.slice(1).match(/../g).map(channel => parseInt(channel, 16) / 255)
    .map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return channels.reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
};
for (const status of new Set([...orderStatuses, ...paymentStatuses])) test(`${status} has a readable semantic badge at all supported dashboard widths`, () => {
  const selector = '.orders-status--' + tones[status];
  assert(tones[status], 'Every actual API status must have an explicit semantic color');
  for (const width of [320, 375, 390, 428, 768, 1024, 1440]) {
    const background = value(selector, '--order-status-bg', width);
    const foreground = value(selector, '--order-status-text', width);
    const border = value(selector, '--order-status-border', width);
    assert.match(background, /^#[0-9A-F]{6}$/);
    assert.match(foreground, /^#[0-9A-F]{6}$/);
    assert.match(border, /^#[0-9A-F]{6}$/);
    assert(luminance(background) > 0.85, 'Badge backgrounds stay light');
    assert((luminance(background) + 0.05) / (luminance(foreground) + 0.05) >= 4.5, `${status} text must meet AA contrast`);
    assert.equal(value('.orders-status', 'padding', width), '5px 9px');
    assert.equal(value('.orders-status', 'font-size', width), '12px');
    assert.equal(value('.orders-status', 'font-weight', width), '600');
    assert.equal(value('.orders-status', 'box-shadow', width), 'inset 0 0 0 1px var(--order-status-border, #dde0e5)');
  }
});

test('each order status and each payment status has a distinct semantic color', () => {
  for (const statuses of [orderStatuses, paymentStatuses]) {
    assert.equal(new Set(statuses.map(status => value('.orders-status--' + tones[status], '--order-status-bg', 1440))).size, statuses.length);
  }
});
