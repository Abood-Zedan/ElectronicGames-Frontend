import test from 'node:test';
import assert from 'node:assert/strict';
import { createApiClient } from '../src/api/apiClient.js';
import { createAdminBrandService } from '../src/services/adminBrandService.js';
import { adaptAdminBrand } from '../src/adapters/adminBrandAdapter.js';
import { brandDraft, buildBrandForm, filterManagedBrands, validateBrandDraft, validateBrandLogo, brandErrorMessage } from '../src/utils/brandManagement.js';

const logoUrl='https://egfixture.blob.core.windows.net/storefront-media/brands/logo.png';
const dto={id:4,name:'Gaming Brand',logoUrl,isActive:true,categoryIds:[2,3],categories:[{id:2,name:'Accessories'},{id:3,name:'Consoles'}]};
const png=()=>new File([new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0])],'logo.png',{type:'image/png'});
function fixture(data=[dto]){
  const calls=[];const client=createApiClient({baseUrl:'https://brands.fixture.test',adapter:async config=>{
    calls.push(config);return{config,status:200,headers:{'Content-Type':'application/json'},data:JSON.stringify({success:true,data:config.method==='get'?(config.url.includes('GetAll')?data:dto):dto})};
  }});client.setAccessTokenProvider(()=>'session');return{calls,service:createAdminBrandService(client)};
}

test('management reads use authenticated real endpoints, full collections and strict category relationships without fabricated fields',async()=>{
  const {service,calls}=fixture();const brands=await service.getBrands();assert.equal(brands[0].id,4);assert.equal(brands[0].logoUrl,logoUrl);assert.deepEqual(brands[0].categoryIds,[2,3]);
  const details=await service.getBrand(4);assert.deepEqual(details.categories,dto.categories);
  assert.deepEqual(calls.map(call=>new URL(call.url).pathname),['/api/Admin/Brands/GetAll','/api/Admin/Brands/GetById/4']);assert(calls.every(call=>call.method==='get'&&call.apiAuth&&call.headers.get('Authorization')==='Bearer session'));
  assert.equal(adaptAdminBrand({...dto,description:'not in DTO',productCount:12}).description,undefined);assert.equal(adaptAdminBrand(dto).productCount,undefined);
  assert.equal(adaptAdminBrand({...dto,logoUrl:'https://untrusted.test/logo.svg'}).logoUrl,null);
  assert.equal(adaptAdminBrand({...dto,logoUrl:null}).logoUrl,null);
  for(const changed of [{...dto,categoryIds:[2,2]},{...dto,categories:undefined},{...dto,categories:[{id:2,name:'Accessories'}]},{...dto,categories:[{id:2,name:'A'},{id:2,name:'A'}]}])assert.throws(()=>adaptAdminBrand(changed,{},true),{code:'INVALID_RESPONSE'});
  await assert.rejects(service.getBrand('gaming'),{code:'INVALID_ID'});assert.equal(calls.length,2);
});

test('empty lists remain empty while permission, missing routes and malformed/duplicate collections remain errors',async()=>{
  assert.deepEqual(await fixture([]).service.getBrands(),[]);
  for(const data of [{items:[dto],totalCount:5},[dto,dto]])await assert.rejects(fixture(data).service.getBrands(),{code:'INVALID_RESPONSE'});
  for(const status of [401,403,404,503]){const error=Object.assign(new Error('unavailable'),{status});await assert.rejects(createAdminBrandService({get:async()=>{throw error;}}).getBrands(),error);}
});

test('creation always uses multipart, with optional logo, boolean status and repeated numeric category IDs',async()=>{
  const {service,calls}=fixture();await service.createBrand({...brandDraft(),name:' New Brand ',categoryIds:[2,3]},{logo:png()});
  const call=calls[0];assert.equal(call.method,'post');assert.equal(new URL(call.url).pathname,'/api/Admin/Brands/Create');assert(call.data instanceof FormData);
  assert.deepEqual([...call.data.keys()],['Name','IsActive','CategoryIds','CategoryIds','Logo']);assert.equal(call.data.get('Name'),'New Brand');assert.equal(call.data.get('IsActive'),'true');assert.deepEqual(call.data.getAll('CategoryIds'),['2','3']);assert.equal(call.headers.has('Content-Type'),false);
  await service.createBrand({...brandDraft(),name:'Inactive',isActive:false});assert.equal(calls[1].data.get('IsActive'),'false');assert.equal(calls[1].data.has('Logo'),false);assert.equal(calls[1].data.has('CategoryIds'),false);
  assert(calls.every(call=>call.apiAuth&&call.headers.get('Authorization')==='Bearer session'));
});

