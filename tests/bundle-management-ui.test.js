import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { setTimeout as delay } from 'node:timers/promises';
import { createApiClient } from '../src/api/apiClient.js';
import { SESSION_KEY } from '../src/utils/auth.js';
import { fixtureServices } from './fixtures/publicApi.js';
import { adminBundleDto, adminBundlePage, componentProductDtos, bundleCategoryDtos } from './fixtures/adminBundles.js';

test('Bundles Management uses protected contracts, preserves components and stock, and safely manages images and visibility', async t => {
  const dom = new JSDOM('<html><body><div id="root"></div></body></html>', { url: 'http://localhost/admin/bundles', pretendToBeVisual: true });
  const { window } = dom, originals = new Map();
  const globals = { window, document: window.document, getComputedStyle: window.getComputedStyle.bind(window), requestAnimationFrame: window.requestAnimationFrame.bind(window), cancelAnimationFrame: window.cancelAnimationFrame.bind(window), IS_REACT_ACT_ENVIRONMENT: true };
  for (const name of ['HTMLElement','HTMLInputElement','HTMLSelectElement','HTMLTextAreaElement','HTMLButtonElement','Element','Node','NodeFilter','MutationObserver','CustomEvent','Event','MouseEvent','KeyboardEvent','FocusEvent','FormData','FileReader','localStorage']) globals[name] = window[name];
  for (const name of ['ResizeObserver','IntersectionObserver']) globals[name] = class { observe() {} unobserve() {} disconnect() {} };
  for (const [name, value] of Object.entries(globals)) { originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name)); Object.defineProperty(globalThis, name, { value, configurable: true, writable: true }); }
  window.scrollTo = () => {}; window.matchMedia = media => ({ matches: false, media, addEventListener() {}, removeEventListener() {} });
  const previews = new Set(); let index = 0; window.URL.createObjectURL = () => { const url = 'blob:http://localhost/bundle-preview-' + ++index; previews.add(url); return url; }; window.URL.revokeObjectURL = url => previews.delete(url);
  const vite = await createServer({ server: { middlewareMode: true, ws: false, watch: null }, appType: 'custom' });
  const { default: React, act } = await import('react'), { createRoot } = await import('react-dom/client'), { default: App } = await vite.ssrLoadModule('/src/App.jsx');
  const originalError = console.error, warnings = []; console.error = (...args) => { warnings.push(args.join(' ')); originalError(...args); };
  let root, bundles, calls, errors, mutationError, holdPaths, holdMutations, pending;
  const products = structuredClone(componentProductDtos), historicalOrders = [{ bundleId: 8, name: 'Historical bundle', unitPrice: 129.99, quantity: 2, image: adminBundleDto.imageUrl }];
  const client = createApiClient({ baseUrl: 'https://bundle-management-ui.fixture.test', adapter: async config => {
    calls.push(config); assert(config.apiAuth); assert.equal(config.headers.get('Authorization'), 'Bearer ' + window.sessionStorage.getItem(SESSION_KEY));
    const url = new URL(config.url), path = url.pathname, read = config.method === 'get';
    assert(path.startsWith('/api/Admin/Bundles/') || read && ['/api/Admin/Products/GetAll','/api/Admin/Categories/GetAll'].includes(path), 'No public bundle, product mutation, cart, wishlist or order requests');
    if (read && holdPaths.has(path) || !read && holdMutations) await new Promise(resolve => { pending.push(resolve); config.signal?.addEventListener('abort', resolve, { once: true }); });
    const failure = read ? errors[path] : mutationError;
    if (failure?.network) throw new Error('Lost response');
    if (failure) return { config, status: failure.status, headers: {}, data: JSON.stringify({ success: false, errorCode: failure.code || 'UNAVAILABLE', message: failure.message || 'Request denied', errors: failure.details }) };
    let data;
    if (read) {
      if (path === '/api/Admin/Products/GetAll') data = products;
      else if (path === '/api/Admin/Categories/GetAll') data = bundleCategoryDtos;
      else if (path.endsWith('/GetAll')) { const page = Number(url.searchParams.get('PageNumber')); assert.equal(url.searchParams.get('PageSize'), '20'); data = adminBundlePage(bundles.slice((page - 1) * 20, page * 20), bundles.length, page); }
      else { assert.match(path, /\/GetById\/\d+$/); data = bundles.find(bundle => bundle.id === Number(path.split('/').pop())); assert(data); }
    } else if (config.method === 'post' || config.method === 'patch' && path.includes('/Update/')) {
      assert(config.data instanceof window.FormData); const form = config.data;
      const allowed = new Set(['Name','Description','Price','CategoryId','IsActive','ShowOnHome','DisplayOrder','ExpiryDate','ClearExpiryDate','Image','RemoveImage','SubImages','Items']); for (const key of form.keys()) assert(allowed.has(key), key);
      let bundle;
      if (config.method === 'post') { assert.equal(path, '/api/Admin/Bundles/Create'); bundle = { ...structuredClone(adminBundleDto), id: 99, name: '', description: '', price: 1, categoryId: 2, imageUrl: null, subImages: [], items: [], version: 1, showOnHome: false, displayOrder: 0, expiryDate: null }; bundles.push(bundle); }
      else { bundle = bundles.find(bundle => bundle.id === Number(path.split('/').pop())); assert.equal(form.has('IsActive'), false); bundle.version++; }
      for (const [key, field] of [['Name','name'],['Description','description'],['Price','price'],['CategoryId','categoryId'],['DisplayOrder','displayOrder']]) if (form.has(key)) bundle[field] = ['Price','CategoryId','DisplayOrder'].includes(key) ? Number(form.get(key)) : form.get(key);
      if (form.has('ShowOnHome')) bundle.showOnHome = form.get('ShowOnHome') === 'true';
      if (form.has('IsActive')) { bundle.isActive = form.get('IsActive') === 'true'; bundle.availability = bundle.isActive ? 'Available' : 'Unavailable'; bundle.availableQuantity = bundle.isActive ? 2 : 0; bundle.canAddToCart = bundle.isActive; bundle.deactivationReason = bundle.isActive ? null : 'Disabled'; }
      if (form.has('ExpiryDate')) bundle.expiryDate = form.get('ExpiryDate'); if (form.get('ClearExpiryDate') === 'true') bundle.expiryDate = null;
      if (form.has('Items')) bundle.items = JSON.parse(form.get('Items')).map(item => { const product = products.find(product => product.id === item.ProductId); assert(product); return { productId: item.ProductId, quantity: item.Quantity, productName: product.name, imageUrl: null, isDeleted: false }; });
      if (form.has('Image')) bundle.imageUrl = adminBundleDto.imageUrl.replace('main.png','replacement.png'); if (form.get('RemoveImage') === 'true') bundle.imageUrl = null;
      for (const file of form.getAll('SubImages')) bundle.subImages.push({ id: 32 + bundle.subImages.length, imageUrl: adminBundleDto.imageUrl.replace('main.png',file.name) });
      data = bundle;
    } else if (config.method === 'patch') {
      assert.match(path, /\/Bundles\/(Enable|Disable)\/\d+$/); assert.equal(config.data, undefined); const bundle = bundles.find(bundle => bundle.id === Number(path.split('/').pop())); bundle.isActive = path.includes('/Enable/'); bundle.availability = bundle.isActive ? 'Available' : 'Unavailable'; bundle.availableQuantity = bundle.isActive ? 2 : 0; bundle.canAddToCart = bundle.isActive; bundle.deactivationReason = bundle.isActive ? null : 'Disabled'; data = bundle;
    } else {
      assert.equal(config.method, 'delete'); if (path.includes('/images/')) { const parts = path.split('/'), bundle = bundles.find(bundle => bundle.id === Number(parts.at(-3))); bundle.subImages = bundle.subImages.filter(image => image.id !== Number(parts.at(-1))); data = 'Bundle image deleted.'; }
      else { assert.match(path, /\/Remove\/\d+$/); bundles = bundles.filter(bundle => bundle.id !== Number(path.split('/').pop())); data = 'Bundle deleted.'; }
    }
    assert.deepEqual(products, componentProductDtos, 'No product price, stock, category or brand mutations'); assert.deepEqual(historicalOrders, [{ bundleId: 8, name: 'Historical bundle', unitPrice: 129.99, quantity: 2, image: adminBundleDto.imageUrl }]);
    return { config, status: 200, headers: {}, data: JSON.stringify({ success: true, data, message: read ? null : 'Bundle operation completed' }) };
  } });
  const flush = async (ms = 65) => act(async () => { await delay(ms); });
  async function mount(role = 'Admin', options = {}) {
    if (root) await act(async () => root.unmount()); window.sessionStorage.clear(); localStorage.clear(); window.sessionStorage.setItem(SESSION_KEY, 'test.' + Buffer.from(JSON.stringify({ sub: 'bundle-manager', name: 'Manager', role, exp: Math.floor(Date.now() / 1000) + 1800 })).toString('base64url') + '.test'); window.history.replaceState({}, '', role === 'SuperAdmin' ? '/superadmin/bundles' : '/admin/bundles');
    bundles = structuredClone(options.bundles || [adminBundleDto]); calls = []; errors = options.errors || {}; mutationError = null; holdPaths = new Set(options.holdPaths || []); holdMutations = false; pending = [];
    root = createRoot(document.getElementById('root')); await act(async () => root.render(React.createElement(React.StrictMode, null, React.createElement(App, { client, services: fixtureServices().services })))); await flush();
  }
  async function click(selector) { const node = typeof selector === 'string' ? document.querySelector(selector) : selector; assert(node, `Click target ${selector}`); await act(async () => { node.focus(); node.click(); }); await flush(); }
  async function input(selector, value) { const node = document.querySelector(selector); assert(node, selector); await act(async () => { const prototype = node.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : node.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(prototype,'value').set.call(node,value); node.dispatchEvent(new window.Event(node.tagName === 'SELECT' ? 'change' : 'input',{bubbles:true})); }); }
  async function file(name, files) { const node = document.querySelector(`[name="${name}"]`); Object.defineProperty(node,'files',{value:files,configurable:true}); await act(async () => node.dispatchEvent(new window.Event('change',{bubbles:true}))); await flush(); }
  const png = (name='main.png') => new window.File([new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0])],name,{type:'image/png'});
  const submit = async () => { await act(async () => document.querySelector('.bundle-management-form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}))); await flush(); };
  const mutations = () => calls.filter(c => c.method !== 'get');
  const close = () => click('[aria-label="Close dialog"]');
  const add = () => click('.bundle-management-heading .bundle-management-button:not(.secondary)');
  const edit = () => click('[aria-label="Edit Console bundle"]');
  try {
    await t.test('both roles load protected accurate prices/availability; Customers are denied and existing navigation stays role-aware', async () => {
      for (const role of ['Admin','SuperAdmin']) { await mount(role); assert.equal(document.querySelector('main h1').textContent,'Bundles Management'); assert.match(document.querySelector('.bundle-management-count').textContent,/1 matching of 1/); assert.equal(calls.length,1); assert.match(document.querySelector('.bundle-management-table').textContent,/149\.99/); assert.match(document.querySelector('.bundle-management-table').textContent,/25\.99/); assert.match(document.querySelector('.bundle-management-table').textContent,/Available quantity: 2/); assert.equal(document.querySelector('.managed-bundle-image').src,adminBundleDto.imageUrl); assert.equal(Boolean(document.querySelector('.dashboard-nav-item[href="/superadmin/admin-management"]')),role==='SuperAdmin'); }
      await mount('Customer'); assert.match(document.querySelector('[role="alert"]').textContent,/do not have access/); assert.equal(calls.length,0);
    });
    await t.test('loading, abort, empty responses, missing/failed images and read errors have honest states and retries', async () => {
      await mount('Admin',{holdPaths:['/api/Admin/Bundles/GetAll']}); assert(document.querySelector('[aria-label="Loading bundles"]')); assert.equal(document.querySelector('.bundle-management-count'),null); const started=[...calls]; await act(async()=>root.unmount()); root=null; assert(started.every(c=>c.signal.aborted));
      await mount('Admin',{bundles:[]}); assert.match(document.querySelector('.bundle-management-empty').textContent,/No bundles yet/); assert.match(document.querySelector('.bundle-management-count').textContent,/0 matching of 0/);
      await mount('Admin',{bundles:[{...adminBundleDto,imageUrl:null}]}); assert(document.querySelector('.bundle-management-table .image-fallback')); await mount(); await act(async()=>document.querySelector('.managed-bundle-image').dispatchEvent(new window.Event('error'))); assert(document.querySelector('.bundle-management-table .image-fallback'));
      await mount('Admin',{errors:{'/api/Admin/Bundles/GetAll':{status:503}}}); assert.equal(document.querySelector('.bundle-management-table'),null); errors={}; await click('.bundle-management-error button'); assert(document.querySelector('.bundle-management-table'));
    });
    await t.test('complete-page loading supports actual availability/status filters, local pagination and refreshed quantities', async () => {
      const records=Array.from({length:21},(_,i)=>({...adminBundleDto,id:i+1,name:'Bundle '+i})); await mount('Admin',{bundles:records}); assert.equal(calls.length,2); assert.equal(document.querySelectorAll('.bundle-management-table tbody tr').length,20); await click('.bundle-management-pagination button:last-child'); assert.equal(document.querySelectorAll('.bundle-management-table tbody tr').length,1); assert.equal(calls.length,2);
      await input('[name="search"]','Bundle 20'); assert.match(document.querySelector('.bundle-management-count').textContent,/1 matching of 21/); await input('[name="availability"]','ComingSoon'); assert.match(document.querySelector('.bundle-management-empty').textContent,/No matching bundles/);
      bundles[20]={...bundles[20],availability:'ComingSoon',availableQuantity:0,canAddToCart:false}; await click('.bundle-management-heading .secondary'); assert.match(document.querySelector('.bundle-management-table').textContent,/Available quantity: 0/); assert.equal(calls.length,4);
    });
    await t.test('details preserve components and missing values independently of live lookup failure', async () => {
      await mount('Admin',{errors:{'/api/Admin/Products/GetAll':{status:503}}}); await click('[aria-label="View Console bundle"]'); assert.match(document.querySelector('.managed-bundle-details').textContent,/Controller/); assert.match(document.querySelector('.managed-bundle-details').textContent,/Product lookup failed/); assert.match(document.querySelector('.managed-bundle-details').textContent,/Not provided/); assert.equal(document.querySelectorAll('.managed-bundle-details .bundle-management-table tbody tr').length,2); await close();
      errors={'/api/Admin/Bundles/GetById/8':{status:404,message:'Bundle not found'}}; await edit(); assert.equal(document.querySelector('.bundle-management-form'),null); assert.match(document.querySelector('.modal-content [role="alert"]').textContent,/Bundle not found/);
    });
    await t.test('creation validates draft, product duplicates/quantities and submits exact multipart once with image previews', async () => {
      await mount(); await add(); await submit(); assert.equal(mutations().length,0); assert(document.getElementById('bundle-name-error')); await input('[name="name"]','New set'); await input('[name="price"]','123.45'); await input('[name="categoryId"]','2'); await input('[aria-label="Component 1 product"]','1'); assert(document.querySelector('[aria-label="Component 2 product"] option[value="1"]').disabled); await input('[aria-label="Component 2 product"]','2'); await input('[aria-label="Component 1 quantity"]','2'); await click('[name="isActive"]'); await file('image',[png()]); await file('subImages',[png('extra.png')]); assert.equal(previews.size,2);
      holdMutations=true; await submit(); await submit(); assert.equal(mutations().length,1); assert(document.querySelector('.bundle-management-form button[type="submit"]').disabled); await close(); assert(document.querySelector('.bundle-management-form'));
      const form=mutations()[0].data; assert(form instanceof window.FormData); assert.deepEqual(JSON.parse(form.get('Items')),[{ProductId:1,Quantity:2},{ProductId:2,Quantity:1}]); assert.equal(form.get('Price'),'123.45'); assert.equal(form.get('IsActive'),'true'); assert.equal(form.has('Discount'),false);
      await act(async()=>{holdMutations=false;for(const release of pending)release();}); await flush(); assert.equal(previews.size,0); assert.equal(document.querySelector('.bundle-management-form'),null); assert.match(document.querySelector('.managed-bundle-details').textContent,/New set/); assert.equal(document.querySelectorAll('.bundle-management-table-scroll[aria-label="Bundles table"] tbody tr').length,2);
    });
    await t.test('invalid image content, too-small/large/SVG uploads and backend validation preserve the draft', async () => {
      await mount(); await edit(); await input('[name="name"]','Draft name');
      for(const invalid of [new window.File(['<svg/>'],'bad.svg',{type:'image/svg+xml'}),new window.File(['<html>invalid</html>'],'bad.png',{type:'image/png'}),new window.File([new Uint8Array(11)],'short.png',{type:'image/png'}),new window.File([new Uint8Array(5*1024*1024+1)],'large.png',{type:'image/png'})]){await file('image',[invalid]);await submit();assert.equal(mutations().length,0);assert(document.getElementById('bundle-image-error'));}
      await file('image',[png()]); await click([...document.querySelectorAll('.bundle-management-form button')].find(button=>button.textContent==='Discard selected main image')); assert.equal(previews.size,0); assert.equal(document.querySelector('[name="image"]').value,'');
      await file('subImages',[png('discard.png')]); await click([...document.querySelectorAll('.bundle-management-form button')].find(button=>button.textContent==='Discard selected secondary images')); assert.equal(previews.size,0); assert.equal(document.querySelector('[name="subImages"]').value,'');
      await file('image',[]); mutationError={status:400,code:'INVALID_BUNDLE',message:'Category is inactive',details:{CategoryId:['Select an active category.']}}; await submit(); assert.equal(document.querySelector('[name="name"]').value,'Draft name'); assert.match(document.querySelector('.bundle-management-form [role="alert"]').textContent,/Select an active category/); assert.equal(bundles[0].name,'Console bundle'); assert.equal(mutations().length,1);
    });
    await t.test('unrelated edits work when choices fail and omit every unchanged relationship, activation, expiry and image', async () => {
      await mount('Admin',{errors:{'/api/Admin/Products/GetAll':{status:503},'/api/Admin/Categories/GetAll':{status:503}}}); await edit(); assert.equal(document.querySelector('[name="name"]').value,'Console bundle'); assert.equal(document.querySelector('[name="price"]').value,'149.99'); assert.equal(document.querySelector('[name="categoryId"]').value,'2'); assert(!document.querySelector('[name="replaceComponents"]').checked); assert(document.querySelector('.managed-bundle-components fieldset').disabled); assert.equal(document.querySelector('[name="isActive"]'),null);
      await submit(); assert.equal(mutations().length,0); await input('[name="name"]','Only rename'); await submit(); assert.deepEqual([...mutations()[0].data.entries()],[['Name','Only rename']]); assert.deepEqual(bundles[0].items,adminBundleDto.items); assert.equal(bundles[0].expiryDate,adminBundleDto.expiryDate); assert.equal(bundles[0].imageUrl,adminBundleDto.imageUrl);
    });
    await t.test('explicit component replacement, main image replacement/removal, gallery append and expiry clearing use supported partial fields', async () => {
      await mount(); await edit(); await click('[name="replaceComponents"]'); await input('[aria-label="Component 1 quantity"]','4'); await input('[aria-label="Component 2 product"]','3'); await file('image',[png()]); await file('subImages',[png('appended.png')]); await input('[name="expiryDate"]',''); await submit(); let form=mutations()[0].data; assert.deepEqual(JSON.parse(form.get('Items')),[{ProductId:1,Quantity:4},{ProductId:3,Quantity:1}]); assert.equal(form.get('ClearExpiryDate'),'true'); assert.equal(form.has('IsActive'),false); assert.equal(bundles[0].subImages.length,2); assert.match(bundles[0].imageUrl,/replacement/); assert.equal(bundles[0].expiryDate,null);
      await close(); await edit(); await click('[name="removeImage"]'); await submit(); form=mutations().at(-1).data; assert.deepEqual([...form.entries()],[['RemoveImage','true']]); assert.equal(bundles[0].imageUrl,null); assert.equal(bundles[0].items[0].quantity,4);
    });
    await t.test('Enable/Disable requires confirmation, handles rejection and refreshes actual returned status without stock or order writes', async () => {
      await mount(); await click('[aria-label="Disable Console bundle"]'); assert.match(document.querySelector('.bundle-management-confirmation').textContent,/account cart\/wishlist entries remain/); await click('.bundle-management-confirmation button:first-child'); assert.equal(mutations().length,0);
      await click('[aria-label="Disable Console bundle"]'); mutationError={status:409,code:'INVALID_BUNDLE',message:'Cannot change visibility'}; await click('.bundle-management-confirmation button:last-child'); assert.equal(bundles[0].isActive,true); assert.match(document.querySelector('.bundle-management-confirmation [role="alert"]').textContent,/Cannot change visibility/); mutationError=null; await click('.bundle-management-confirmation button:last-child'); assert.equal(bundles[0].isActive,false); await close(); assert(document.querySelector('[aria-label="Enable Console bundle"]'));
      await click('[aria-label="Enable Console bundle"]'); await click('.bundle-management-confirmation button:last-child'); assert.equal(bundles[0].isActive,true); assert(mutations().every(c=>c.data===undefined));
    });
    await t.test('secondary-image removal and acknowledged bundle deletion preserve product stock and historical snapshots', async () => {
      await mount(); await click('[aria-label="View Console bundle"]'); await click('.bundle-management-gallery button'); assert.match(document.querySelector('.bundle-management-confirmation').textContent,/secondary image #31/); await click('.bundle-management-confirmation button:last-child'); assert.equal(bundles[0].subImages.length,0); assert.equal(bundles[0].imageUrl,adminBundleDto.imageUrl); assert(mutations()[0].url.endsWith('/8/images/31')); await close();
      await click('[aria-label="Delete Console bundle"]'); assert(document.querySelector('.bundle-management-confirmation button:last-child').disabled); assert.match(document.querySelector('.bundle-management-confirmation').textContent,/account cart\/wishlist bundle entries/); await click('[name="acknowledgeDelete"]'); await click('.bundle-management-confirmation button:last-child'); assert.equal(bundles.length,0); assert.match(document.querySelector('.bundle-management-empty').textContent,/No bundles yet/); assert(mutations().at(-1).url.endsWith('/Remove/8')); assert.deepEqual(products,componentProductDtos); assert.equal(historicalOrders[0].unitPrice,129.99);
    });
    await t.test('ambiguous or conflicting mutations block further changes until a successful list reload', async () => {
      for(const failure of [{network:true},{status:409,code:'BUNDLE_CONFLICT',message:'Refresh and retry'}]){
        await mount(); await edit(); await input('[name="name"]','Uncertain edit'); mutationError=failure; await submit(); assert.equal(mutations().length,1); assert(document.querySelector('.bundle-management-form button[type="submit"]').disabled); await submit(); assert.equal(mutations().length,1); await close(); assert(document.querySelector('[aria-label="Edit Console bundle"]').disabled); assert(document.querySelector('.bundle-management-heading .bundle-management-button:not(.secondary)').disabled);
        errors={'/api/Admin/Bundles/GetAll':{status:503}}; await click('.bundle-management-heading .secondary'); assert(document.querySelector('.bundle-management-heading .bundle-management-button:not(.secondary)').disabled); errors={}; mutationError=null; await click('.bundle-management-panel .bundle-management-error button'); assert(!document.querySelector('[aria-label="Edit Console bundle"]').disabled);
      }
    });
    assert.deepEqual(warnings,[]);
  } finally { console.error=originalError; if(root)await act(async()=>root.unmount()); await vite.close(); dom.window.close(); for(const[name,descriptor]of originals)if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name]; }
});
