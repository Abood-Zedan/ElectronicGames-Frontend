import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { setTimeout as delay } from 'node:timers/promises';
import { createApiClient } from '../src/api/apiClient.js';
import { SESSION_KEY } from '../src/utils/auth.js';
import { fixtureServices } from './fixtures/publicApi.js';

test('Categories Management preserves role protection, contracts, icons and relationship safety through the full app',async t=>{
  const dom=new JSDOM('<html><body><div id="root"></div></body></html>',{url:'http://localhost/admin/categories',pretendToBeVisual:true});
  const {window}=dom, originals=new Map();
  const globals={window,document:window.document,getComputedStyle:window.getComputedStyle.bind(window),requestAnimationFrame:window.requestAnimationFrame.bind(window),cancelAnimationFrame:window.cancelAnimationFrame.bind(window),IS_REACT_ACT_ENVIRONMENT:true};
  for(const name of ['HTMLElement','HTMLInputElement','HTMLButtonElement','Element','Node','NodeFilter','MutationObserver','CustomEvent','Event','MouseEvent','KeyboardEvent','FocusEvent','FormData','FileReader','DOMParser','localStorage'])globals[name]=window[name];
  for(const name of ['ResizeObserver','IntersectionObserver'])globals[name]=class{observe(){}unobserve(){}disconnect(){}};
  for(const [name,value]of Object.entries(globals)){originals.set(name,Object.getOwnPropertyDescriptor(globalThis,name));Object.defineProperty(globalThis,name,{value,configurable:true,writable:true});}
  window.scrollTo=()=>{};window.matchMedia=media=>({matches:false,media,addEventListener(){},removeEventListener(){}});
  let previewIndex=0;const previews=new Set();
  window.URL.createObjectURL=file=>{assert(file instanceof window.File);const url=`blob:http://localhost/category-${++previewIndex}`;previews.add(url);return url;};window.URL.revokeObjectURL=url=>previews.delete(url);
  const vite=await createServer({server:{middlewareMode:true,ws:false,watch:null},appType:'custom'});
  const {default:React,act}=await import('react'),{createRoot}=await import('react-dom/client'),{default:App}=await vite.ssrLoadModule('/src/App.jsx');
  const originalError=console.error,warnings=[];console.error=(...args)=>{warnings.push(args.join(' '));originalError(...args);};
  const iconUrl='https://egfixture.blob.core.windows.net/storefront-media/categories/accessories.png';
  const initial=[{id:2,name:'Accessories',iconUrl},{id:3,name:'Consoles',iconUrl:null}];
  let root,categories,calls,errors,mutationError,holdReads,holdMutations,pending;
  const client=createApiClient({baseUrl:'https://categories-ui.fixture.test',adapter:async config=>{
    calls.push(config);assert(config.apiAuth);assert.equal(config.headers.get('Authorization'),'Bearer '+window.sessionStorage.getItem(SESSION_KEY));
    const path=new URL(config.url).pathname,read=config.method==='get';
    assert(path.startsWith('/api/Admin/Categories/'),'Category page must not call product/brand/shopping endpoints');
    assert.notEqual(config.method,'delete','Approved policy must never dispatch a category DELETE');
    if(read&&holdReads||!read&&holdMutations)await new Promise(resolve=>{pending.push(resolve);config.signal.addEventListener('abort',resolve,{once:true});});
    const failure=read?errors[path]:mutationError;
    if(failure)return{config,status:failure.status,headers:{'Content-Type':'application/json'},data:JSON.stringify({success:false,errorCode:failure.code||'UNAVAILABLE',message:failure.message||'Request denied',errors:failure.details})};
    let data;
    if(read){
      if(path.endsWith('/GetAll'))data=categories;
      else{assert.equal(path,'/api/Admin/Categories/GetById/2');data=categories.find(category=>category.id===2);}
    }else{
      if(config.method==='post'){
        assert(['/api/Admin/Categories/Create','/api/Admin/Categories/CreateWithIcon'].includes(path));
        const multipart=config.data instanceof window.FormData;
        categories.push({id:4,name:multipart?config.data.get('Name'):JSON.parse(config.data).Name,iconUrl:multipart?iconUrl:null});
      }else{
        assert.equal(path,'/api/Admin/Categories/Update/2');assert(['put','patch'].includes(config.method));
        if(config.method==='put')categories[0].name=JSON.parse(config.data).Name;
        else{
          if(config.data.has('Name'))categories[0].name=config.data.get('Name');
          if(config.data.has('Icon'))categories[0].iconUrl=iconUrl.replace('accessories.png','replacement.png');
          if(config.data.get('RemoveIcon')==='true')categories[0].iconUrl=null;
        }
      }
      data='Category saved successfully';
    }
    return{config,status:200,headers:{'Content-Type':'application/json'},data:JSON.stringify({success:true,data})};
  }});
  const flush=async(ms=65)=>act(async()=>{await delay(ms);});
  async function mount(role='Admin',options={}){
    if(root)await act(async()=>root.unmount());window.sessionStorage.clear();localStorage.clear();
    const jwt='test.'+Buffer.from(JSON.stringify({sub:'category-manager',name:'Manager',role,exp:Math.floor(Date.now()/1000)+1800})).toString('base64url')+'.test';
    window.sessionStorage.setItem(SESSION_KEY,jwt);window.history.replaceState({},'',role==='SuperAdmin'?'/superadmin/categories':'/admin/categories');
    categories=structuredClone(options.categories||initial);calls=[];errors=options.errors||{};mutationError=null;holdReads=Boolean(options.holdReads);holdMutations=false;pending=[];
    root=createRoot(document.getElementById('root'));await act(async()=>root.render(React.createElement(React.StrictMode,null,React.createElement(App,{client,services:fixtureServices().services}))));await flush();
  }
  async function click(selector){const node=typeof selector==='string'?document.querySelector(selector):selector;assert(node,'Click target exists');await act(async()=>{node.focus();node.click();});await flush();}
  async function input(selector,value){const node=document.querySelector(selector);assert(node,selector);await act(async()=>{Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(node,value);node.dispatchEvent(new window.Event('input',{bubbles:true}));});}
  async function file(file){const node=document.querySelector('[name="icon"]');Object.defineProperty(node,'files',{value:file?[file]:[],configurable:true});await act(async()=>node.dispatchEvent(new window.Event('change',{bubbles:true})));await flush();}
  const png=()=>new window.File([new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0])],'icon.png',{type:'image/png'});
  const safeSvg=()=>new window.File(['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#EE4C67" d="M0 0h24v24z"/></svg>'],'icon.svg',{type:'image/svg+xml'});
  const add=()=>click('.categories-heading-actions .categories-button:not(.secondary)');
  const close=()=>click('[aria-label="Close dialog"]');
  const submit=async()=>{await act(async()=>document.querySelector('.categories-form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));await flush();};
  const mutations=()=>calls.filter(call=>call.method!=='get');
  try{
    await t.test('both administrative roles see accurate categories, icons and navigation; Customers remain denied',async()=>{
      for(const role of ['Admin','SuperAdmin']){
        await mount(role);assert.equal(document.querySelector('main h1').textContent,'Categories Management');assert.equal(document.querySelectorAll('.categories-table tbody tr').length,2);
        assert.match(document.querySelector('.categories-count').textContent,/2 of 2/);assert.equal(document.querySelector('.categories-table img').src,iconUrl);assert(document.querySelector('.category-icon-fallback'));
        assert(!document.querySelector('.categories-table').textContent.includes('Description'));assert(!document.querySelector('.categories-table').textContent.includes('Product count'));
        assert.equal(calls.length,1,'StrictMode dispatches one GET');assert.equal(mutations().length,0);
        assert(document.querySelector(`.dashboard-nav-item[href="/${role.toLowerCase()}/bundles"]`));
        assert.equal(Boolean(document.querySelector('.dashboard-nav-item[href="/superadmin/admin-management"]')),role==='SuperAdmin');
      }
      await mount('Customer');assert.match(document.querySelector('[role="alert"]').textContent,/do not have access/);assert.equal(calls.length,0);
    });
    await t.test('loading, cancellation, empty envelopes, API errors and retry never fabricate categories',async()=>{
      await mount('Admin',{holdReads:true});assert(document.querySelector('[aria-label="Loading categories"]'));assert.equal(document.querySelector('.categories-count'),null);
      const started=[...calls];await act(async()=>root.unmount());root=null;assert(started.every(call=>call.signal.aborted));
      await mount('Admin',{categories:[]});assert.match(document.querySelector('.categories-empty').textContent,/No categories yet/);assert.match(document.querySelector('.categories-count').textContent,/0 of 0/);
      await mount('Admin',{errors:{'/api/Admin/Categories/GetAll':{status:404,code:'Category is empty'}}});assert(document.querySelector('.categories-empty'));assert.equal(document.querySelector('.categories-error'),null);
      await mount('Admin',{errors:{'/api/Admin/Categories/GetAll':{status:403}}});assert.match(document.querySelector('[role="alert"]').textContent,/permission/);assert.equal(document.querySelector('.categories-count'),null);
      errors={};await click('.categories-error button');assert.equal(document.querySelectorAll('.categories-table tbody tr').length,2);
    });
    await t.test('name search, detail loading and failed icon fallback work without invented relationship data',async()=>{
      await mount();await input('#category-search',' ACCess ');assert.equal(document.querySelectorAll('.categories-table tbody tr').length,1);assert.match(document.querySelector('.categories-count').textContent,/1 of 2/);
      await act(async()=>document.querySelector('.categories-table img').dispatchEvent(new window.Event('error')));assert(document.querySelector('.category-icon-fallback'));
      await click('[aria-label="View Accessories"]');assert.match(document.querySelector('.managed-category-details').textContent,/Accessories/);assert.equal(document.querySelector('.managed-category-details img').src,iconUrl);await close();
      errors={'/api/Admin/Categories/GetById/2':{status:404,message:'Category no longer exists'}};await click('[aria-label="Edit Accessories"]');assert.match(document.querySelector('.modal-content [role="alert"]').textContent,/Category no longer exists/);assert.equal(document.querySelector('.categories-form'),null);
      errors={};await click('.modal-content .categories-error button');assert.equal(document.querySelector('[name="name"]').value,'Accessories');
    });
    await t.test('fallback safely handles arbitrary valid names and recovers when a failed icon is replaced',async()=>{
      for(const name of ['constructor','__proto__','toString']){
        await mount('Admin',{categories:[{id:2,name,iconUrl:null}]});assert(document.querySelector('.category-icon-fallback'));assert.match(document.querySelector('.categories-table tbody').textContent,new RegExp(name));
      }
      categories[0].iconUrl=iconUrl;await click('.categories-heading-actions .secondary');assert.equal(document.querySelector('.categories-table img').src,iconUrl);
      await act(async()=>document.querySelector('.categories-table img').dispatchEvent(new window.Event('error')));assert(document.querySelector('.category-icon-fallback'));
      categories[0].iconUrl=iconUrl.replace('accessories.png','recovered.png');await click('.categories-heading-actions .secondary');assert.match(document.querySelector('.categories-table img').src,/recovered.png/);
    });
    await t.test('JSON creation validates the name, prevents duplicates, ignores close while busy and reloads after confirmed success',async()=>{
      await mount();await add();await input('[name="name"]',' ');await submit();assert.equal(mutations().length,0);assert(document.getElementById('category-name-error'));
      await input('[name="name"]','Headsets');holdMutations=true;await submit();await submit();assert.equal(mutations().length,1);assert(document.querySelector('button[type="submit"]').disabled);
      assert.equal(new URL(mutations()[0].url).pathname,'/api/Admin/Categories/Create');assert.deepEqual(JSON.parse(mutations()[0].data),{Name:'Headsets'});assert.equal(document.querySelectorAll('.categories-table tbody tr').length,2);
      await close();assert(document.querySelector('.categories-form'),'Busy modal cannot be closed accidentally');
      await act(async()=>{holdMutations=false;for(const release of pending)release();});await flush();assert.equal(document.querySelector('.categories-form'),null);assert.equal(document.querySelectorAll('.categories-table tbody tr').length,3);assert.match(document.querySelector('.categories-feedback').textContent,/created successfully/);
    });
    await t.test('icon creation supports raster and static SVG previews and rejects invalid images before dispatch',async()=>{
      for(const icon of [png(),safeSvg()]){
        await mount();await add();await input('[name="name"]','New category');await file(icon);assert.equal(document.querySelector('.category-selected-icon img').alt,`Selected icon: ${icon.name}`);assert.equal(previews.size,1);
        await submit();const call=mutations()[0];assert.equal(new URL(call.url).pathname,'/api/Admin/Categories/CreateWithIcon');assert.deepEqual([...call.data.keys()],['Name','Icon']);assert.equal(call.data.get('Icon').name,icon.name);assert.equal(previews.size,0,'Preview object URLs are released after save');
      }
      await mount();await add();await input('[name="name"]','Invalid icon');
      for(const icon of [new window.File(['<html>Error</html>'],'error.png',{type:'image/png'}),new window.File(['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'],'unsafe.svg',{type:'image/svg+xml'}),new window.File([new Uint8Array(2*1024*1024+1)],'large.png',{type:'image/png'})]){
        await file(icon);await submit();assert.equal(mutations().length,0);assert(document.getElementById('category-icon-error'));assert.equal(document.querySelector('.category-selected-icon img'),null);
      }
      assert.equal(document.querySelector('script'),null);
    });
    await t.test('failed creation preserves fields and selected icons; explicit retry reports actual API errors',async()=>{
      await mount();await add();await input('[name="name"]','Preserved category');await file(png());mutationError={status:400,code:'INVALID_ICON',message:'Unsupported or unsafe icon.'};await submit();
      assert.match(document.querySelector('.categories-form [role="alert"]').textContent,/INVALID_ICON/);assert.equal(document.querySelector('[name="name"]').value,'Preserved category');assert.equal(document.querySelector('[name="icon"]').files.length,1);assert.equal(document.querySelectorAll('.categories-table tbody tr').length,2);
      mutationError=null;await submit();assert.equal(mutations().length,2);assert.equal(document.querySelector('.categories-form'),null);
    });
    await t.test('name-only edit prepopulates detail values, preserves the icon and sends PUT without unsupported properties',async()=>{
      await mount();await click('[aria-label="Edit Accessories"]');assert.equal(document.querySelector('[name="name"]').value,'Accessories');assert.equal(document.querySelector('[name="removeIcon"]').checked,false);
      assert.equal(document.querySelector('.category-current-icon img').src,iconUrl);await submit();assert.equal(mutations().length,0);assert.match(document.querySelector('.categories-form [role="alert"]').textContent,/No changes to save/);
      await input('[name="name"]','Updated Accessories');await submit();const call=mutations()[0];assert.equal(call.method,'put');assert.deepEqual(JSON.parse(call.data),{Name:'Updated Accessories'});assert.equal(categories[0].iconUrl,iconUrl);assert.match(document.querySelector('.categories-table tbody').textContent,/Updated Accessories/);
    });
    await t.test('replacement and explicit icon removal are distinct PATCH operations; cancellation never removes an icon',async()=>{
      await mount();await click('[aria-label="Edit Accessories"]');await file(png());await submit();assert.equal(mutations()[0].method,'patch');assert.deepEqual([...mutations()[0].data.keys()],['Icon']);assert.match(document.querySelector('.categories-table img').src,/replacement.png/);
      await click('[aria-label="Edit Accessories"]');await click('[name="removeIcon"]');assert(document.querySelector('[name="icon"]').disabled);await click('.categories-form-actions .secondary');assert.equal(mutations().length,1);assert(categories[0].iconUrl);
      await click('[aria-label="Edit Accessories"]');await file(png());await click('[name="removeIcon"]');assert.equal(document.querySelector('.category-selected-icon'),null);await submit();assert.deepEqual([...mutations()[1].data.entries()],[['RemoveIcon','true']]);assert.equal(categories[0].iconUrl,null);assert.equal(document.querySelector('.categories-table img'),null);
    });
    await t.test('failed updates retain inputs/icons and uncertain outcomes stay blocked until a successful reload',async()=>{
      await mount();await click('[aria-label="Edit Accessories"]');await input('[name="name"]','Keep this name');mutationError={status:400,code:'INVALID_NAME',message:'Name rejected',details:{Name:['Name rejected']}};await submit();assert.equal(document.querySelector('[name="name"]').value,'Keep this name');assert.match(document.getElementById('category-name-error').textContent,/Name rejected/);assert.equal(categories[0].name,'Accessories');assert.equal(categories[0].iconUrl,iconUrl);
      mutationError={status:500,code:'ICON_UPLOAD_FAILED'};await submit();assert.match(document.querySelector('.categories-form [role="alert"]').textContent,/Do not repeat/);assert(document.querySelector('button[type="submit"]').disabled);await close();assert(document.querySelector('.categories-heading-actions .categories-button:not(.secondary)').disabled);
      errors={'/api/Admin/Categories/GetAll':{status:503}};await click('.categories-heading-actions .secondary');assert(document.querySelector('.categories-heading-actions .categories-button:not(.secondary)').disabled);
      errors={};await click('.categories-heading-actions .secondary');assert.equal(document.querySelector('.categories-heading-actions .categories-button:not(.secondary)').disabled,false);assert.equal(mutations().length,2);
    });
    await t.test('unsafe deletion remains disabled for both roles and never dispatches DELETE or relationship mutations',async()=>{
      for(const role of ['Admin','SuperAdmin']){
        await mount(role);assert.match(document.querySelector('#category-delete-policy').textContent,/also delete associated products.*brand-category links/);
        const buttons=document.querySelectorAll('button[aria-label$="unavailable"]');assert.equal(buttons.length,2);assert([...buttons].every(button=>button.disabled));
        for(const button of buttons)await click(button);assert.equal(mutations().length,0);assert.equal(categories.length,2);
      }
    });
    assert.deepEqual(warnings,[]);
  }finally{
    if(root)await act(async()=>root.unmount());assert.equal(previews.size,0);console.error=originalError;await vite.close();dom.window.close();
    for(const [name,descriptor]of originals){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}
  }
});
