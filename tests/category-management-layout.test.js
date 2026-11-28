import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const tree=require('postcss').parse(readFileSync(new URL('../src/styles/dashboard/categories.css',import.meta.url),'utf8'));
function value(selector,property,width,reduced=false){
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
  test(`Categories layout stays bounded at ${width}px`,()=>{
    assert.equal(value('.categories-management','min-width',width),'0');
    assert.equal(value('.categories-panel','min-width',width),'0');
    assert.equal(value('.categories-table-scroll','max-width',width),'100%');
    assert.equal(value('.categories-table-scroll','overflow-x',width),'auto');
    assert.equal(value('.categories-heading-actions','flex-wrap',width),'wrap');
    assert.equal(value('.categories-search','max-width',width),width<=768?'100%':'430px');
    assert.equal(value('.categories-form fieldset','min-width',width),'0');
    assert.equal(value('.managed-category-icon','object-fit',width),'contain');
    assert.equal(value('.category-selected-icon > span','max-width',width),'100%');
  });
}
test('category styles preserve readable brand colors, focus, reduced motion and scope',()=>{
  assert.equal(value('.categories-button','background',1440),'#101f49');
  assert.equal(value('.categories-button:hover:not(:disabled)','background',1440),'#102653');
  assert.equal(value('.categories-button:hover:not(:disabled)','border-color',1440),'#ee4c67');
  assert.equal(value('.categories-button','transition',390,true),'none');
  assert.equal(value('.categories-form :is(button, input):focus-visible','outline',390),'2px solid #101f49');
  tree.walkRules(rule=>assert(rule.selectors.every(selector=>/^\.(?:categories-|category-|managed-category)/.test(selector)),'Category styles cannot affect Products Management or storefront styling'));
});
