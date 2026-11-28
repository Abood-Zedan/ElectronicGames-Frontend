import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const tree = require('postcss').parse(readFileSync(new URL('../src/styles/dashboard/overview.css', import.meta.url), 'utf8'));
function value(selector, property, width, reduced = false) {
  let result;
  tree.walkRules(rule => {
    if (!rule.selectors.includes(selector)) return;
    for (let parent = rule.parent; parent; parent = parent.parent) {
      if (parent.type !== 'atrule' || parent.name !== 'media') continue;
      if (parent.params.includes('prefers-reduced-motion') && !reduced) return;
      for (const [, size] of parent.params.matchAll(/max-width:\s*(\d+)px/g)) if (width > +size) return;
    }
    rule.walkDecls(property, declaration => { result = declaration.value; });
  });
  return result;
}

for (const width of [320, 375, 390, 428, 768, 1024, 1440]) {
  test(`Overview cards and table stay bounded at ${width}px`, () => {
    assert.equal(value('.overview-stat-grid', 'grid-template-columns', width), width <= 370 ? 'minmax(0, 1fr)' : width <= 1200 ? 'repeat(2, minmax(0, 1fr))' : 'repeat(4, minmax(0, 1fr))');
    assert.equal(value('.overview-detail-grid', 'grid-template-columns', width), width <= 1200 ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))');
    assert.equal(value('.overview-panel', 'min-width', width), '0');
    assert.equal(value('.overview-stat', 'min-width', width), '0');
    assert.equal(value('.overview-table-scroll', 'max-width', width), '100%');
    assert.equal(value('.overview-table-scroll', 'overflow-x', width), 'auto');
    assert.equal(value('.overview-orders-table', 'width', width), '100%');
    assert.equal(value('.overview-shortcuts a', 'min-height', width), '44px');
    assert.equal(value('.overview-order-metric strong', 'overflow-wrap', width), 'anywhere');
  });
}

test('Overview styles are scoped, accessible and use approved brand colors', () => {
  tree.walkRules(rule => assert(rule.selectors.every(selector => selector.startsWith('.overview-') || selector.startsWith('.dashboard-overview'))));
  assert.equal(value('.overview-panel', 'color', 390), '#101f49');
  assert.equal(value('.overview-bar > span', 'background', 390), '#102653');
  assert.equal(value('.overview-bar > span.is-coral', 'background', 390), '#ee4c67');
  assert.equal(value('.overview-badge.is-attention', 'border-color', 390), '#ee4c67');
  assert.equal(value('.overview-badge', 'color', 390), '#101f49');
  assert.equal(value('.overview-table-scroll:focus-visible', 'outline', 390), '2px solid #101f49');
  assert.equal(value('.overview-shortcuts a', 'transition', 390, true), 'none');
});
