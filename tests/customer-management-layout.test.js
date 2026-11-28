import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), tree = require('postcss').parse(readFileSync(new URL('../src/styles/dashboard/customers.css', import.meta.url), 'utf8'));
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
  }); return result;
}
for (const width of [320,375,390,428,768,1024,1440]) test(`Customers table, contact details and controls contain overflow at ${width}px`, () => {
  assert.equal(value('.customers-management', 'min-width', width), '0'); assert.equal(value('.customers-panel', 'min-width', width), '0');
  assert.equal(value('.customers-table-scroll', 'max-width', width), '100%'); assert.equal(value('.customers-table-scroll', 'overflow-x', width), 'auto');
  assert.equal(value('.customers-filters', 'flex-wrap', width), 'wrap'); assert.equal(value('.customers-actions', 'flex-wrap', width), 'wrap'); assert.equal(value('.customers-pagination', 'flex-wrap', width), 'wrap');
  assert.equal(value('.customers-fields', 'grid-template-columns', width), width <= 428 ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))'); assert.equal(value('.customers-details', 'overflow-wrap', width), 'anywhere');
});
test('Customers styles preserve approved colors, focus, reduced motion and isolation from earlier sections', () => {
  assert.equal(value('.customers-button', 'background', 1440), '#101F49'); assert.equal(value('.customers-button:hover:not(:disabled)', 'background', 1440), '#102653'); assert.equal(value('.customers-button:hover:not(:disabled)', 'border-color', 1440), '#EE4C67');
  assert.equal(value('.customers-details :focus-visible', 'outline', 390), '3px solid #EE4C67'); assert.equal(value('.customers-button', 'transition', 390, true), 'none');
  tree.walkRules(rule => assert(rule.selectors.every(selector => /^\.customers?-/.test(selector)), 'Only customer selectors may change'));
});
