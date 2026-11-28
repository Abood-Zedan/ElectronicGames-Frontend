import test from 'node:test';
import assert from 'node:assert/strict';
import { createApiClient } from '../src/api/apiClient.js';
import { createAdminTrendingOfferService } from '../src/services/adminTrendingOfferService.js';
import { createTrendingOfferService } from '../src/services/trendingOfferService.js';
import { adaptTrendingOffer } from '../src/adapters/trendingOfferAdapter.js';
import { trendingOfferNeedsReload, validateTrendingPosition } from '../src/utils/trendingOfferManagement.js';
import { trendingOfferDtos as dtos } from './fixtures/adminTrendingOffers.js';

function harness(data=dtos,status=200,code){const calls=[],client=createApiClient({baseUrl:'https://trending.fixture.test',getAccessToken:()=> 'jwt',adapter:async config=>{calls.push(config);return {config,status,headers:{},data:JSON.stringify({success:status<400,data,errorCode:code,message:status>=400?'Backend rejected request':null})};}});return {calls,client,service:createAdminTrendingOfferService(client)};}
test('Trending Offer adapter reuses nested product DTO mapping and preserves real prices, stock and numeric identity',()=>{
  const offer=adaptTrendingOffer(dtos[0]);assert.equal(offer.id,21);assert.equal(offer.displayOrder,1);assert.equal(offer.name,'Console offer');assert.equal(offer.originalPrice,199.99);assert.equal(offer.discountPercent,10);assert.equal(offer.price,179.99);assert.equal(offer.stockQuantity,3);assert.equal(offer.image,dtos[0].product.mainImageUrl);assert.equal(offer.brand,null);assert.equal(offer.categoryId,null);assert.equal('isActive' in offer,false);assert.equal('offerId' in offer,false);
  const zero=adaptTrendingOffer(dtos[1]);assert.equal(zero.stockQuantity,0);assert.equal(zero.discountPercent,0);assert.equal(zero.price,80.5);assert.equal(zero.stock,false);
  assert.equal(adaptTrendingOffer({...dtos[0],product:{...dtos[0].product,mainImageUrl:'javascript:bad'}}).image,null);
});
for(const invalid of [{displayOrder:0},{displayOrder:1000001},{displayOrder:'1'},{product:null},{product:{...dtos[0].product,id:'21'}},{product:{...dtos[0].product,discount:101}}])test(`Trending adapter rejects invalid ${Object.keys(invalid)[0]} contract: ${JSON.stringify(invalid).slice(0,45)}`,()=>assert.throws(()=>adaptTrendingOffer({...dtos[0],...invalid}),{code:'INVALID_RESPONSE'}));
test('Admin complete collection uses authenticated GET without invented search/pagination and accepts empty',async()=>{
  const h=harness([...dtos].reverse()),result=await h.service.getOffers();assert.deepEqual(result.map(x=>x.id),[21,22,23]);assert.equal(new URL(h.calls[0].url).pathname,'/api/Admin/TrendingOffers/GetAll');assert.equal(new URL(h.calls[0].url).search,'');assert(h.calls[0].apiAuth);assert.equal(h.calls[0].headers.get('Authorization'),'Bearer jwt');assert.deepEqual(await harness([]).service.getOffers(),[]);
});
for(const [name,value]of [['duplicate product',[dtos[0],{...dtos[0],displayOrder:2}]],['duplicate position',[dtos[0],{...dtos[1],displayOrder:1}]],['gap',[dtos[0],{...dtos[1],displayOrder:3}]],['partial collection',[dtos[1]]],['wrong envelope',{items:dtos}]])test(`Admin list rejects ${name} instead of exposing a misleading count or unsafe positions`,async()=>await assert.rejects(harness(value).service.getOffers(),{code:'INVALID_RESPONSE'}));
test('Add sends only numeric ProductId and DisplayOrder as JSON to verified route',async()=>{
  const h=harness(dtos[0]);await h.service.addOffer('21','1');const call=h.calls[0];assert.equal(call.method,'post');assert.equal(new URL(call.url).pathname,'/api/Admin/TrendingOffers/Add');assert.deepEqual(JSON.parse(call.data),{ProductId:21,DisplayOrder:1});assert.match(call.headers.get('Content-Type'),/application\/json/);assert(call.apiAuth);
});
test('Position update sends only DisplayOrder; removal targets association by product ID with no request body',async()=>{
  const h=harness(dtos[0]);await h.service.updateOrder(21,1);await h.service.removeOffer(21);assert.deepEqual(h.calls.map(c=>[c.method,new URL(c.url).pathname]),[['patch','/api/Admin/TrendingOffers/Update/21'],['delete','/api/Admin/TrendingOffers/Remove/21']]);assert.deepEqual(JSON.parse(h.calls[0].data),{DisplayOrder:1});assert.equal(h.calls[1].data,undefined);assert(h.calls.every(c=>c.apiAuth));
});
for(const value of ['',0,-1,1.5,'text',1000001])test(`Position rejects ${JSON.stringify(value)} without dispatch`,async()=>{const h=harness(dtos[0]);await assert.rejects(h.service.addOffer(21,value),{code:'INVALID_TRENDING_OFFER_FORM'});await assert.rejects(h.service.updateOrder(21,value),{code:'INVALID_TRENDING_OFFER_FORM'});assert.equal(h.calls.length,0);assert(!validateTrendingPosition(value));});
test('Invalid product IDs never reach integer routes',async()=>{const h=harness();for(const id of ['name',0,-1,1.2]){await assert.rejects(h.service.addOffer(id,1),{code:'INVALID_ID'});await assert.rejects(h.service.updateOrder(id,1),{code:'INVALID_ID'});assert.throws(()=>h.service.removeOffer(id),{code:'INVALID_ID'});}assert.equal(h.calls.length,0);});
test('List cancellation and read failures propagate without mock fallbacks or retries',async()=>{const h=harness(),controller=new AbortController();controller.abort();await assert.rejects(h.service.getOffers({signal:controller.signal}),{name:'AbortError'});assert.equal(h.calls.length,0);const failed=harness(null,503,'UNAVAILABLE');await assert.rejects(failed.service.getOffers(),{status:503});assert.equal(failed.calls.length,1);});
test('Mutation identity/protocol failures and network loss stay uncertain; ordering conflicts and duplicates require reload',async()=>{
  const h=harness(dtos[1]);await assert.rejects(h.service.addOffer(21,1),error=>error.outcomeUnknown===true);assert.equal(h.calls.length,1);
  let count=0;const client=createApiClient({baseUrl:'https://trending.fixture.test',getAccessToken:()=> 'jwt',adapter:async()=>{count++;throw new Error('Lost response');}});await assert.rejects(createAdminTrendingOfferService(client).removeOffer(21),error=>error.outcomeUnknown===true);assert.equal(count,1);
  for(const code of ['TRENDING_OFFER_ORDERING_CONFLICT','TRENDING_OFFER_EXISTS','TRENDING_OFFER_NOT_FOUND','PRODUCT_NOT_FOUND']){const failed=harness(null,409,code);await assert.rejects(failed.service.updateOrder(21,1),error=>trendingOfferNeedsReload(error));assert.equal(failed.calls.length,1);}assert(!trendingOfferNeedsReload({code:'INVALID_TRENDING_OFFER'}));
});
test('Existing public service is anonymous, preserves filtered order gaps and maps the same saved product values',async()=>{
  const h=harness([dtos[0],dtos[2]]),offers=await createTrendingOfferService(h.client).getOffers();assert.deepEqual(offers.map(x=>x.id),[21,23]);assert.deepEqual(offers.map(x=>x.displayOrder),[1,3]);assert.equal(offers[1].price,75);assert.equal(new URL(h.calls[0].url).pathname,'/api/customer/TrendingOffers/Active');assert(!h.calls[0].apiAuth);assert.equal(h.calls[0].headers.has('Authorization'),false);
});
