import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { setTimeout as delay } from 'node:timers/promises';
import { createApiClient } from '../src/api/apiClient.js';
import { SESSION_KEY } from '../src/utils/auth.js';
import { fixtureServices } from './fixtures/publicApi.js';

test('Brands Management uses verified protected contracts and preserves category/product relationships',async t=>{
  const dom=new JSDOM('<html><body><div id="root"></div></body></html>',{url:'http://localhost/admin/brands',pretendToBeVisual:true});
  const {window}=dom,originals=new Map();
  const globals={window,document:window.document,getComputedStyle:window.getComputedStyle.bind(window),requestAnimationFrame:window.requestAnimationFrame.bind(window),cancelAnimationFrame:window.cancelAnimationFrame.bind(window),IS_REACT_ACT_ENVIRONMENT:true};
  for(const name of ['HTMLElement','HTMLInputElement','HTMLSelectElement','HTMLButtonElement','Element','Node','NodeFilter','MutationObserver','CustomEvent','Event','MouseEvent','KeyboardEvent','FocusEvent','FormData','FileReader','localStorage'])globals[name]=window[name];
  for(const name of ['ResizeObserver','IntersectionObserver'])globals[name]=class{observe(){}unobserve(){}disconnect(){}};
  for(const [name,value]of Object.entries(globals)){originals.set(name,Object.getOwnPropertyDescriptor(globalThis,name));Object.defineProperty(globalThis,name,{value,configurable:true,writable:true});}
  window.scrollTo=()=>{};window.matchMedia=media=>({matches:false,media,addEventListener(){},removeEventListener(){}});
  const previews=new Set();let previewIndex=0;window.URL.createObjectURL=file=>{assert(file instanceof window.File);const url=`blob:http://localhost/brand-${++previewIndex}`;previews.add(url);return url;};window.URL.revokeObjectURL=url=>previews.delete(url);
  const vite=await createServer({server:{middlewareMode:true,ws:false,watch:null},appType:'custom'});
  const {default:React,act}=await import('react'),{createRoot}=await import('react-dom/client'),{default:App}=await vite.ssrLoadModule('/src/App.jsx');
  const originalError=console.error,warnings=[];console.error=(...args)=>{warnings.push(args.join(' '));originalError(...args);};
  const logoUrl='https://egfixture.blob.core.windows.net/storefront-media/brands/logo.png';
  const initial=[{id:4,name:'Gaming Brand',logoUrl,isActive:true,categoryIds:[2,3]},{id:5,name:'Inactive Brand',logoUrl:null,isActive:false,categoryIds:[]}];
  const categoryRecords=[{id:2,name:'Accessories',iconUrl:null},{id:3,name:'Consoles',iconUrl:null},{id:6,name:'Audio',iconUrl:null}];
  const productRecords=[{id:7,brandId:4},{id:8,brandId:5}];
  let root,brands,calls,errors,mutationError,holdReads,holdMutations,pending;
  const details=brand=>({...brand,categories:categoryRecords.filter(category=>brand.categoryIds.includes(category.id)).map(({id,name})=>({id,name}))});
  const client=createApiClient({baseUrl:'https://brands-ui.fixture.test',adapter:async config=>{
    calls.push(config);assert(config.apiAuth);assert.equal(config.headers.get('Authorization'),'Bearer '+window.sessionStorage.getItem(SESSION_KEY));
    const path=new URL(config.url).pathname,read=config.method==='get';
    assert(path.startsWith('/api/Admin/Brands/')||read&&path==='/api/Admin/Categories/GetAll','No product, category or shopping mutations are allowed');assert.notEqual(config.method,'delete');
    if(read&&holdReads||!read&&holdMutations)await new Promise(resolve=>{pending.push(resolve);config.signal.addEventListener('abort',resolve,{once:true});});
    const failure=read?errors[path]:mutationError;
    if(failure)return{config,status:failure.status,headers:{'Content-Type':'application/json'},data:JSON.stringify({success:false,errorCode:failure.code||'UNAVAILABLE',message:failure.message||'Request denied',errors:failure.details})};
    let data;
    if(read){
      if(path==='/api/Admin/Categories/GetAll')data=categoryRecords;
      else if(path==='/api/Admin/Brands/GetAll')data=brands;
      else{assert.match(path,/^\/api\/Admin\/Brands\/GetById\/\d+$/);data=details(brands.find(brand=>brand.id===Number(path.split('/').pop())));}
    }else{
      const id=Number(path.split('/').pop());
      if(config.method==='post'){
        assert.equal(path,'/api/Admin/Brands/Create');assert(config.data instanceof window.FormData);
        const brand={id:9,name:config.data.get('Name'),logoUrl:config.data.has('Logo')?logoUrl:null,isActive:config.data.get('IsActive')==='true',categoryIds:config.data.getAll('CategoryIds').map(Number)};brands.push(brand);data=details(brand);
      }else{
        assert.equal(config.method,'patch');const brand=brands.find(brand=>brand.id===id);
        if(path.includes('/Update/')){
          assert.equal(config.data.has('IsActive'),false,'Editing cannot bypass the activation confirmation');
          assert.equal(config.data.has('RemoveLogo'),false);assert.equal(config.data.has('BrandId'),false);assert.equal(config.data.has('ProductId'),false);
          if(config.data.has('Name'))brand.name=config.data.get('Name');
          if(config.data.has('Logo'))brand.logoUrl=logoUrl.replace('logo.png','replacement.png');
          if(config.data.has('CategoryIds'))brand.categoryIds=config.data.getAll('CategoryIds').map(Number);
          if(config.data.get('ClearCategories')==='true'){assert.equal(config.data.has('CategoryIds'),false);brand.categoryIds=[];}
          data=details(brand);
        }else{assert.match(path,/\/Brands\/(Enable|Disable)\/\d+$/);assert.equal(config.data,undefined);brand.isActive=path.includes('/Enable/');data='Brand status updated successfully';}
      }
    }
    assert.deepEqual(productRecords,[{id:7,brandId:4},{id:8,brandId:5}]);
    return{config,status:200,headers:{'Content-Type':'application/json'},data:JSON.stringify({success:true,data})};
  }});
  const flush=async(ms=65)=>act(async()=>{await delay(ms);});
  async function mount(role='Admin',options={}){
    if(root)await act(async()=>root.unmount());window.sessionStorage.clear();localStorage.clear();
    const jwt='test.'+Buffer.from(JSON.stringify({sub:'brand-manager',name:'Manager',role,exp:Math.floor(Date.now()/1000)+1800})).toString('base64url')+'.test';window.sessionStorage.setItem(SESSION_KEY,jwt);window.history.replaceState({},'',role==='SuperAdmin'?'/superadmin/brands':'/admin/brands');
    brands=structuredClone(options.brands||initial);calls=[];errors=options.errors||{};mutationError=null;holdReads=Boolean(options.holdReads);holdMutations=false;pending=[];
    root=createRoot(document.getElementById('root'));await act(async()=>root.render(React.createElement(React.StrictMode,null,React.createElement(App,{client,services:fixtureServices().services}))));await flush();
  }
  async function click(selector){const node=typeof selector==='string'?document.querySelector(selector):selector;assert(node,'Click target exists');await act(async()=>{node.focus();node.click();});await flush();}
  async function input(selector,value){const node=document.querySelector(selector);assert(node,selector);const prototype=node.tagName==='SELECT'?window.HTMLSelectElement.prototype:window.HTMLInputElement.prototype;await act(async()=>{Object.getOwnPropertyDescriptor(prototype,'value').set.call(node,value);node.dispatchEvent(new window.Event(node.tagName==='SELECT'?'change':'input',{bubbles:true}));});}
  async function file(file){const node=document.querySelector('[name="logo"]');Object.defineProperty(node,'files',{value:file?[file]:[],configurable:true});await act(async()=>node.dispatchEvent(new window.Event('change',{bubbles:true})));await flush();}
  const png=()=>new window.File([new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0])],'logo.png',{type:'image/png'});
  const add=()=>click('.brands-heading-actions .brands-button:not(.secondary)');
  const close=()=>click('[aria-label="Close dialog"]');
  const submit=async()=>{await act(async()=>document.querySelector('.brands-form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));await flush();};
  const mutations=()=>calls.filter(call=>call.method!=='get');
  const selected=()=>[...document.querySelectorAll('[name="categoryIds"]:checked')].map(node=>Number(node.value));
  try{
    await t.test('both administrative roles see actual status/categories/logos and navigation; Customers are denied',async()=>{
      for(const role of ['Admin','SuperAdmin']){
        await mount(role);assert.equal(document.querySelector('main h1').textContent,'Brands Management');assert.equal(document.querySelectorAll('.brands-table tbody tr').length,2);assert.match(document.querySelector('.brands-count').textContent,/2 of 2/);
        assert.equal(document.querySelector('.brands-table img').src,logoUrl);assert(document.querySelector('.managed-brand-logo-fallback'));assert.match(document.querySelector('.brands-table').textContent,/Accessories, Consoles/);assert.deepEqual([...document.querySelectorAll('.brands-table .brands-status')].map(node=>node.textContent),['Active','Inactive']);
        assert.equal(calls.length,2,'StrictMode dispatches each domain only once');assert.equal(mutations().length,0);assert(!document.querySelector('.brands-table').textContent.includes('Description'));assert(!document.querySelector('.brands-table').textContent.includes('Product count'));
        assert(document.querySelector(`.dashboard-nav-item[href="/${role.toLowerCase()}/bundles"]`));assert.equal(Boolean(document.querySelector('.dashboard-nav-item[href="/superadmin/admin-management"]')),role==='SuperAdmin');
      }
      await mount('Customer');assert.match(document.querySelector('[role="alert"]').textContent,/do not have access/);assert.equal(calls.length,0);
    });
    await t.test('loading, unmount cancellation, empty responses and scoped failures/retries remain honest',async()=>{
      await mount('Admin',{holdReads:true});assert(document.querySelector('[aria-label="Loading brands"]'));assert.equal(document.querySelector('.brands-count'),null);assert(document.querySelector('.brands-heading-actions .brands-button:not(.secondary)').disabled);const started=[...calls];await act(async()=>root.unmount());root=null;assert(started.every(call=>call.signal.aborted));
      await mount('Admin',{brands:[]});assert.match(document.querySelector('.brands-empty').textContent,/No brands yet/);assert.match(document.querySelector('.brands-count').textContent,/0 of 0/);
      await mount('Admin',{errors:{'/api/Admin/Brands/GetAll':{status:403}}});assert.match(document.querySelector('[role="alert"]').textContent,/permission/);assert.equal(document.querySelector('.brands-count'),null);errors={};await click('.brands-error button');assert.equal(document.querySelectorAll('.brands-table tbody tr').length,2);
      await mount('Admin',{errors:{'/api/Admin/Categories/GetAll':{status:503}}});assert.match(document.querySelector('.brands-table').textContent,/Category #2/);assert.equal(document.querySelectorAll('.brands-table tbody tr').length,2);
    });
    await t.test('client filters, authoritative details and missing/failed/replaced logo handling work',async()=>{
      await mount();await input('#brand-search',' GAMING ');assert.equal(document.querySelectorAll('.brands-table tbody tr').length,1);await input('#brand-search','');await input('#brand-status','inactive');assert.match(document.querySelector('.brands-table tbody').textContent,/Inactive Brand/);
      await input('#brand-status','');await input('#brand-category-filter','2');assert.match(document.querySelector('.brands-count').textContent,/1 of 2/);
      await act(async()=>document.querySelector('.brands-table img').dispatchEvent(new window.Event('error')));assert(document.querySelector('.managed-brand-logo-fallback'));
      brands[0].logoUrl=logoUrl.replace('logo.png','recovered.png');await click('.brands-heading-actions .secondary');assert.match(document.querySelector('.brands-table img').src,/recovered.png/);
      await click('[aria-label="View Gaming Brand"]');assert.match(document.querySelector('.managed-brand-details').textContent,/Accessories/);assert.match(document.querySelector('.managed-brand-details').textContent,/Consoles/);await close();
      errors={'/api/Admin/Brands/GetById/4':{status:404,message:'Brand no longer exists'}};await click('[aria-label="Edit Gaming Brand"]');assert.match(document.querySelector('.modal-content [role="alert"]').textContent,/Brand no longer exists/);assert.equal(document.querySelector('.brands-form'),null);
    });
    await t.test('creation validates and submits one multipart request with explicit category assignment and optional logo',async()=>{
      await mount();await add();await submit();assert.equal(mutations().length,0);assert(document.getElementById('brand-name-error'));assert(document.querySelector('[name="isActive"]').checked);
      await input('[name="name"]','New Brand');await click('[name="categoryIds"][value="2"]');await click('[name="categoryIds"][value="6"]');await file(png());assert(document.querySelector('.brand-selected-logo img'));holdMutations=true;
      await submit();await submit();assert.equal(mutations().length,1);assert(document.querySelector('button[type="submit"]').disabled);assert.equal(document.querySelectorAll('.brands-table tbody tr').length,2);
      const form=mutations()[0].data;assert(form instanceof window.FormData);assert.deepEqual(form.getAll('CategoryIds'),['2','6']);assert.equal(form.get('IsActive'),'true');assert.equal(form.get('Logo').name,'logo.png');
      await close();assert(document.querySelector('.brands-form'));await act(async()=>{holdMutations=false;for(const release of pending)release();});await flush();assert.equal(document.querySelector('.brands-form'),null);assert.equal(previews.size,0);assert.equal(document.querySelectorAll('.brands-table tbody tr').length,3);assert.match(document.querySelector('.brands-feedback').textContent,/created successfully/);
    });
    await t.test('GIF is supported, SVG/invalid/oversized logos are rejected and duplicate-name failure preserves the draft',async()=>{
      await mount();await add();await input('[name="name"]','Unique Brand');
      for(const invalid of [new window.File(['<svg/>'],'logo.svg',{type:'image/svg+xml'}),new window.File(['<html>error</html>'],'bad.png',{type:'image/png'}),new window.File([new Uint8Array(2*1024*1024+1)],'big.png',{type:'image/png'})]){
        await file(invalid);await submit();assert.equal(mutations().length,0);assert(document.getElementById('brand-logo-error'));assert.equal(document.querySelector('.brand-selected-logo img'),null);
      }
      await file(new window.File(['GIF89a'],'logo.gif',{type:'image/gif'}));await click('[name="categoryIds"][value="2"]');mutationError={status:409,code:'BRAND_NAME_EXISTS',message:'A brand with this name already exists.'};await submit();assert.match(document.getElementById('brand-name-error').textContent,/already exists/);assert.equal(document.querySelector('[name="name"]').value,'Unique Brand');assert.deepEqual(selected(),[2]);assert.equal(document.querySelector('[name="logo"]').files.length,1);
      mutationError=null;await submit();assert.equal(mutations().length,2);assert.equal(document.querySelector('.brands-form'),null);
    });
    await t.test('unrelated name edits preserve categories, logo and activation even when the category lookup fails',async()=>{
      await mount('Admin',{errors:{'/api/Admin/Categories/GetAll':{status:503}}});await click('[aria-label="Edit Gaming Brand"]');assert.equal(document.querySelector('[name="name"]').value,'Gaming Brand');assert.deepEqual(selected(),[2,3]);assert(document.querySelector('.brand-category-choices').disabled);assert.equal(document.querySelector('[name="isActive"]'),null);assert.equal(document.querySelector('[name="removeLogo"]'),null);
      await submit();assert.equal(mutations().length,0);assert.match(document.querySelector('.brands-form [role="alert"]').textContent,/No changes to save/);
      await input('[name="name"]','Renamed Brand');await submit();assert.deepEqual([...mutations()[0].data.entries()],[['Name','Renamed Brand']]);assert.deepEqual(brands[0].categoryIds,[2,3]);assert.equal(brands[0].logoUrl,logoUrl);assert.equal(brands[0].isActive,true);
    });
    await t.test('logo replacement preserves associations and category edits replace the full list or explicitly clear it',async()=>{
      await mount();await click('[aria-label="Edit Gaming Brand"]');await file(png());await submit();assert.deepEqual([...mutations()[0].data.keys()],['Logo']);assert.deepEqual(brands[0].categoryIds,[2,3]);assert.match(document.querySelector('.brands-table img').src,/replacement.png/);
      await click('[aria-label="Edit Gaming Brand"]');await click('[name="categoryIds"][value="2"]');await click('[name="categoryIds"][value="6"]');await submit();assert.deepEqual(mutations()[1].data.getAll('CategoryIds'),['3','6']);assert.deepEqual(brands[0].categoryIds,[3,6]);
      await click('[aria-label="Edit Gaming Brand"]');await click('[name="categoryIds"][value="3"]');await click('[name="categoryIds"][value="6"]');await submit();assert.equal(mutations().length,2);assert.match(document.getElementById('brand-categoryIds-error').textContent,/Confirm removal/);
      await click('[name="confirmClearCategories"]');await submit();assert.deepEqual([...mutations()[2].data.entries()],[['ClearCategories','true']]);assert.deepEqual(brands[0].categoryIds,[]);assert.equal(categoryRecords.length,3);
    });
    await t.test('disabling requires confirmation; cancellation/errors preserve status and successful activation preserves relationships',async()=>{
      await mount();await click('[aria-label="Disable Gaming Brand"]');assert.match(document.querySelector('.brand-activation-confirmation').textContent,/Disable Gaming Brand\?/);assert.match(document.querySelector('.brand-activation-confirmation').textContent,/does not guarantee hiding products/);assert.equal(mutations().length,0);
      await click('.brands-form-actions .secondary');assert.equal(mutations().length,0);assert.equal(brands[0].isActive,true);
      await click('[aria-label="Disable Gaming Brand"]');mutationError={status:409,code:'BRAND_SAVE_CONFLICT',message:'Brand could not be updated.'};await click('.brands-form-actions .brands-button:not(.secondary)');assert.match(document.querySelector('.brand-activation-confirmation [role="alert"]').textContent,/BRAND_SAVE_CONFLICT/);assert.equal(document.querySelector('.brands-table .brands-status').textContent,'Active');
      mutationError=null;holdMutations=true;await click('.brands-form-actions .brands-button:not(.secondary)');assert.equal(document.querySelector('.brands-table .brands-status').textContent,'Active');assert(document.querySelector('.brands-form-actions .brands-button:not(.secondary)').disabled);
      await act(async()=>{holdMutations=false;for(const release of pending)release();});await flush();assert.equal(document.querySelector('.brands-table .brands-status').textContent,'Inactive');assert.deepEqual(brands[0].categoryIds,[2,3]);assert.deepEqual(productRecords,[{id:7,brandId:4},{id:8,brandId:5}]);
      await click('[aria-label="Enable Gaming Brand"]');await click('.brands-form-actions .brands-button:not(.secondary)');assert.equal(document.querySelector('.brands-table .brands-status').textContent,'Active');assert(mutations().every(call=>/\/Brands\/(Enable|Disable)\/4$/.test(new URL(call.url).pathname)));
    });
    await t.test('failed edits retain draft associations and uncertain outcomes require a successful reload before further writes',async()=>{
      await mount();await click('[aria-label="Edit Gaming Brand"]');await click('[name="categoryIds"][value="2"]');mutationError={status:400,code:'INVALID_CATEGORIES',message:'Every CategoryId must exist.'};await submit();assert.deepEqual(selected(),[3]);assert.deepEqual(brands[0].categoryIds,[2,3]);assert.match(document.querySelector('.brands-form [role="alert"]').textContent,/INVALID_CATEGORIES/);
      mutationError={status:500,code:'LOGO_UPLOAD_FAILED'};await submit();assert.match(document.querySelector('.brands-form [role="alert"]').textContent,/Do not repeat/);assert(document.querySelector('button[type="submit"]').disabled);await close();assert(document.querySelector('.brands-heading-actions .brands-button:not(.secondary)').disabled);
      errors={'/api/Admin/Brands/GetAll':{status:503}};await click('.brands-heading-actions .secondary');assert(document.querySelector('.brands-heading-actions .brands-button:not(.secondary)').disabled);errors={};await click('.brands-heading-actions .secondary');assert.equal(document.querySelector('.brands-heading-actions .brands-button:not(.secondary)').disabled,false);assert.equal(mutations().length,2);
    });
    await t.test('brand deletion stays disabled for both roles and no product or category record mutation is sent',async()=>{
      for(const role of ['Admin','SuperAdmin']){await mount(role);assert.match(document.querySelector('#brand-delete-policy').textContent,/clear product brand IDs.*remove category associations/);const controls=document.querySelectorAll('button[aria-label$="unavailable"]');assert.equal(controls.length,2);assert([...controls].every(control=>control.disabled));for(const control of controls)await click(control);assert.equal(mutations().length,0);assert.equal(brands.length,2);}
    });
    assert.deepEqual(warnings,[]);
  }finally{
    if(root)await act(async()=>root.unmount());assert.equal(previews.size,0);console.error=originalError;await vite.close();dom.window.close();for(const [name,descriptor]of originals){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}
  }
});
