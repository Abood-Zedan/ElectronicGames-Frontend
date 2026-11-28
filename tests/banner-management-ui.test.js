import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { setTimeout as delay } from 'node:timers/promises';
import { createApiClient } from '../src/api/apiClient.js';
import { SESSION_KEY } from '../src/utils/auth.js';
import { fixtureServices } from './fixtures/publicApi.js';
import { adminBannerDto as dto } from './fixtures/adminBanners.js';

test('Hero Banners Management: protected real contracts, editable previews, image lifecycle and mutation recovery', async t => {
  const dom = new JSDOM('<html><body><div id="root"></div></body></html>', { url: 'http://localhost/admin/banners', pretendToBeVisual: true });
  const { window } = dom, originals = new Map(), globals = { window, document:window.document, getComputedStyle:window.getComputedStyle.bind(window), requestAnimationFrame:window.requestAnimationFrame.bind(window), cancelAnimationFrame:window.cancelAnimationFrame.bind(window), IS_REACT_ACT_ENVIRONMENT:true };
  for(const name of ['HTMLElement','HTMLInputElement','HTMLSelectElement','HTMLTextAreaElement','HTMLButtonElement','Element','Node','NodeFilter','MutationObserver','CustomEvent','Event','MouseEvent','KeyboardEvent','FocusEvent','FormData','FileReader','localStorage']) globals[name]=window[name];
  for(const name of ['ResizeObserver','IntersectionObserver']) globals[name]=class{observe(){} unobserve(){} disconnect(){}};
  for(const [name,value] of Object.entries(globals)){ originals.set(name,Object.getOwnPropertyDescriptor(globalThis,name)); Object.defineProperty(globalThis,name,{value,configurable:true,writable:true}); }
  window.scrollTo=()=>{}; window.matchMedia=media=>({matches:false,media,addEventListener(){},removeEventListener(){}});
  const previews=new Set(); let previewIndex=0; window.URL.createObjectURL=()=>{const url='blob:http://localhost/banner-'+ ++previewIndex;previews.add(url);return url;}; window.URL.revokeObjectURL=url=>previews.delete(url);
  const vite=await createServer({server:{middlewareMode:true,ws:false,watch:null},appType:'custom'});
  const {default:React,act}=await import('react'),{createRoot}=await import('react-dom/client'),{default:App}=await vite.ssrLoadModule('/src/App.jsx');
  let root,banners,calls,errors,mutationError,holdReads,holdMutation,pending;
  const warnings=[],originalError=console.error; console.error=(...args)=>{warnings.push(args.join(' '));originalError(...args);};
  const client=createApiClient({baseUrl:'https://banner-ui.fixture.test',adapter:async config=>{
    calls.push(config); assert(config.apiAuth); assert.equal(config.headers.get('Authorization'),'Bearer '+window.sessionStorage.getItem(SESSION_KEY));
    const path=new URL(config.url).pathname,read=config.method==='get'; assert.match(path,/^\/api\/Admin\/Banners(?:\/\d+(?:\/(?:Enable|Disable))?)?$/,'Only verified banner endpoints; no shopping, other management or public requests');
    if(read&&holdReads||!read&&holdMutation) await new Promise(resolve=>{pending.push(resolve);config.signal?.addEventListener('abort',resolve,{once:true});});
    const failure=read?errors[path]:mutationError; if(failure?.network) throw new Error('Response lost');
    if(failure) return {config,status:failure.status,headers:{},data:JSON.stringify({success:false,errorCode:failure.code||'UNAVAILABLE',message:failure.message||'Read failed',errors:failure.details})};
    let data;
    if(read) data=path==='/api/Admin/Banners'?banners:banners.find(b=>b.id===Number(path.split('/').pop()));
    else if(config.method==='delete'){banners=banners.filter(b=>b.id!==Number(path.split('/').pop()));data='Banner removed successfully';}
    else if(path.endsWith('/Enable')||path.endsWith('/Disable')){assert.equal(config.data,undefined);const banner=banners.find(b=>b.id===Number(path.split('/').at(-2)));banner.isActive=path.endsWith('/Enable');data=banner;}
    else {
      assert(config.data instanceof window.FormData); const form=config.data,allowed=new Set(['Title','Subtitle','ButtonText','ButtonLink','ClearTitle','ClearSubtitle','ClearButtonText','ClearButtonLink','ContentPosition','DisplayOrder','IsActive','Image','MobileImage','RemoveMobileImage']); for(const key of form.keys())assert(allowed.has(key),key);
      let banner;
      if(config.method==='post'){assert.equal(path,'/api/Admin/Banners');banner={...structuredClone(dto),id:99,title:null,subtitle:null,buttonText:null,buttonLink:null,mobileImageUrl:null};banners.push(banner);}
      else {assert.equal(config.method,'patch');banner=banners.find(b=>b.id===Number(path.split('/').pop()));}
      for(const field of ['title','subtitle','buttonText','buttonLink','contentPosition','displayOrder','isActive']){const name=field[0].toUpperCase()+field.slice(1);if(form.has(name))banner[field]=field==='displayOrder'?Number(form.get(name)):field==='isActive'?form.get(name)==='true':form.get(name);if(form.has('Clear'+name)){assert(!form.has(name));banner[field]=null;}}
      if(form.has('Image'))banner.imageUrl=dto.imageUrl.replace('desktop','replaced');if(form.has('MobileImage'))banner.mobileImageUrl=dto.mobileImageUrl.replace('mobile','replaced-mobile');if(form.get('RemoveMobileImage')==='true'){assert(!form.has('MobileImage'));banner.mobileImageUrl=null;}data=banner;
    }
    return {config,status:200,headers:{},data:JSON.stringify({success:true,data})};
  }});
  const flush=async()=>act(async()=>{await delay(55);});
  async function mount(role='Admin',options={}){
    if(root)await act(async()=>root.unmount());window.sessionStorage.clear();localStorage.clear();window.sessionStorage.setItem(SESSION_KEY,'test.'+Buffer.from(JSON.stringify({sub:'manager',name:'Manager',role,exp:Math.floor(Date.now()/1000)+1800})).toString('base64url')+'.test');window.history.replaceState({},'',role==='SuperAdmin'?'/superadmin/banners':'/admin/banners');
    banners=structuredClone(options.banners||[dto]);calls=[];errors=options.errors||{};mutationError=null;holdReads=options.holdReads||false;holdMutation=false;pending=[];
    root=createRoot(document.getElementById('root'));await act(async()=>root.render(React.createElement(React.StrictMode,null,React.createElement(App,{client,services:fixtureServices().services}))));await flush();
  }
  async function click(selector){const node=typeof selector==='string'?document.querySelector(selector):selector;assert(node,String(selector));await act(async()=>{node.focus();node.click();});await flush();}
  async function input(selector,value){const node=document.querySelector(selector);assert(node,selector);await act(async()=>{const proto=node.tagName==='SELECT'?window.HTMLSelectElement.prototype:node.tagName==='TEXTAREA'?window.HTMLTextAreaElement.prototype:window.HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(node,value);node.dispatchEvent(new window.Event(node.tagName==='SELECT'?'change':'input',{bubbles:true}));});}
  async function file(name,files){const node=document.querySelector(`[name="${name}"]`);Object.defineProperty(node,'files',{value:files,configurable:true});await act(async()=>node.dispatchEvent(new window.Event('change',{bubbles:true})));await flush();}
  const png=()=>new window.File([new Uint8Array([137,80,78,71,13,10,26,10])],'selected.png',{type:'image/png'});
  const submit=async()=>{await act(async()=>document.querySelector('.banner-management-form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));await flush();};
  const mutations=()=>calls.filter(c=>c.method!=='get'),close=()=>click('[aria-label="Close dialog"]'),edit=()=>click('[aria-label="Edit banner #7"]'),add=()=>click('.banner-heading-actions .banner-management-button:not(.secondary)');
  try {
    await t.test('Admin and SuperAdmin access the shared page; Customer and opposite-root roles cannot request banners',async()=>{
      for(const role of ['Admin','SuperAdmin']){await mount(role);assert.equal(document.querySelector('main h1').textContent,'Hero Banners Management');assert.match(document.querySelector('.banner-management-count').textContent,/1 matching of 1/);assert.equal(calls.length,1);assert.equal(document.querySelector('.banner-card-images img').src,dto.imageUrl);assert.equal(document.querySelectorAll('.banner-card-images img')[1].src,dto.mobileImageUrl);assert.equal(Boolean(document.querySelector('a[href="/superadmin/admin-management"]')),role==='SuperAdmin');assert(document.querySelector(`a[href="/${role.toLowerCase()}/bundles"]`));}
      await mount('Customer');assert.match(document.querySelector('[role="alert"]').textContent,/do not have access/);assert.equal(calls.length,0);
    });
    await t.test('loading, cancellation, empty and failed complete collections do not invent data',async()=>{
      await mount('Admin',{holdReads:true});assert.equal(document.querySelectorAll('.banner-management-loading span').length,4);const started=[...calls];await mount('Admin',{banners:[]});assert(started.every(c=>c.signal.aborted));assert.match(document.querySelector('.banner-management-empty').textContent,/No banners yet/);assert.match(document.querySelector('.banner-management-count').textContent,/0 matching of 0/);
      await mount('Admin',{errors:{'/api/Admin/Banners':{status:503}}});assert(document.querySelector('.banner-management-panel [role="alert"]'));assert.equal(document.querySelector('.banner-management-count'),null);errors={};await click('.banner-management-panel .banner-management-error button');assert(document.querySelector('.banner-management-card'));
    });
    await t.test('local title/status/position filters retain accurate totals without extra requests',async()=>{
      await mount('Admin',{banners:[dto,{...dto,id:8,title:'Other',contentPosition:'Left',isActive:false}]});await input('#banner-search','missing');assert.match(document.querySelector('.banner-management-empty').textContent,/No banners match/);await input('#banner-search','');await input('#banner-status','inactive');assert.match(document.querySelector('.banner-management-count').textContent,/1 matching of 2/);await input('#banner-filter-position','Right');assert.match(document.querySelector('.banner-management-count').textContent,/0 matching of 2/);assert.equal(calls.length,1);
    });
    await t.test('saved previews preserve overlays, positions, safe literal text and independent image failures',async()=>{
      await mount();await click('[aria-label="View banner #7"]');assert.equal(document.querySelectorAll('.banner-preview').length,2);assert(document.querySelector('[aria-label="Saved banner previews"]'));assert([...document.querySelectorAll('.banner-preview')].every(n=>n.dataset.contentPosition==='right'));assert.match(document.querySelector('.banner-management-details').textContent,/Shop now/);
      const mobile=document.querySelector('.banner-preview.mobile img');await act(async()=>mobile.dispatchEvent(new window.Event('error')));assert(document.querySelector('.banner-preview.mobile [aria-label="Mobile banner: image unavailable"]'));assert(document.querySelector('.banner-preview.desktop img'));assert.match(document.querySelector('.banner-management-details').textContent,/Saved editable subtitle/);
      await close();await edit();await input('[name="title"]','<script>unsafe()</script>');assert.equal(document.querySelector('.banner-preview h4').textContent,'<script>unsafe()</script>');assert.equal(document.querySelector('.banner-preview script'),null);
      for(const position of ['Left','Center','Right']){await input('[name="contentPosition"]',position);assert([...document.querySelectorAll('.banner-preview')].every(n=>n.dataset.contentPosition===position.toLowerCase()));}
    });
    await t.test('creation requires desktop image, validates mobile images and CTA, preserves rejected drafts and supports preview cleanup',async()=>{
      await mount();await add();await submit();assert.equal(mutations().length,0);assert.match(document.querySelector('.banner-management-form [role="alert"]').textContent,/desktop image is required/);await input('[name="title"]','Draft title');
      for(const field of ['image','mobileImage']){await file(field,[new window.File(['not image'],'bad.png',{type:'image/png'})]);assert(document.querySelector(`[name="${field}"]`).getAttribute('aria-invalid')==='true');await submit();assert.equal(mutations().length,0);await file(field,[]);}
      await file('image',[png()]);await file('mobileImage',[png()]);assert.equal(previews.size,2);await click([...document.querySelectorAll('.banner-management-form button')].find(b=>b.textContent==='Discard selected mobile image'));assert.equal(previews.size,2,'Mobile now uses selected desktop; each preview owns its URL');assert.equal(document.querySelector('[name="mobileImage"]').value,'');
      await input('[name="buttonLink"]','javascript:alert(1)');await submit();assert.equal(mutations().length,0);await input('[name="buttonLink"]','/shop');mutationError={status:400,code:'INVALID_BUTTON_LINK',message:'Host rejected',details:{ButtonLink:['Use approved host.']}};await submit();assert.equal(mutations().length,1);assert.equal(document.querySelector('[name="title"]').value,'Draft title');assert.match(document.querySelector('.banner-management-form [role="alert"]').textContent,/Use approved host/);mutationError=null;await submit();assert.equal(banners.length,2);assert.equal(document.querySelector('[role="dialog"]'),null);assert.equal(previews.size,0);assert.match(document.querySelector('.banner-management-count').textContent,/2 matching of 2/);
    });
    await t.test('editing loads saved fields and sends only intentional changes, clear flags and mobile removal',async()=>{
      await mount();await edit();assert.equal(document.querySelector('[name="title"]').value,dto.title);assert.equal(document.querySelector('[name="displayOrder"]').value,'3');await submit();assert.equal(mutations().length,0);await input('[name="subtitle"]','');await submit();assert.deepEqual([...mutations()[0].data.entries()],[['ClearSubtitle','true']]);assert.equal(banners[0].subtitle,null);assert.equal(banners[0].imageUrl,dto.imageUrl);assert.equal(banners[0].displayOrder,3);
      await edit();await file('image',[png()]);await file('mobileImage',[png()]);await input('[name="displayOrder"]','0');await submit();const form=mutations().at(-1).data;assert(form.has('Image'));assert(form.has('MobileImage'));assert.equal(form.get('DisplayOrder'),'0');assert.equal(form.has('Title'),false);assert.match(banners[0].imageUrl,/replaced/);
      await edit();await click('[name="removeMobileImage"]');assert(document.querySelector('[name="mobileImage"]').disabled);assert.match(document.querySelector('.banner-preview.mobile figcaption').textContent,/uses desktop/);await submit();assert.deepEqual([...mutations().at(-1).data.entries()],[['RemoveMobileImage','true']]);assert.equal(banners[0].mobileImageUrl,null);
    });
    await t.test('enable, confirmed disable and deletion refresh actual data; failures do not optimistically change status',async()=>{
      await mount();await click('[aria-label="Disable banner #7"]');assert.match(document.querySelector('.banner-management-confirmation').textContent,/active public Hero feed/);await click('.banner-management-confirmation button:first-child');assert.equal(mutations().length,0);await click('[aria-label="Disable banner #7"]');mutationError={status:400,message:'Rejected'};await click('.banner-management-confirmation button:last-child');assert.equal(banners[0].isActive,true);assert.match(document.querySelector('.banner-management-confirmation [role="alert"]').textContent,/Rejected/);mutationError=null;await click('.banner-management-confirmation button:last-child');assert.equal(banners[0].isActive,false);assert(document.querySelector('[aria-label="Enable banner #7"]'));await click('[aria-label="Enable banner #7"]');await click('.banner-management-confirmation button:last-child');assert.equal(banners[0].isActive,true);await click('[aria-label="Delete banner #7"]');assert.match(document.querySelector('.banner-management-confirmation').textContent,/Products and orders are unaffected/);await click('.banner-management-confirmation button:last-child');assert.equal(banners.length,0);assert.match(document.querySelector('.banner-management-empty').textContent,/No banners yet/);
    });
    await t.test('duplicate submission locks and uncertain/conflicting outcomes require successful fresh reads',async()=>{
      await mount();await edit();await input('[name="title"]','New title');holdMutation=true;await submit();await submit();assert.equal(mutations().length,1);assert(document.querySelector('.banner-management-form fieldset').disabled);await close();assert(document.querySelector('[role="dialog"]'),'Busy dialog remains open');holdMutation=false;await act(async()=>pending.splice(0).forEach(resolve=>resolve()));await flush();assert.equal(document.querySelector('[role="dialog"]'),null);
      for(const failure of [{network:true},{status:409,code:'BANNER_SAVE_CONFLICT'}]){await mount();await edit();await input('[name="title"]','Uncertain');mutationError=failure;await submit();await submit();assert.equal(mutations().length,1);assert(document.querySelector('.banner-management-form button[type="submit"]').disabled);await close();assert(document.querySelector('[aria-label="Edit banner #7"]').disabled);errors={'/api/Admin/Banners':{status:503}};await click('.banner-heading-actions .secondary');assert(document.querySelector('.banner-heading-actions button:not(.secondary)').disabled);errors={};mutationError=null;await click('.banner-management-panel .banner-management-error button');assert(!document.querySelector('[aria-label="Edit banner #7"]').disabled);}
    });
    assert.deepEqual(warnings,[]);
  } finally {console.error=originalError;if(root)await act(async()=>root.unmount());await vite.close();dom.window.close();for(const[name,descriptor]of originals)if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}
});
