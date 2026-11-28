import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dashboardNavigation } from '../src/config/dashboardNavigation.js';

const require = createRequire(import.meta.url);
const tree = require('postcss').parse(readFileSync(new URL('../src/styles/dashboard/dashboard.css', import.meta.url), 'utf8'));
function value(selector, property, width, reduced = false) {
  let result;
  tree.walkRules(rule => {
    if (!rule.selectors.includes(selector)) return;
    for (let parent = rule.parent; parent; parent = parent.parent) {
      if (parent.type === 'atrule' && parent.name === 'keyframes') return;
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

test('role navigation contains only approved Phase 1 routes and isolates Admin Management', () => {
  const common = ['', 'products', 'categories', 'brands', 'orders', 'customers', 'banners', 'trending-offers', 'bundles'];
  assert.equal(dashboardNavigation.Admin.base, '/admin');
  assert.equal(dashboardNavigation.SuperAdmin.base, '/superadmin');
  assert.deepEqual(dashboardNavigation.Admin.sections.map(section => section.path), common);
  assert.deepEqual(dashboardNavigation.SuperAdmin.sections.map(section => section.path), [...common, 'admin-management']);
  for (const config of Object.values(dashboardNavigation)) {
    assert.equal(new Set(config.sections.map(section => section.path)).size, config.sections.length);
    assert(config.sections.every(section => section.label && section.icon));
  }
});

for (const width of [320, 375, 390, 428, 768, 900, 1024, 1440]) {
  test(`Dashboard responsive constraints at ${width}px`, () => {
    assert.equal(value('.dashboard-sidebar', 'position', width), 'fixed');
    assert.equal(value('.dashboard-sidebar', 'display', width), width <= 900 ? 'none' : 'flex');
    assert.equal(value('.dashboard-sidebar', 'overflow-y', width), 'auto');
    assert.equal(value('.dashboard-workspace', 'margin-left', width), width <= 900 ? '0' : 'var(--dashboard-sidebar-width)');
    assert.equal(value('.dashboard-workspace', 'min-width', width), '0');
    assert.equal(value('.dashboard-main', 'width', width), '100%');
    assert.equal(value('.dashboard-main', 'min-width', width), '0');
    assert.equal(value('.dashboard-header', 'position', width), 'sticky');
    assert.equal(value('.dashboard-header', 'flex-wrap', width), width <= 600 ? 'wrap' : undefined);
    assert.equal(value('.dashboard-account-copy > span', 'overflow', width), 'hidden');
    assert.equal(value('.dashboard-account-copy > span', 'text-overflow', width), 'ellipsis');
    assert.equal(value('.dashboard-mobile-toggle', 'display', width), width <= 900 ? 'grid' : 'none');
    assert.equal(value('.dashboard-mobile-sidebar', 'width', width), 'min(280px, calc(100vw - 40px))');
    assert.equal(value('.dashboard-mobile-sidebar', 'overflow-y', width), 'auto');
    assert(+value('.dashboard-mobile-sidebar', 'z-index', width) > +value('.dashboard-header', 'z-index', width));
  });
}

test('Dashboard styles stay scoped and preserve palette, focus and reduced-motion support', () => {
  tree.walkRules(rule => {
    if (rule.parent.type === 'atrule' && rule.parent.name === 'keyframes') return;
    assert(rule.selectors.every(selector => selector.startsWith('.dashboard-')), 'Styles must not alter public components');
  });
  assert.equal(value('.dashboard-sidebar', 'background', 1440), '#101f49');
  assert.equal(value('.dashboard-nav-item.is-active', 'background', 1440), '#102653');
  assert.equal(value('.dashboard-nav-item.is-active', 'border-left-color', 1440), '#ee4c67');
  assert.equal(value('.dashboard-shell', 'background', 390), '#f5f6f8');
  assert.equal(value('.dashboard-shell :is(a, button):focus-visible', 'outline', 390), '2px solid #ee4c67');
  assert.equal(value('.dashboard-mobile-sidebar', 'animation', 390, true), 'none');
  assert.equal(value('.dashboard-nav-item', 'transition', 390, true), 'none');
});
