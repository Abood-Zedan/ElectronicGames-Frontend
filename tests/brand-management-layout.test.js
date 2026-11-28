import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url),tree=require('postcss').parse(readFileSync(new URL('../src/styles/dashboard/brands.css',import.meta.url),'utf8'));
function value(selector,property,width,reduced=false){
  let result;tree.walkRules(rule=>{
    if(!rule.selectors.includes(selector))return;
    for(let parent=rule.parent;parent;parent=parent.parent){
      if(parent.type!=='atrule'||parent.name!=='media')continue;
      if(parent.params.includes('prefers-reduced-motion')&&!reduced)return;
      for(const [,kind,size]of parent.params.matchAll(/(min|max)-width:\s*(\d+)px/g))if(kind==='max'?width>+size:width<+size)return;
    }
    rule.walkDecls(property,declaration=>{result=declaration.value;});
  });return result;
}
for(const width of [320,375,390,428,768,1024,1440]){
  test(`Brands table, filters and form stay bounded at ${width}px`,()=>{
    assert.equal(value('.brands-management','min-width',width),'0');assert.equal(value('.brands-panel','min-width',width),'0');
    assert.equal(value('.brands-table-scroll','max-width',width),'100%');assert.equal(value('.brands-table-scroll','overflow-x',width),'auto');
    assert.equal(value('.brands-filters','grid-template-columns',width),width<=768?'minmax(0, 1fr)':'minmax(0, 2fr) repeat(2, minmax(0, 1fr))');
    assert.equal(value('.brands-heading-actions','flex-wrap',width),'wrap');assert.equal(value('.brands-form fieldset','min-width',width),'0');
    assert.equal(value('.managed-brand-logo','object-fit',width),'contain');assert.equal(value('.brand-selected-logo > span','max-width',width),'100%');
    assert.equal(value('.brands-form .brand-category-choices','overflow-y',width),'auto');
  });
}
test('Brands styles keep readable approved colors, focus, reduced motion and strict scope',()=>{
  assert.equal(value('.brand-logo-fallback','background',1440),undefined,'Never override the existing storefront fallback class');
  assert.equal(value('.managed-brand-logo-fallback','background',1440),'#f5f6f8');
  assert.equal(value('.brands-button','background',1440),'#101f49');assert.equal(value('.brands-button:hover:not(:disabled)','background',1440),'#102653');assert.equal(value('.brands-button:hover:not(:disabled)','border-color',1440),'#ee4c67');
  assert.equal(value('.brands-button','transition',390,true),'none');assert.equal(value('.brands-form :is(button, input):focus-visible','outline',390),'2px solid #101f49');
  tree.walkRules(rule=>assert(rule.selectors.every(selector=>/^\.(?:brands-|brand-|managed-brand)/.test(selector)),'Brand styles must not change completed Dashboard or storefront styles'));
});
