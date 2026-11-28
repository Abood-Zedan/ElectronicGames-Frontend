import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const tree = require('postcss').parse(readFileSync(new URL('../src/styles/auth.css', import.meta.url), 'utf8'));
function value(selector, property, width) {
  let result;
  tree.walkRules(rule => {
    if (!rule.selectors.includes(selector)) return;
    for (let parent = rule.parent; parent; parent = parent.parent) {
      if (parent.type === 'atrule' && parent.name === 'media' && parent.params.includes('max-width: 600px') && width > 600) return;
    }
    rule.walkDecls(property, declaration => { result = declaration.value; });
  });
  return result;
}
for (const width of [320, 375, 390, 428, 768, 1024, 1440]) {
  test(`authentication layout constraints at ${width}px`, () => {
    assert.equal(value('.auth-card', 'width', width), 'min(100%, 480px)');
    assert.equal(value('.auth-input-wrap input', 'width', width), '100%');
    assert.equal(value('.auth-input-wrap input', 'min-width', width), '0');
    assert.equal(value('.auth-card fieldset', 'min-width', width), '0');
    assert.equal(value('.auth-card', 'overflow-wrap', width), 'anywhere');
    assert.equal(value('.auth-submit', 'width', width), '100%');
    assert.equal(value('.auth-card', 'padding', width), width <= 600 ? '24px 20px' : '36px');
    assert.equal(value('.auth-card', 'margin-inline', width), 'auto');
    assert.equal(value('.auth-password-toggle', 'inset-inline-end', width), '3px');
    assert.equal(value('.auth-phone-input', 'grid-template-columns', width), '88px minmax(0, 1fr)');
    assert.equal(value('.auth-phone-input', 'gap', width), '8px');
    assert.equal(value('.auth-phone-input', 'direction', width), 'ltr');
    assert.equal(value('.auth-phone-input select', 'height', width), value('.auth-input-wrap input', 'height', width));
    assert.equal(value('.auth-phone-input select', 'min-width', width), '0');
    assert.equal(value('.auth-phone-input select', 'font-size', width), '16px');
    assert.equal(value('.auth-phone-input select', 'border-radius', width), value('.auth-input-wrap input', 'border-radius', width));
  });
}
test('authentication styling keeps brand variables, readable inputs and reduced-motion support', () => {
  assert.equal(value('.auth-card h1', 'color', 390), 'var(--navy)');
  assert.equal(value('.auth-input-wrap input', 'font-size', 390), '16px');
  let reduced = false;
  tree.walkAtRules('media', rule => { if (rule.params === '(prefers-reduced-motion: reduce)') reduced = rule.toString().includes('transition: none'); });
  assert.equal(reduced, true);
});
