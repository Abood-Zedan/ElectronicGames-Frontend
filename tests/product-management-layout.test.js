import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const tree = require('postcss').parse(readFileSync(new URL('../src/styles/dashboard/products.css', import.meta.url), 'utf8'));
function value(selector, property, width, reduced=false) {
  let result;
  tree.walkRules(rule=>{
    if(!rule.selectors.includes(selector))return;
    for(let parent=rule.parent;parent;parent=parent.parent){
      if(parent.type!=='atrule'||parent.name!=='media')continue;
      if(parent.params.includes('prefers-reduced-motion')&&!reduced)return;
      for(const [,kind,size]of parent.params.matchAll(/(min|max)-width:\s*(\d+)px/g))if(kind==='max'?width>+size:width<+size)return;
    }
    rule.walkDecls(property,declaration=>{result=declaration.value;});
  });
  return result;
}
for(const width of [320,375,390,428,768,1024,1440]){
  test(`Products table and form stay bounded at ${width}px`,()=>{
    assert.equal(value('.products-management','min-width',width),'0');
    assert.equal(value('.products-panel','min-width',width),'0');
    assert.equal(value('.products-table-scroll','max-width',width),'100%');
    assert.equal(value('.products-table-scroll','overflow-x',width),'auto');
    assert.equal(value('.products-filter-bar','grid-template-columns',width),width<=768?'minmax(0, 1fr)':'minmax(0, 2fr) repeat(2, minmax(0, 1fr))');
    assert.equal(value('.products-form-grid','grid-template-columns',width),width<=480?'minmax(0, 1fr)':'repeat(2, minmax(0, 1fr))');
    assert.equal(value('.products-dialog','width',width),'min(720px, calc(100% - 32px))');
    assert.equal(value('.products-dialog','overflow-y',width),'auto');
    assert.equal(value('.products-table img','object-fit',width),'contain');
    assert.equal(value('.products-sub-image-picker','min-width',width),'0');
    assert.equal(value('.products-selected-sub-image','max-width',width),'100%');
    assert.equal(value('.products-selected-sub-image img','object-fit',width),'contain');
  });
}
test('Products styles keep focus, reduced-motion support and approved palette scoped',()=>{
  assert.equal(value('.products-button','background',1440),'#101f49');
  assert.equal(value('.products-button:hover:not(:disabled)','background',1440),'#ee4c67');
  assert.equal(value('.products-button','transition',1440,true),'none');
  assert.equal(value('.products-dialog :is(button, input, select, textarea):focus-visible','outline',390),'2px solid #101f49');
  tree.walkRules(rule=>assert(rule.selectors.every(selector=>selector.startsWith('.products-')||selector.startsWith('.managed-product-details')),'Styles must not affect storefront elements'));
});
