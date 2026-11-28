import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createApiClient } from '../src/api/apiClient.js';
import { createAdminCategoryService } from '../src/services/adminCategoryService.js';
import { validateCategoryDraft, validateCategoryIcon, categoryErrorMessage } from '../src/utils/categoryManagement.js';

const baseUrl='https://categories.fixture.test';
const png=()=>new File([new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0])],'icon.png',{type:'image/png'});
const svg=value=>new File([value],'icon.svg',{type:'image/svg+xml'});
const safeSvg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#EE4C67" d="M0 0h12v12z"/></svg>';
const dto={id:2,name:'Accessories',iconUrl:`${baseUrl}/api/Media/svg/categories/category-icon-example.svg`};
function fixture(data=[dto]){
  const calls=[];
  const client=createApiClient({baseUrl,adapter:async config=>{
    calls.push(config);
    return {config,status:200,headers:{'Content-Type':'application/json'},data:JSON.stringify({success:true,data:config.method==='get'?(config.url.includes('GetAll')?data:dto):'Category saved successfully'})};
  }});
  client.setAccessTokenProvider(()=>'session');
  return {calls,service:createAdminCategoryService(client,{assetBaseUrl:baseUrl})};
}

test('category management reads use real numeric IDs, protected endpoints and centralized SVG/raster URLs without fabricated fields',async()=>{
  const {service,calls}=fixture();
  const categories=await service.getCategories();
  assert.deepEqual(categories,[{id:2,name:'Accessories',iconUrl:dto.iconUrl}]);
  assert.equal((await service.getCategory(2)).id,2);
  assert.deepEqual(calls.map(call=>new URL(call.url).pathname),['/api/Admin/Categories/GetAll','/api/Admin/Categories/GetById/2']);
  assert(calls.every(call=>call.method==='get'&&call.apiAuth&&call.headers.get('Authorization')==='Bearer session'));
  const raster='https://egfixture.blob.core.windows.net/storefront-media/categories/icon.webp';
  const mapped=await fixture([{...dto,iconUrl:raster,description:'Not in DTO',productCount:20}]).service.getCategories();
  assert.deepEqual(Object.keys(mapped[0]),['id','name','iconUrl']);assert.equal(mapped[0].iconUrl,raster);
  for(const iconUrl of [null,'javascript:alert(1)','https://untrusted.test/icon.svg',`${baseUrl}/images/legacy.svg`]){
    assert.equal((await fixture([{...dto,iconUrl}]).service.getCategories())[0].iconUrl,null);
  }
  await assert.rejects(service.getCategory('accessories'),{code:'INVALID_ID'});assert.equal(calls.length,2);
});

test('only the exact empty envelope becomes empty; malformed collections, duplicate IDs and permission/network failures remain errors',async()=>{
  assert.deepEqual(await fixture([]).service.getCategories(),[]);
  const empty=createAdminCategoryService({get:async()=>{throw Object.assign(new Error('...'),{status:404,code:'Category is empty'});}});
  assert.deepEqual(await empty.getCategories(),[]);
  for(const status of [401,403,404,503]){
    const error=Object.assign(new Error('Unavailable'),{status,code:'NOT_FOUND'});
    await assert.rejects(createAdminCategoryService({get:async()=>{throw error;}}).getCategories(),error);
  }
  for(const data of [{items:[dto],totalCount:20},[dto,dto]])await assert.rejects(fixture(data).service.getCategories(),{code:'INVALID_RESPONSE'});
});

test('creation chooses JSON without an icon and multipart only when an icon is selected, without unsupported fields',async()=>{
  const {service,calls}=fixture();
  await service.createCategory('Accessories');
  assert.equal(calls[0].method,'post');assert.equal(new URL(calls[0].url).pathname,'/api/Admin/Categories/Create');
  assert.deepEqual(JSON.parse(calls[0].data),{Name:'Accessories'});assert.equal(calls[0].headers.get('Content-Type'),'application/json');
  await service.createCategory('Accessories',{icon:png()});
  const call=calls[1];assert.equal(new URL(call.url).pathname,'/api/Admin/Categories/CreateWithIcon');
  assert(call.data instanceof FormData);assert.deepEqual([...call.data.keys()],['Name','Icon']);assert.equal(call.data.get('Icon').name,'icon.png');
  assert.equal(call.headers.has('Content-Type'),false);assert(calls.every(call=>call.apiAuth&&call.headers.get('Authorization')==='Bearer session'));
});

