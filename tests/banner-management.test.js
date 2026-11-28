import test from 'node:test';
import assert from 'node:assert/strict';
import { createApiClient } from '../src/api/apiClient.js';
import { adaptBanner } from '../src/adapters/bannerAdapter.js';
import { createAdminBannerService } from '../src/services/adminBannerService.js';
import { bannerDraft, buildBannerForm, validateBannerImage, safeBannerLink, bannerNeedsReload } from '../src/utils/bannerManagement.js';
import { adminBannerDto as dto } from './fixtures/adminBanners.js';

const png = () => new File([new Uint8Array([137,80,78,71,13,10,26,10])], 'banner.png', { type: 'image/png' });
function harness(data = dto, status = 200) {
  const calls = [], client = createApiClient({ baseUrl: 'https://banner.fixture.test', getAccessToken: () => 'jwt', adapter: async config => { calls.push(config); return { config, status, headers: {}, data: JSON.stringify({ success: status < 400, data, errorCode: status >= 400 ? 'BANNER_NOT_FOUND' : undefined }) }; } });
  return { calls, client, service: createAdminBannerService(client) };
}
test('Banner DTO maps numeric IDs, separate overlay fields, raster URLs, order and exact status without fabrication', () => {
  const banner = adaptBanner(dto); assert.equal(banner.id,7); assert.equal(banner.image,dto.imageUrl); assert.equal(banner.mobileImage,dto.mobileImageUrl); assert.equal(banner.buttonLink,'/shop'); assert.equal(banner.contentPosition,'Right'); assert.equal(banner.displayOrder,3); assert.equal(banner.isActive,true);
  const absent = adaptBanner({ ...dto, imageUrl: null, mobileImageUrl: null, title: null, subtitle: null, buttonText: null, buttonLink: null }); for (const field of ['image','mobileImage','title','subtitle','buttonText','buttonLink']) assert.equal(absent[field],null);
  for (const change of [{ id:'7' },{ contentPosition:'Middle' },{ displayOrder:-1 },{ isActive:1 }]) assert.throws(() => adaptBanner({ ...dto,...change }), { code:'INVALID_RESPONSE' });
});
test('Banner list reads complete protected collection, sorts tie by ID, preserves cancellation and accepts empty', async () => {
  const h = harness([{ ...dto,id:9 },{ ...dto,id:8,displayOrder:0 },dto]), controller = new AbortController(); const result = await h.service.getBanners({ signal:controller.signal });
  assert.deepEqual(result.map(x=>x.id),[8,7,9]); assert.equal(new URL(h.calls[0].url).pathname,'/api/Admin/Banners'); assert.equal(new URL(h.calls[0].url).search,''); assert(h.calls[0].apiAuth); assert.equal(h.calls[0].headers.get('Authorization'),'Bearer jwt'); assert(h.calls[0].signal);
  assert.deepEqual(await harness([]).service.getBanners(),[]); await assert.rejects(harness([dto,dto]).service.getBanners(),{code:'INVALID_RESPONSE'});
  controller.abort(); await assert.rejects(h.service.getBanners({signal:controller.signal}),{name:'AbortError'}); assert.equal(h.calls.length,1);
});
test('Banner details validate route and returned identifiers; errors propagate without fallback', async () => {
  const h = harness(); assert.equal((await h.service.getBanner('7')).id,7); assert.equal(new URL(h.calls[0].url).pathname,'/api/Admin/Banners/7'); await assert.rejects(h.service.getBanner('text'),{code:'INVALID_ID'}); await assert.rejects(harness({...dto,id:8}).service.getBanner(7),{code:'INVALID_RESPONSE'}); await assert.rejects(harness(null,404).service.getBanner(7),{status:404});
});
test('Banner create uses verified multipart names and no invented metadata', async () => {
  const h = harness(), values = {...bannerDraft(),title:'Draft',contentPosition:'Center',displayOrder:'15',isActive:false}; await h.service.createBanner(values,{image:png(),mobileImage:png()});
  const call=h.calls[0]; assert.equal(call.method,'post'); assert.equal(new URL(call.url).pathname,'/api/Admin/Banners'); assert.equal(call.data.get('Title'),'Draft'); assert.equal(call.data.get('ContentPosition'),'Center'); assert.equal(call.data.get('DisplayOrder'),'15'); assert.equal(call.data.get('IsActive'),'false'); assert(call.data.get('Image') instanceof File); assert(call.data.get('MobileImage') instanceof File); assert.deepEqual([...call.data.keys()].sort(),['ButtonLink','ButtonText','ContentPosition','DisplayOrder','Image','IsActive','MobileImage','Subtitle','Title'].sort());
});
test('Banner PATCH omits unchanged fields and images; explicit clear flags never conflict with replacement values', async () => {
  const existing=adaptBanner(dto), values=bannerDraft(existing); const form=await buildBannerForm({...values,title:'',subtitle:'New'}, {existing}); assert.deepEqual([...form.entries()],[['ClearTitle','true'],['Subtitle','New']]);
  const h=harness(); await h.service.updateBanner(existing,{...values,displayOrder:'10'}); assert.deepEqual([...h.calls[0].data.entries()],[['DisplayOrder','10']]); assert.equal(h.calls[0].method,'patch'); assert.equal(new URL(h.calls[0].url).pathname,'/api/Admin/Banners/7'); await assert.rejects(buildBannerForm(values,{existing}),{code:'NO_BANNER_CHANGES'});
  for (const field of ['title','subtitle','buttonText','buttonLink']) { const cleared=await buildBannerForm({...values,[field]:' '},{existing}); assert.deepEqual([...cleared.entries()],[['Clear'+field[0].toUpperCase()+field.slice(1),'true']]); }
});
test('Banner image replacement and explicit mobile removal preserve all other fields', async () => {
  const existing=adaptBanner(dto), values=bannerDraft(existing);
  for (const options of [{image:png()},{mobileImage:png()},{removeMobileImage:true}]) { const form=await buildBannerForm(values,{existing,...options}); assert.equal([...form.keys()].length,1); assert.equal(form.has('DisplayOrder'),false); assert.equal(form.has('Title'),false); }
  await assert.rejects(buildBannerForm(values,{existing,mobileImage:png(),removeMobileImage:true}),{code:'INVALID_BANNER_FORM'});
});
test('Banner Enable/Disable/DELETE use exact paths, auth, no bodies and no retries', async () => {
  const h=harness(); await h.service.setBannerActive(7,true); await h.service.setBannerActive(7,false); await h.service.removeBanner(7); assert.deepEqual(h.calls.map(c=>[c.method,new URL(c.url).pathname]),[['patch','/api/Admin/Banners/7/Enable'],['patch','/api/Admin/Banners/7/Disable'],['delete','/api/Admin/Banners/7']]); assert(h.calls.every(c=>c.apiAuth&&c.data===undefined)); await assert.rejects(h.service.setBannerActive(7,'true')); assert.equal(h.calls.length,3);
});
test('Malformed successful mutations and network loss remain uncertain; conflicting errors require refresh', async () => {
  const h=harness({...dto,id:8}); await assert.rejects(h.service.setBannerActive(7,false), error=>error.outcomeUnknown===true); assert.equal(h.calls.length,1);
  const client=createApiClient({baseUrl:'https://banner.fixture.test',getAccessToken:()=> 'jwt',adapter:async()=>{throw new Error('Lost response');}}); await assert.rejects(createAdminBannerService(client).removeBanner(7),error=>error.outcomeUnknown===true); assert(bannerNeedsReload({code:'BANNER_SAVE_CONFLICT'})); assert(bannerNeedsReload({code:'BANNER_DELETE_CONFLICT'})); assert(!bannerNeedsReload({status:400}));
});
for (const [field,value] of [['title','x'.repeat(151)],['subtitle','x'.repeat(501)],['buttonText','x'.repeat(81)],['buttonLink','x'.repeat(2049)],['contentPosition','Middle'],['displayOrder','-1'],['displayOrder','1.5'],['displayOrder','1000001'],['displayOrder',''],['isActive','true']]) test(`Banner form rejects invalid ${field}: ${String(value).slice(0,15)}`, async()=>{ await assert.rejects(buildBannerForm({...bannerDraft(),[field]:value},{image:png()}),error=>Boolean(error.details[field])); });
test('Desktop image is required while overlays and mobile image are optional',async()=>{ await assert.rejects(buildBannerForm(bannerDraft()),error=>Boolean(error.details.image)); const form=await buildBannerForm(bannerDraft(),{image:png()}); assert.equal(form.has('MobileImage'),false); });
test('Banner image signatures match backend minimum PNG8/JPEG3/WebP12 bytes, MIME and maximum size',async()=>{
  assert.equal(await validateBannerImage(png()),null); assert.equal(await validateBannerImage(new File([new Uint8Array([255,216,255])],'x.jpg',{type:'image/jpeg'})),null); assert.equal(await validateBannerImage(new File(['RIFF1234WEBP'],'x.webp',{type:'image/webp'})),null);
  for(const file of [new File([],'empty.png',{type:'image/png'}),new File(['<html>error</html>'],'bad.png',{type:'image/png'}),new File(['GIF89a'],'bad.gif',{type:'image/gif'}),new File(['<svg/>'],'bad.svg',{type:'image/svg+xml'}),new File([new Uint8Array(5242881)],'large.png',{type:'image/png'}),new File([new Uint8Array([137,80,78,71,13,10,26,10])],'wrong.jpg',{type:'image/jpeg'})]) assert(await validateBannerImage(file));
});
for(const url of ['/shop','/shop?brand=7','https://approved.example/path','']) test(`Banner safe CTA preflight accepts ${url||'empty'} and leaves host allowlisting to server`,()=>assert(safeBannerLink(url)));
for(const url of ['javascript:alert(1)','//evil.example','/%2fexample','/bad%255cpath','/bad%0apath','https://name:pass@example.com','https://example.com:444','http://example.com','\\evil','https:example.com']) test(`Banner CTA rejects unsafe ${url}`,()=>assert(!safeBannerLink(url)));
