import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const tree = require('postcss').parse(readFileSync(new URL('../src/styles/header-account.css', import.meta.url), 'utf8'));
function value(selector, property, width, reduced = false) {
  let result;
  tree.walkRules(rule => {
    if (!rule.selectors.includes(selector)) return;
    for (let parent = rule.parent; parent; parent = parent.parent) {
      if (parent.type !== 'atrule' || parent.name !== 'media') continue;
      if (parent.params.includes('prefers-reduced-motion') && !reduced) return;
      for (const [, kind, size] of parent.params.matchAll(/(min|max)-width:\s*(\d+)px/g)) {
        if (kind === 'max' ? width > +size : width < +size) return;
      }
    }
    rule.walkDecls(property, declaration => { result = declaration.value; });
  });
  return result;
}

for (const width of [320, 375, 390, 428, 700, 768, 850, 1024, 1440]) {
  test(`header account stays compact with a bounded dropdown at ${width}px`, () => {
    const trigger = '.header-action.header-account-trigger';
    assert.equal(value(trigger, 'display', width), 'flex');
    assert.equal(value(trigger, 'flex-direction', width), 'row');
    assert.equal(value(trigger, 'align-items', width), 'center');
    assert.equal(value('.header-action .header-account-user', 'width', width), '25px');
    assert.equal(value('.header-action .header-account-user', 'height', width), '25px');
    assert.equal(value('.header-action .header-account-user', 'flex-shrink', width), '0');
    assert.equal(value('.header-account-name', 'font-size', width), width <= 1100 ? '10.5px' : '11px');
    assert.equal(value('.header-account-status', 'font-size', width), '9px');
    assert.equal(value('.header-account-status', 'color', width), '#28774b');
    assert.equal(value('.header-account-status', 'align-items', width), 'center');
    assert.equal(value('.header-account-status', 'gap', width), width <= 850 ? '3px' : '4px');
    assert.equal(value('.header-account-status svg', 'color', width), 'inherit');
    assert.equal(value('.header-account-status svg', 'width', width), width <= 700 ? '11px' : '12px');
    assert.equal(value('.header-account-status svg', 'height', width), width <= 700 ? '11px' : '12px');
    assert.equal(value('.header-account-status svg circle', 'fill', width), 'currentColor');
    assert.equal(value('.header-account-status svg circle', 'stroke', width), 'currentColor');
    assert.equal(value('.header-account-status svg path', 'stroke', width), '#ffffff');
    assert.equal(value(trigger, 'max-width', width), width <= 700 ? '112px' : width <= 1100 ? '126px' : '156px');
    assert.equal(value('.header-account-copy', 'min-width', width), '0');
    assert.equal(value('.header-account-name', 'max-width', width), width <= 700 ? '60px' : width <= 850 ? '52px' : width <= 1100 ? '72px' : '96px');
    assert.equal(value('.header-account-name', 'white-space', width), 'nowrap');
    assert.equal(value('.header-account-name', 'text-overflow', width), 'ellipsis');
    assert.equal(value('.header-account-name', 'overflow', width), 'hidden');
    assert.equal(value('.header-account-menu', 'position', width), 'absolute');
    assert.equal(value('.header-account-menu', 'inset-inline-end', width), '0');
    assert.equal(value('.header-account-menu', 'width', width), width <= 700 ? '188px' : '196px');
    assert.equal(value('.header-account-menu', 'max-width', width), 'calc(100vw - 32px)');
    assert.equal(value('.header-account-menu [role="menuitem"]', 'min-height', width), '42px');
    assert.equal(value('.header-account-menu', 'visibility', width), 'hidden');
    assert.equal(value('.header-account-menu.is-open', 'visibility', width), 'visible');
    if (width <= 700) assert.equal(value('.header-action.header-account-guest', 'display', width), 'flex');
  });
}

test('account information precedes the user icon with the chevron last', () => {
  const source = readFileSync(new URL('../src/components/layout/HeaderAccount.jsx', import.meta.url), 'utf8');
  const button = source.slice(source.indexOf('<button type="button" ref={trigger}'), source.indexOf('</button>'));
  assert(button.indexOf('className="header-account-copy"') < button.indexOf('<UserRound className="header-account-user"'));
  assert(button.indexOf('<UserRound className="header-account-user"') < button.indexOf('<ChevronDown'));
  assert.match(button, /<ChevronDown[^>]+\/>\s*$/);
  assert.match(button, /className="header-account-status"><CheckCircle2 aria-hidden="true" \/>Signed in/);
});

test('account controls preserve focus indicators, brand colors and reduced-motion support', () => {
  assert.equal(value('.header-account-name', 'color', 390), 'var(--navy)');
  assert.equal(value('.header-account-menu [role="menuitem"]:hover', 'color', 390), 'var(--coral)');
  assert.equal(value('.header-account-trigger:focus-visible', 'outline', 390), '2px solid var(--navy)');
  assert.equal(value('.header-account-status', 'color', 390), '#28774b');
  assert.equal(value('.header-account-status svg', 'color', 390), 'inherit');
  assert.equal(value('.header-account-menu', 'transition', 390, true), 'none');
  assert.equal(value('.header-account-menu', 'transform', 390, true), 'none');
  assert.equal(value('.header-action .header-account-chevron', 'transition', 390, true), 'none');
});
