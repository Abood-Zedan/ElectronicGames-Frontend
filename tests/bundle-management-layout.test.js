import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), tree = require('postcss').parse(readFileSync(new URL('../src/styles/dashboard/bundle-management.css', import.meta.url), 'utf8'));
function value(selector, property, width, reduced = false) {
  let result; tree.walkRules(rule => { if (!rule.selectors.includes(selector)) return;
    for (let parent = rule.parent; parent; parent = parent.parent) { if (parent.type !== 'atrule' || parent.name !== 'media') continue; if (parent.params.includes('prefers-reduced-motion') && !reduced) return; for (const [,kind,size] of parent.params.matchAll(/(min|max)-width:\s*(\d+)px/g)) if (kind === 'max' ? width > +size : width < +size) return; }
    rule.walkDecls(property, declaration => { result = declaration.value; }); }); return result;
}
for (const width of [320,375,390,428,768,1024,1440]) test(`Bundle management contains tables, images and component fields at ${width}px`, () => {
  assert.equal(value('.bundle-management', 'min-width', width), '0'); assert.equal(value('.bundle-management-panel','min-width',width),'0'); assert.equal(value('.bundle-management-table-scroll','overflow-x',width),'auto'); assert.equal(value('.bundle-management-table-scroll','max-width',width),'100%');
  assert.equal(value('.bundle-management-form fieldset','min-width',width),'0'); assert.equal(value('.bundle-component-row','grid-template-columns',width), width<=428 ? 'minmax(0, 1fr)' : 'minmax(0, 2fr) minmax(0, 1fr) auto'); assert.equal(value('.managed-bundle-image','object-fit',width),'contain'); assert.equal(value('.bundle-management-gallery','flex-wrap',width),'wrap');
});
test('bundle styles preserve palette, focus, reduced motion and strict section scope', () => {
  assert.equal(value('.bundle-management-button','background',1440),'#101F49'); assert.equal(value('.bundle-management-button:hover:not(:disabled)','background',1440),'#102653'); assert.equal(value('.bundle-management-button:hover:not(:disabled)','border-color',1440),'#EE4C67'); assert.equal(value('.bundle-management-form :focus-visible','outline',390),'3px solid #EE4C67'); assert.equal(value('.bundle-management-button','transition',390,true),'none');
  tree.walkRules(rule => assert(rule.selectors.every(selector => /^\.(?:bundle-management|bundle-component|managed-bundle)/.test(selector))));
});
