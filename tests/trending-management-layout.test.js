import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const tree=createRequire(import.meta.url)('postcss').parse(readFileSync(new URL('../src/styles/dashboard/trending-management.css',import.meta.url),'utf8'));
function value(selector,property,width,reduced=false){let result;tree.walkRules(rule=>{if(!rule.selectors.includes(selector))return;for(let parent=rule.parent;parent;parent=parent.parent){if(parent.type!=='atrule'||parent.name!=='media')continue;if(parent.params.includes('prefers-reduced-motion')&&!reduced)return;for(const[,kind,size]of parent.params.matchAll(/(min|max)-width:\s*(\d+)px/g))if(kind==='max'?width>+size:width<+size)return;}rule.walkDecls(property,d=>{result=d.value;});});return result;}
for(const width of [320,375,390,428,768,1024,1440])test(`Trending Offers management contains table and selectors at ${width}px`,()=>{
  assert.equal(value('.trending-management','min-width',width),'0');assert.equal(value('.trending-management-panel','min-width',width),'0');assert.equal(value('.trending-management-table-scroll','max-width',width),'100%');assert.equal(value('.trending-management-table-scroll','overflow-x',width),'auto');assert.equal(value('.trending-product-image','object-fit',width),'contain');assert.equal(value('.trending-product-image','flex-shrink',width),'0');assert.equal(value('.trending-management-form fieldset','min-width',width),'0');assert.equal(value('.trending-heading-actions','flex-wrap',width),'wrap');assert.equal(value('.trending-management-search','max-width',width),width<=768?'100%':'430px');assert.equal(value('.trending-selected-product','flex-wrap',width),width<=480?'wrap':undefined);
});
test('Trending styles retain approved palette, focus, reduced motion and scope',()=>{
  assert.equal(value('.trending-management-button','background',1440),'#101f49');assert.equal(value('.trending-management-button:hover:not(:disabled)','border-color',1440),'#ee4c67');assert.equal(value('.trending-management-button','transition',1440,true),'none');let focus=false;tree.walkRules(rule=>{if(rule.selector.includes(':focus-visible'))focus=true;assert(rule.selectors.every(selector=>selector.startsWith('.trending-')));});assert(focus);
});