test('partial edits preserve status, logo and categories when unchanged and replace/clear associations only explicitly',async()=>{
  const {service,calls}=fixture();await service.updateBrand(dto,{...brandDraft(dto),name:'Renamed'});
  assert.equal(calls[0].method,'patch');assert.equal(new URL(calls[0].url).pathname,'/api/Admin/Brands/Update/4');assert.deepEqual([...calls[0].data.entries()],[['Name','Renamed']]);
  await service.updateBrand(dto,brandDraft(dto),{logo:png()});assert.deepEqual([...calls[1].data.keys()],['Logo']);
  const legacy={...dto,name:' Gaming Brand '};assert.deepEqual([...(await buildBrandForm(brandDraft(legacy),{existing:legacy,logo:png()})).keys()],['Logo'],'Do not rewrite an unchanged legacy name during a logo-only edit');
  const changed=await buildBrandForm({...brandDraft(dto),categoryIds:[3,6]},{existing:dto});assert.deepEqual([...changed.entries()],[['CategoryIds','3'],['CategoryIds','6']]);
  const cleared=await buildBrandForm({...brandDraft(dto),categoryIds:[]},{existing:dto});assert.deepEqual([...cleared.entries()],[['ClearCategories','true']]);assert.equal(cleared.has('CategoryIds'),false);
  await assert.rejects(service.updateBrand(dto,{...brandDraft(dto),categoryIds:[3,2]}),{code:'NO_BRAND_CHANGES'});assert.equal(calls.length,2);
  assert(calls.every(call=>!call.data.has('ProductId')&&!call.data.has('BrandId')&&!call.data.has('RemoveLogo')&&!call.data.has('IsActive')));
});

test('activation uses verified bodyless PATCH routes and has no product/category mutation path',async()=>{
  const {service,calls}=fixture();await service.setBrandActive(4,false);await service.setBrandActive(4,true);
  assert.deepEqual(calls.map(call=>new URL(call.url).pathname),['/api/Admin/Brands/Disable/4','/api/Admin/Brands/Enable/4']);assert(calls.every(call=>call.method==='patch'&&call.data===undefined&&call.apiAuth));
  await assert.rejects(service.setBrandActive(4,'false'),{code:'INVALID_BRAND_STATUS'});assert.equal(calls.length,2);
  assert.equal(service.removeBrand,undefined);assert.equal(service.deleteBrand,undefined);assert.equal(service.removeLogo,undefined);
});

test('name/category validation and actual logo MIME, signature and 2 MiB limits prevent unsupported uploads',async()=>{
  const values={...brandDraft(),name:'Valid'};assert.deepEqual(await validateBrandDraft(values),{});
  for(const name of ['', ' ', 'x'.repeat(101)])assert((await validateBrandDraft({...values,name})).name);
  for(const categoryIds of [['2'],[0],[-1],[2,2],[2147483648],null])assert((await validateBrandDraft({...values,categoryIds})).categoryIds);
  for(const file of [png(),new File([new Uint8Array([255,216,255])],'logo.jpg',{type:'image/jpeg'}),new File(['RIFF0000WEBP'],'logo.webp',{type:'image/webp'}),new File(['GIF87a'],'logo.gif',{type:'image/gif'}),new File(['GIF89a'],'logo.gif',{type:'image/gif'})])assert.equal(await validateBrandLogo(file),null);
  const max=new Uint8Array(2*1024*1024);max.set([137,80,78,71,13,10,26,10]);assert.equal(await validateBrandLogo(new File([max],'logo.png',{type:'image/png'})),null);
  for(const file of [new File([],'empty.png',{type:'image/png'}),new File(['<html>error</html>'],'error.png',{type:'image/png'}),new File(['<svg/>'],'logo.svg',{type:'image/svg+xml'}),new File(['GIF89a'],'logo.gif',{type:'image/png'}),new File([new Uint8Array(2*1024*1024+1)],'big.png',{type:'image/png'})])assert(await validateBrandLogo(file));
  const {service,calls}=fixture();await assert.rejects(service.createBrand({...values,name:''}),{code:'INVALID_BRAND_FORM'});assert.equal(calls.length,0);
});

test('filters cover the complete collection; cancellations and ambiguous failures do not cause retries',async()=>{
  const brands=[dto,{...dto,id:5,name:'Second',isActive:false,categoryIds:[]}];
  assert.equal(filterManagedBrands(brands,{search:' GAMING ',status:'active',category:'2'}).length,1);assert.equal(filterManagedBrands(brands,{status:'inactive'})[0].id,5);assert.equal(filterManagedBrands(brands,{category:'6'}).length,0);
  const {service,calls}=fixture(),controller=new AbortController();controller.abort();await assert.rejects(service.getBrands({signal:controller.signal}),{name:'AbortError'});await assert.rejects(service.setBrandActive(4,false,{signal:controller.signal}),{name:'AbortError'});assert.equal(calls.length,0);
  let attempts=0;const error=Object.assign(new Error('timeout'),{outcomeUnknown:true});await assert.rejects(createAdminBrandService({post:async()=>{attempts++;throw error;}}).createBrand({...brandDraft(),name:'Valid'}),error);assert.equal(attempts,1);assert.match(brandErrorMessage(error),/Do not repeat/);
});
