import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { setTimeout as delay } from 'node:timers/promises';
import { createApiClient } from '../src/api/apiClient.js';
import { SESSION_KEY } from '../src/utils/auth.js';
import { fixtureServices } from './fixtures/publicApi.js';
import { money } from '../src/utils/catalog.js';

test('Products Management uses actual contracts through the protected app and centralized transport', async t => {
  const dom = new JSDOM('<html><body><div id="root"></div></body></html>', { url: 'http://localhost/admin/products', pretendToBeVisual: true });
  const { window } = dom;
  const originals = new Map();
  const globals = { window, document: window.document, getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: window.requestAnimationFrame.bind(window), cancelAnimationFrame: window.cancelAnimationFrame.bind(window), IS_REACT_ACT_ENVIRONMENT: true };
  for (const name of ['HTMLElement','HTMLInputElement','HTMLTextAreaElement','HTMLSelectElement','HTMLButtonElement','Element','Node','NodeFilter','MutationObserver','CustomEvent','Event','MouseEvent','KeyboardEvent','FocusEvent','FormData','FileReader','localStorage']) globals[name] = window[name];
  for (const name of ['ResizeObserver','IntersectionObserver']) globals[name] = class { observe() {} unobserve() {} disconnect() {} };
  for (const [name,value] of Object.entries(globals)) { originals.set(name,Object.getOwnPropertyDescriptor(globalThis,name)); Object.defineProperty(globalThis,name,{value,configurable:true,writable:true}); }
  window.scrollTo = () => {};
  const previewUrls = new Set(); let previewIndex = 0;
  window.URL.createObjectURL = file => { assert(file instanceof window.File); const url = `blob:http://localhost/preview-${++previewIndex}`; previewUrls.add(url); return url; };
  window.URL.revokeObjectURL = url => previewUrls.delete(url);
  window.matchMedia = media => ({ matches:false,media,addEventListener(){},removeEventListener(){} });
  const vite = await createServer({ server:{middlewareMode:true,ws:false,watch:null},appType:'custom' });
  const { default:React,act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { default:App } = await vite.ssrLoadModule('/src/App.jsx');
  const originalError = console.error, warnings = [];
  console.error = (...args) => { warnings.push(args.join(' ')); originalError(...args); };
  const initial = [
    { id:7,name:'Controller',description:'Wireless controller',price:199.99,discount:12.5,quantity:3,condition:2,brandId:4,mainImageUrl:null,subImagesUrl:[] },
    { id:8,name:'Console',description:'Console description',price:1000,discount:0,quantity:0,condition:1,brandId:null,mainImageUrl:null,subImagesUrl:[] },
  ];
  let root, products, calls, errors, mutationError, holdReads, holdMutations, pending;
  const categories = [{ id:2,name:'Accessories',iconUrl:null }];
  const brands = [{ id:4,name:'Active Brand',isActive:true,categoryIds:[2],logoUrl:null },{ id:9,name:'Inactive Brand',isActive:false,categoryIds:[],logoUrl:null }];
  const client = createApiClient({ baseUrl:'https://products-ui.fixture.test',adapter:async config => {
    calls.push(config);
    assert(config.apiAuth, 'Management requests require centralized authentication');
    assert.equal(config.headers.get('Authorization'),'Bearer '+window.sessionStorage.getItem(SESSION_KEY));
    const path = new URL(config.url).pathname, read = config.method === 'get';
    if (read && holdReads || !read && holdMutations) await new Promise(resolve => { pending.push(resolve); config.signal.addEventListener('abort',resolve,{once:true}); });
    const failure = read ? errors[path] : mutationError;
    if (failure?.network) throw new Error('Lost upload response');
    if (failure) return { config,status:failure.status,headers:{'Content-Type':'application/json'},data:JSON.stringify({success:false,errorCode:failure.code || 'FIXTURE_FAILURE',message:failure.message || 'Request denied'}) };
    let data;
    if (read) {
      if (path === '/api/Admin/Products/GetAll') data = products;
      else if (path.startsWith('/api/Admin/Products/GetById/')) data = products.find(product => product.id === Number(path.split('/').pop()));
      else if (path === '/api/Admin/Categories/GetAll') data = categories;
      else if (path === '/api/Admin/Brands/GetAll') data = brands;
      else assert.fail('Unexpected GET '+path);
    } else {
      if (config.method === 'post' && /^\/api\/Admin\/Products\/\d+\/images$/.test(path)) {
        assert.deepEqual([...new Set(config.data.keys())], ['images']);
        const product = products.find(item => item.id === Number(path.split('/').at(-2)));
        assert(product); for (const file of config.data.getAll('images')) { assert(file instanceof window.File); product.subImagesUrl.push(`https://egfixture.blob.core.windows.net/storefront-media/products/upload-${product.subImagesUrl.length + 1}.png`); }
      } else if (config.method === 'post') {
        assert.equal(path,'/api/Admin/Products/Create');
        products.push({...initial[0],id:10,name:config.data.get('Name')});
      } else if (config.method === 'patch') {
        assert.equal(path,'/api/Admin/Products/Update/7');
        if (config.data.has('Quantity')) products[0].quantity=Number(config.data.get('Quantity'));
      } else { assert.equal(config.method,'delete'); assert.equal(path,'/api/Admin/Products/Remove/7'); products=products.filter(product=>product.id!==7); }
      data='Product saved successfully';
    }
    return {config,status:200,headers:{'Content-Type':'application/json'},data:JSON.stringify({success:true,data})};
  }});
  const flush = async (ms=65) => act(async()=>{await delay(ms);});
  async function mount(role='Admin',options={}) {
    if(root) await act(async()=>root.unmount());
    window.sessionStorage.clear();localStorage.clear();
    const jwt='test.'+Buffer.from(JSON.stringify({sub:'manager',name:'Manager',role,exp:Math.floor(Date.now()/1000)+1800})).toString('base64url')+'.test';
    window.sessionStorage.setItem(SESSION_KEY,jwt);
    window.history.replaceState({},'',role==='SuperAdmin'?'/superadmin/products':'/admin/products');
    products=structuredClone(options.products || initial); calls=[]; errors=options.errors || {}; mutationError=null; holdReads=Boolean(options.holdReads);holdMutations=false;pending=[];
    root=createRoot(document.getElementById('root'));
    await act(async()=>root.render(React.createElement(React.StrictMode,null,React.createElement(App,{client,services:fixtureServices().services}))));await flush();
  }
  async function click(selector) {const element=typeof selector==='string'?document.querySelector(selector):selector;assert(element,'Click target exists');await act(async()=>element.click());await flush();}
  async function input(name,value) {
    const element=document.querySelector(`[name="${name}"]`);assert(element,name);
    const prototype=element.tagName==='SELECT'?window.HTMLSelectElement.prototype:element.tagName==='TEXTAREA'?window.HTMLTextAreaElement.prototype:window.HTMLInputElement.prototype;
    await act(async()=>{Object.getOwnPropertyDescriptor(prototype,'value').set.call(element,value);element.dispatchEvent(new window.Event(element.tagName==='SELECT'?'change':'input',{bubbles:true}));});
  }
  async function files(name,list) { const element=document.querySelector(`[name="${name}"]`);Object.defineProperty(element,'files',{value:list,configurable:true});await act(async()=>element.dispatchEvent(new window.Event('change',{bubbles:true})));await flush(); }
  const png=()=>new window.File([new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0])],'photo.png',{type:'image/png'});
  const add=()=>click('.products-heading-actions .products-button:not(.secondary)');
  const submit=async()=>{await act(async()=>document.querySelector('.products-form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));await flush();};
  const mutations=()=>calls.filter(config=>config.method!=='get');
  async function completeCreate() {
    await input('name','New Controller');await input('description','New description');await input('price','250.50');await input('discount','10');await input('quantity','5');await input('categoryId','2');await input('brandId','4');await files('mainImage',[png()]);
  }
  try {
    await t.test('Admin and SuperAdmin load the complete catalog, prices, stock and missing images; Customers are denied',async()=>{
      for(const role of ['Admin','SuperAdmin']) {
        await mount(role);
        assert.equal(document.querySelector('main h1').textContent,'Products Management');
        assert.equal(document.querySelectorAll('.products-table tbody tr').length,2);
        const text=document.querySelector('.products-table').textContent;
        for(const value of ['Controller','Active Brand','12.5%',money(199.99),money(174.99),'In Stock','Out of Stock','Not provided by API']) assert(text.includes(value),value);
        assert.equal(document.querySelectorAll('.products-table [role="img"]').length,2);
        assert(!text.includes('Low Stock'));assert.equal(calls.length,3,'StrictMode must not duplicate dispatch');assert.equal(mutations().length,0);
        assert.equal(Boolean(document.querySelector('.dashboard-nav-item[href="/superadmin/admin-management"]')),role==='SuperAdmin');
        assert(document.querySelector(`.dashboard-nav-item[href="/${role.toLowerCase()}/bundles"]`));
      }
      await mount('Customer');assert.match(document.querySelector('[role="alert"]').textContent,/do not have access/);assert.equal(calls.length,0);
    });
    await t.test('loading, empty responses, scoped errors and retry do not fabricate products',async()=>{
      await mount('Admin',{holdReads:true});assert(document.querySelector('[aria-label="Loading products"]'));assert.equal(document.querySelector('.products-count'),null);
      const pendingCalls=[...calls];await act(async()=>root.unmount());root=null;assert(pendingCalls.every(call=>call.signal.aborted));
      await mount('Admin',{products:[]});assert.match(document.querySelector('.products-empty').textContent,/No products yet/);assert.match(document.querySelector('.products-count').textContent,/0 of 0/);
      await mount('Admin',{errors:{'/api/Admin/Products/GetAll':{status:404,code:'Products is empty'}}});assert(document.querySelector('.products-empty'));assert.equal(document.querySelector('[role="alert"]'),null);
      await mount('Admin',{errors:{'/api/Admin/Products/GetAll':{status:403}}});assert.match(document.querySelector('[role="alert"]').textContent,/permission/);assert.equal(document.querySelector('.products-table'),null);
      errors={};await click('.products-error button');assert.equal(document.querySelectorAll('.products-table tbody tr').length,2);
      await mount('Admin',{errors:{'/api/Admin/Brands/GetAll':{status:503}}});assert.equal(document.querySelectorAll('.products-table tbody tr').length,2);assert.match(document.querySelector('.products-table').textContent,/Brand #4/);
    });
    await t.test('client-side filters and details retain real values and do not offer unsupported image deletion',async()=>{
      await mount();await input('search','controller');assert.equal(document.querySelectorAll('.products-table tbody tr').length,1);
      await input('search','');await input('stock','out');assert.match(document.querySelector('.products-table tbody').textContent,/Console/);
      await input('stock','');await input('brand','4');assert.equal(document.querySelectorAll('.products-table tbody tr').length,1);
      await click('[aria-label="View Controller"]');assert.match(document.querySelector('.managed-product-details').textContent,/Wireless controller/);
      assert.match(document.querySelector('.products-facts').textContent,/Not provided by the product API/);
      assert.equal(document.querySelector('[aria-label*="Delete image"]'),null);await click('[aria-label="Close product dialog"]');
    });
    await t.test('create validates fields and images, submits multipart once and refreshes only after confirmed success',async()=>{
      await mount();await add();await submit();assert.equal(mutations().length,0);assert(document.getElementById('error-mainImage'));assert(document.getElementById('error-categoryId'));
      assert(![...document.querySelector('[name="brandId"]').options].some(option=>option.textContent==='Inactive Brand'));
      await completeCreate();await files('mainImage',[new window.File(['<html>'], 'bad.png',{type:'image/png'})]);await submit();assert.equal(mutations().length,0);assert.match(document.getElementById('error-mainImage').textContent,/file content/);
      await files('mainImage',[png()]);await files('subImages',[png()]);await files('subImages',[png()]);assert.equal(document.querySelectorAll('.products-image-gallery img').length,3);holdMutations=true;
      await submit();await submit();assert.equal(mutations().length,1);assert(document.querySelector('button[type="submit"]').disabled);assert.equal(document.querySelector('.products-table tbody').children.length,2);
      const form=mutations()[0].data;assert(form instanceof window.FormData);assert.equal(form.get('CategoryId'),'2');assert.equal(form.get('BrandId'),'4');assert.equal(form.getAll('SubImages').length,2);
      await act(async()=>{holdMutations=false;for(const release of pending)release();});await flush();
      assert.equal(document.querySelector('.products-dialog'),null);assert.equal(previewUrls.size,0,'Preview URLs are released on close');assert.equal(document.querySelectorAll('.products-table tbody tr').length,3);assert.match(document.querySelector('.products-feedback').textContent,/created successfully/);
    });
    await t.test('failed creation preserves entered fields and selected files for a deliberate retry',async()=>{
      await mount();await add();await completeCreate();mutationError={status:400,code:'INVALID_BRAND',message:'Brand must exist and be active.'};
      await submit();assert.match(document.querySelector('.products-form [role="alert"]').textContent,/Brand must exist/);assert.equal(document.querySelector('[name="name"]').value,'New Controller');
      assert.equal(document.querySelector('[name="mainImage"]').files.length,1);assert.equal(document.querySelectorAll('.products-table tbody tr').length,2);
      mutationError=null;await submit();assert.equal(mutations().length,2);assert.equal(document.querySelector('.products-dialog'),null);
    });
    await t.test('edit loads details, preserves unknown category/fields and separates gallery uploads from main-image and stock changes',async()=>{
      await mount();await click('[aria-label="Edit Controller"]');assert.equal(document.querySelector('[name="name"]').value,'Controller');assert.equal(document.querySelector('[name="price"]').value,'199.99');
      assert.equal(document.querySelector('[name="categoryId"]').value,'');assert.match(document.querySelector('[name="categoryId"] option').textContent,/Keep current category/);
      assert.equal(document.querySelector('[name="subImages"]'),null);
      await input('quantity','0');await input('brandId','');await files('mainImage',[png()]);await submit();
      const call=mutations()[0];assert.equal(call.method,'patch');assert.deepEqual([...call.data.keys()],['Quantity','ClearBrand','MainImage']);assert.equal(call.data.has('SubImages'),false);
      assert.equal(call.data.get('Quantity'),'0');assert.equal(document.querySelector('.products-dialog'),null);assert.match(document.querySelector('.products-table tbody tr').textContent,/Out of Stock/);
    });
    await t.test('dedicated upload accumulates picker selections, discards unsaved files, preserves product data and reloads saved gallery',async()=>{
      for (const role of ['Admin','SuperAdmin']) {
        await mount(role); const before=structuredClone(products[0]); await click('[aria-label="Add images to Controller"]');
        assert.match(document.querySelector('.products-dialog').textContent,/does not expose image IDs/); assert.equal(document.querySelector('[name="mainImage"]'),null); assert.equal(document.querySelector('[name="name"]'),null);
        await submit(); assert.equal(mutations().length,0); assert.match(document.querySelector('[role="alert"]').textContent,/at least one/);
        await files('subImages',[png()]); await files('subImages',[png()]); assert.equal(document.querySelectorAll('.products-selected-sub-image').length,2);
        await click('[aria-label="Discard selected image 1: photo.png"]'); assert.equal(document.querySelectorAll('.products-selected-sub-image').length,1); assert.equal(previewUrls.size,1);
        await files('subImages',[new window.File(['error'],'bad.png',{type:'image/png'})]); await submit(); assert.equal(mutations().length,0); assert.match(document.querySelector('[role="alert"]').textContent,/file content/);
        await click('[aria-label="Discard selected image 2: bad.png"]'); await files('subImages',[png()]);
        mutationError={status:400,code:'INVALID_IMAGE',message:'Image rejected'}; await submit(); assert.equal(document.querySelectorAll('.products-selected-sub-image').length,2); assert.equal(products[0].subImagesUrl.length,0);
        mutationError=null; holdMutations=true; await submit(); await submit(); assert.equal(mutations().length,2); assert(document.querySelector('button[type="submit"]').disabled); await click('[aria-label="Close product dialog"]'); assert(document.querySelector('.products-dialog'));
        await act(async()=>{holdMutations=false;pending.splice(0).forEach(resolve=>resolve());}); await flush();
        const upload=mutations().at(-1); assert.equal(upload.method,'post'); assert(upload.url.endsWith('/Products/7/images')); assert.equal(upload.data.getAll('images').length,2); assert.equal(upload.data.has('SubImages'),false);
        assert.deepEqual({...products[0],subImagesUrl:[]},before); assert.equal(products[0].subImagesUrl.length,2); assert.equal(document.querySelectorAll('.managed-product-details .products-image-gallery img').length,2); assert.equal(previewUrls.size,0);
        assert.equal(document.querySelector('[aria-label*="Delete image"]'),null); assert(calls.filter(call=>call.method==='get'&&call.url.endsWith('/GetById/7')).length>=2); assert(calls.at(-1).method==='get');
      }
    });
    await t.test('failed post-upload refresh retries only GET; uncertain append never repeats and requires a successful catalog reload',async()=>{
      await mount(); await click('[aria-label="Add images to Controller"]'); await files('subImages',[png()]); errors={'/api/Admin/Products/GetById/7':{status:503}}; await submit(); assert.equal(mutations().length,1); assert.match(document.querySelector('.products-dialog [role="alert"]').textContent,/could not|denied|Request/i); errors={}; await click('.products-dialog .products-error button'); assert.equal(mutations().length,1); assert(document.querySelector('.managed-product-details')); assert.equal(products[0].subImagesUrl.length,1);
      for(const failure of [{network:true},{status:503,code:'MEDIA_UNAVAILABLE'}]){
        await mount(); await click('[aria-label="Add images to Controller"]'); await files('subImages',[png()]); mutationError=failure; await submit(); await submit(); assert.equal(mutations().length,1); assert(document.querySelector('button[type="submit"]').disabled); assert.equal(document.querySelectorAll('.products-selected-sub-image').length,1); await click('[aria-label="Close product dialog"]'); assert(document.querySelector('[aria-label="Add images to Controller"]').disabled);
        errors={'/api/Admin/Products/GetAll':{status:503}}; await click('.products-heading-actions .secondary'); assert(document.querySelector('.products-heading-actions button:not(.secondary)').disabled); errors={}; mutationError=null; await click('.products-panel .products-error button'); assert(!document.querySelector('[aria-label="Add images to Controller"]').disabled);
      }
    });
    await t.test('deletion requires explicit confirmation, supports cancellation and retains products on failure',async()=>{
      await mount();await click('[aria-label="Delete Controller"]');assert.match(document.querySelector('.products-dialog').textContent,/Delete Controller\?/);assert.equal(mutations().length,0);
      await click('.products-form-actions .secondary');assert.equal(mutations().length,0);assert.equal(document.querySelectorAll('.products-table tbody tr').length,2);
      await click('[aria-label="Delete Controller"]');mutationError={status:409,code:'PRODUCT_DELETE_CONFLICT',message:'Product could not be removed.'};await click('.products-form-actions .products-button:not(.secondary)');
      assert.match(document.querySelector('.products-dialog [role="alert"]').textContent,/PRODUCT_DELETE_CONFLICT/);assert.equal(document.querySelectorAll('.products-table tbody tr').length,2);
      mutationError=null;await click('.products-form-actions .products-button:not(.secondary)');assert.equal(document.querySelectorAll('.products-table tbody tr').length,1);assert.equal(document.querySelector('.products-dialog'),null);
    });
    await t.test('edit rejects no-op saves, retains input on failure and handles unavailable detail/category reads',async()=>{
      await mount();await click('[aria-label="Edit Controller"]');await submit();
      assert.match(document.querySelector('.products-form [role="alert"]').textContent,/No changes to save/);assert.equal(mutations().length,0);
      await input('name','Updated Controller');mutationError={status:400,code:'INVALID_PRODUCT_CONDITION',message:'Condition must be 1 (New) or 2 (Used).'};await submit();
      assert.equal(document.querySelector('[name="name"]').value,'Updated Controller');assert.match(document.querySelector('.products-form [role="alert"]').textContent,/INVALID_PRODUCT_CONDITION/);
      assert.match(document.querySelector('.products-table tbody').textContent,/Controller/);assert.equal(document.querySelector('.products-feedback'),null);
      await click('[aria-label="Close product dialog"]');errors={'/api/Admin/Products/GetById/7':{status:404,message:'Product no longer exists'}};
      await click('[aria-label="View Controller"]');assert.match(document.querySelector('.products-dialog [role="alert"]').textContent,/Product no longer exists/);assert.equal(document.querySelector('.managed-product-details'),null);
      await mount('Admin',{errors:{'/api/Admin/Categories/GetAll':{status:503}}});await add();assert(document.querySelector('button[type="submit"]').disabled);
      assert.match(document.querySelector('.products-form').textContent,/Categories could not load/);errors={};await click(document.querySelector('[name="categoryId"]').parentElement.querySelector('button'));assert.equal(document.querySelector('button[type="submit"]').disabled,false);
    });
    await t.test('ambiguous mutations cannot be repeated until a successful catalog reload',async()=>{
      await mount();await click('[aria-label="Delete Controller"]');mutationError={status:503,message:'Response lost'};await click('.products-form-actions .products-button:not(.secondary)');
      assert.match(document.querySelector('.products-dialog [role="alert"]').textContent,/Do not repeat/);assert(document.querySelector('.products-form-actions .products-button:not(.secondary)').disabled);
      await click('.products-form-actions .secondary');assert(document.querySelector('.products-heading-actions .products-button:not(.secondary)').disabled);
      errors={'/api/Admin/Products/GetAll':{status:503}};await click('.products-heading-actions .secondary');assert(document.querySelector('.products-heading-actions .products-button:not(.secondary)').disabled);
      errors={};await click('.products-heading-actions .secondary');assert.equal(document.querySelector('.products-heading-actions .products-button:not(.secondary)').disabled,false);assert.equal(mutations().length,1);
    });
    assert.deepEqual(warnings,[]);
  } finally {
    if(root) await act(async()=>root.unmount());console.error=originalError;await vite.close();dom.window.close();
    for(const [name,descriptor] of originals){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}
  }
});