test('name-only PUT preserves icons; multipart PATCH omits unchanged names and distinguishes replacement from explicit removal',async()=>{
  const {service,calls}=fixture();
  await service.updateCategory(dto,'Controllers');
  assert.equal(calls[0].method,'put');assert.equal(new URL(calls[0].url).pathname,'/api/Admin/Categories/Update/2');
  assert.deepEqual(JSON.parse(calls[0].data),{Name:'Controllers'});
  await service.updateCategory(dto,dto.name,{icon:png()});
  assert.equal(calls[1].method,'patch');assert.deepEqual([...calls[1].data.keys()],['Icon']);
  await service.updateCategory(dto,dto.name,{removeIcon:true});
  assert.deepEqual([...calls[2].data.entries()],[['RemoveIcon','true']]);
  await service.updateCategory(dto,'Renamed',{removeIcon:true});assert.deepEqual([...calls[3].data.entries()],[['Name','Renamed'],['RemoveIcon','true']]);
  await assert.rejects(service.updateCategory(dto,dto.name),{code:'NO_CATEGORY_CHANGES'});
  await assert.rejects(service.updateCategory(dto,dto.name,{icon:png(),removeIcon:true}),{code:'INVALID_CATEGORY_FORM'});
  assert.equal(calls.length,4,'Unchanged or contradictory edits never dispatch');
});

test('icon validation matches category raster formats, MIME/signatures and the 2 MiB boundary; invalid inputs never dispatch',async()=>{
  assert.deepEqual(await validateCategoryDraft(''),{name:'Category name is required.'});
  assert.deepEqual(await validateCategoryDraft('Accessories'),{});
  for(const file of [png(),new File([new Uint8Array([255,216,255])],'icon.jpeg',{type:'image/jpeg'}),new File(['RIFF0000WEBP'],'icon.webp',{type:'image/webp'})])assert.equal(await validateCategoryIcon(file),null);
  const max=new Uint8Array(2*1024*1024);max.set([137,80,78,71,13,10,26,10]);assert.equal(await validateCategoryIcon(new File([max],'max.png',{type:'image/png'})),null);
  for(const file of [new File([],'empty.png',{type:'image/png'}),new File(['<html>Error</html>'],'error.png',{type:'image/png'}),new File(['GIF89a'],'icon.gif',{type:'image/gif'}),new File(['x'],'wrong.png',{type:'image/jpeg'}),new File([new Uint8Array(2*1024*1024+1)],'big.png',{type:'image/png'})])assert(await validateCategoryIcon(file));
  const {service,calls}=fixture();await assert.rejects(service.createCategory(' '),{code:'INVALID_CATEGORY_FORM'});
  await assert.rejects(service.createCategory('Icon',{icon:new File(['error'],'error.png',{type:'image/png'})}),{code:'INVALID_CATEGORY_FORM'});assert.equal(calls.length,0);
});

test('safe static SVGs are supported; scripts, CSS, external references, malformed XML and disallowed constructs are rejected before preview/upload',async()=>{
  const dom=new JSDOM('');const original=Object.getOwnPropertyDescriptor(globalThis,'DOMParser');
  Object.defineProperty(globalThis,'DOMParser',{value:dom.window.DOMParser,configurable:true});
  try{
    assert.equal(await validateCategoryIcon(svg(safeSvg)),null);
    const gradient='<svg xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="paint"><stop offset="0" stop-color="#101F49"/></linearGradient></defs><rect width="24" height="24" fill="url(#paint)"/></svg>';
    assert.equal(await validateCategoryIcon(svg(gradient)),null);
    const {service,calls}=fixture();await service.createCategory('SVG',{icon:svg(safeSvg)});assert.equal(calls[0].data.get('Icon').name,'icon.svg');
    for(const source of [safeSvg.replace('<path','<script>alert(1)</script><path'),safeSvg.replace('<path','<path onload="alert(1)"'),safeSvg.replace('<path','<path style="fill:red"'),safeSvg.replace('<path','<image href="https://untrusted.test/a.png"/><path'),safeSvg.replace('#EE4C67','url(https://untrusted.test/icon)'),safeSvg.replace('#EE4C67','url(#missing)'),safeSvg.replace('<path','<foreignObject/><path'),'<!DOCTYPE svg [<!ENTITY x "bad">]>'+safeSvg,'<?xml-stylesheet href="https://untrusted.test/a.css"?>'+safeSvg,'<svg><path/></svg>','<html>not svg</html>',safeSvg.replace('</svg>',''),'<svg xmlns="http://www.w3.org/2000/svg"/>'])assert(await validateCategoryIcon(svg(source)),source);
  }finally{if(original)Object.defineProperty(globalThis,'DOMParser',original);else delete globalThis.DOMParser;dom.window.close();}
});

test('deletion is deliberately unavailable, mutations do not retry uncertain outcomes and cancellation uses the centralized client',async()=>{
  const {service,calls}=fixture();assert.equal(service.removeCategory,undefined);assert.equal(service.deleteCategory,undefined);
  const controller=new AbortController();controller.abort();
  await assert.rejects(service.getCategories({signal:controller.signal}),{name:'AbortError'});
  await assert.rejects(service.createCategory('Name',{signal:controller.signal}),{name:'AbortError'});assert.equal(calls.length,0);
  let attempts=0;const error=Object.assign(new Error('timeout'),{outcomeUnknown:true});
  const failing=createAdminCategoryService({post:async()=>{attempts++;throw error;}});
  await assert.rejects(failing.createCategory('Name'),error);assert.equal(attempts,1);
  assert.match(categoryErrorMessage(error),/Do not repeat/);assert.match(categoryErrorMessage({status:403}),/permission/);
});
