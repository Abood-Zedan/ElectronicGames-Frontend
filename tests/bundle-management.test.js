import test from 'node:test';
import assert from 'node:assert/strict';
import { adaptAdminBundle, adaptAdminBundlePage } from '../src/adapters/adminBundleAdapter.js';
import { createAdminBundleService } from '../src/services/adminBundleService.js';
import { createApiClient } from '../src/api/apiClient.js';
import { buildBundleForm, bundleDraft, filterManagedBundles, validateBundleDraft, validateBundleImage } from '../src/utils/bundleManagement.js';
import { money } from '../src/utils/catalog.js';
import { sellingPrice } from '../src/adapters/productAdapter.js';
import { adminBundleDto, adminBundlePage } from './fixtures/adminBundles.js';
const bundle = () => adaptAdminBundle(structuredClone(adminBundleDto));
const options = { products: [{ id: 1 }, { id: 2 }, { id: 3 }], categories: [{ id: 2 }, { id: 3 }] };
const png = (name = 'main.png') => new File([new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0])], name, { type: 'image/png' });

test('admin bundle mapping reuses public image/product mapping but preserves exact backend price, savings, quantity and effective eligibility', () => {
  const result = bundle(); assert.equal(result.id, 8); assert.equal(result.price, 149.99); assert.equal(result.combinedPrice, 175.98); assert.equal(result.savings, 25.99); assert.equal(result.availableQuantity, 2);
  assert.equal(result.components[0].quantity, 2); assert.equal(result.components[1].productId, 2); assert.equal(result.subImages[0].id, 31); assert.equal(result.version, 7); assert.equal(result.expiryDate, '2030-12-31T12:00:12.123Z');
  assert.equal(result.image, adminBundleDto.imageUrl); assert.equal(result.components[1].product.image, null); assert.equal(Object.hasOwn(result, 'discount'), false); assert.equal(Object.hasOwn(result, 'savingPercent'), false); assert.match(money(result.price), /149\.99/); assert.match(money(result.price), /₪/);
  assert.equal(sellingPrice(1.05, 50), 0.53, 'Existing component adapter matches backend AwayFromZero rounding');
});
test('ComingSoon, unavailable/deleted components and nullable pricing remain authoritative without stock formulas or fake savings', () => {
  const coming = adaptAdminBundle({ ...adminBundleDto, availability: 'ComingSoon', availableQuantity: 0, canAddToCart: false }); assert.equal(coming.isActive, true); assert.equal(coming.availableQuantity, 0);
  const unavailable = adaptAdminBundle({ ...adminBundleDto, isActive: false, deactivationReason: 'ProductDeleted', availability: 'Unavailable', availableQuantity: 0, canAddToCart: false, individualTotal: null, savings: null, items: adminBundleDto.items.map(item => ({ ...item, isDeleted: true })) });
  assert.equal(unavailable.combinedPrice, null); assert.equal(unavailable.savings, null); assert.equal(unavailable.components[0].isDeleted, true);
  assert.equal(adaptAdminBundle({ ...adminBundleDto, imageUrl: 'https://untrusted.test/file.svg' }).image, null);
});
test('malformed DTOs, duplicated relationships, unsafe currency and inconsistent availability are rejected', () => {
  for (const patch of [{ id: '8' }, { availability: 'LowStock' }, { availableQuantity: -1 }, { isActive: 'true' }, { price: 1e16 }, { canAddToCart: false }, { items: [...adminBundleDto.items, adminBundleDto.items[0]] }, { subImages: [...adminBundleDto.subImages, adminBundleDto.subImages[0]] }]) assert.throws(() => adaptAdminBundle({ ...adminBundleDto, ...patch }));
  assert.throws(() => adaptAdminBundlePage(adminBundlePage([], 21)), /completeness/); assert.deepEqual(adaptAdminBundlePage(adminBundlePage([])).items, []);
});
test('bundle draft preserves existing component IDs, quantities, category and expiry editing precision without automatic activation', () => {
  const values = bundleDraft(bundle()); assert.equal(values.replaceComponents, false); assert.equal(values.price, '149.99'); assert.equal(values.categoryId, '2'); assert.equal(values.expiryDate, '2030-12-31T12:00:12'); assert.deepEqual(values.items, [{ productId: '1', quantity: '2' }, { productId: '2', quantity: '1' }]);
  assert.equal(bundleDraft().isActive, false); assert.equal(bundleDraft().showOnHome, false);
});
test('new bundle multipart uses exact supported fields, JSON Items binding, decimal strings and image names', async () => {
  const values = { ...bundleDraft(), name: ' New bundle ', description: ' Description ', price: '123.45', categoryId: '2', items: [{ productId: '1', quantity: '2' }, { productId: '3', quantity: '1' }], isActive: true, expiryDate: '2030-01-01T12:00:00' };
  const form = await buildBundleForm(values, { ...options, image: png(), subImages: [png('extra.png')] });
  assert.equal(form.get('Name'), 'New bundle'); assert.equal(form.get('Description'), 'Description'); assert.equal(form.get('Price'), '123.45'); assert.equal(form.get('CategoryId'), '2'); assert.equal(form.get('IsActive'), 'true'); assert.equal(form.get('ShowOnHome'), 'false'); assert.equal(form.get('DisplayOrder'), '0'); assert.equal(form.get('ExpiryDate'), '2030-01-01T12:00:00.000Z');
  assert.deepEqual(JSON.parse(form.get('Items')), [{ ProductId: 1, Quantity: 2 }, { ProductId: 3, Quantity: 1 }]); assert.equal(form.get('Image').name, 'main.png'); assert.equal(form.getAll('SubImages').length, 1);
  for (const field of ['Discount','Stock','Quantity','Version','BrandId']) assert.equal(form.has(field), false);
});
test('partial edits preserve omitted component links, category, images, expiry milliseconds and activation', async () => {
  const existing = bundle(), values = bundleDraft(existing); const form = await buildBundleForm({ ...values, name: 'Updated' }, { existing, products: null, categories: null });
  assert.deepEqual([...form.entries()], [['Name','Updated']]); assert.equal(form.has('Items'), false); assert.equal(form.has('ExpiryDate'), false); assert.equal(form.has('IsActive'), false);
  await assert.rejects(buildBundleForm(values, { existing }), { code: 'NO_BUNDLE_CHANGES' });
  const visibility = await buildBundleForm({ ...values, showOnHome: false, displayOrder: '5' }, { existing }); assert.deepEqual([...visibility.entries()], [['ShowOnHome','false'],['DisplayOrder','5']]);
});
test('component changes replace the complete explicit selection; untouched or reordered components are omitted', async () => {
  const existing = bundle(), initial = bundleDraft(existing);
  const form = await buildBundleForm({ ...initial, replaceComponents: true, items: [{ productId: '1', quantity: '4' }, { productId: '3', quantity: '1' }] }, { ...options, existing });
  assert.deepEqual([...form.keys()], ['Items']); assert.deepEqual(JSON.parse(form.get('Items')), [{ ProductId: 1, Quantity: 4 }, { ProductId: 3, Quantity: 1 }]);
  await assert.rejects(buildBundleForm({ ...initial, replaceComponents: true, items: [...initial.items].reverse() }, { existing }), { code: 'NO_BUNDLE_CHANGES' });
  const deleted = { ...existing, components: existing.components.map(item => ({ ...item, isDeleted: true })) };
  assert.deepEqual([...await buildBundleForm({ ...bundleDraft(deleted), name: 'Unrelated edit' }, { existing: deleted })], [['Name','Unrelated edit']]);
});
test('validation enforces backend limits and prevents duplicate/missing/deleted component selections without inventing low stock', async () => {
  const base = { ...bundleDraft(), name: 'Bundle', price: '10', categoryId: '2', items: [{ productId: '1', quantity: '999999' }, { productId: '3', quantity: '1' }] };
  assert.deepEqual(await validateBundleDraft(base, options), {}, 'Insufficient stock is allowed by the save contract');
  for (const patch of [{ name: '' }, { name: 'x'.repeat(201) }, { description: 'x'.repeat(4001) }, { price: '0' }, { price: '1.001' }, { price: '10000000000000000' }, { categoryId: '99' }, { displayOrder: '-1' }, { expiryDate: '2030-02-30T12:00:00' }, { items: [{ productId: '1', quantity: '1' }] }, { items: [{ productId: '1', quantity: '1' }, { productId: '1', quantity: '2' }] }, { items: [{ productId: '1', quantity: '0' }, { productId: '2', quantity: '1' }] }, { items: [{ productId: '1', quantity: '1' }, { productId: '99', quantity: '1' }] }]) assert(Object.keys(await validateBundleDraft({ ...base, ...patch }, options)).length);
  assert.equal((await buildBundleForm({ ...base, price: '9999999999999999.99' }, options)).get('Price'), '9999999999999999.99');
});
test('main replacement/removal, gallery append and clear-expiry flags are mutually safe partial operations', async () => {
  const existing = bundle(), values = bundleDraft(existing);
  assert.deepEqual([...await buildBundleForm(values, { existing, removeImage: true })], [['RemoveImage','true']]);
  const images = await buildBundleForm(values, { existing, image: png(), subImages: [png('extra.png')] }); assert.deepEqual([...images.keys()], ['Image','SubImages']);
  await assert.rejects(buildBundleForm(values, { existing, removeImage: true, image: png() }), { code: 'INVALID_BUNDLE_FORM' });
  assert.deepEqual([...await buildBundleForm({ ...values, expiryDate: '' }, { existing })], [['ClearExpiryDate','true']]);
});
test('bundle-specific image signatures require 12 bytes, matching PNG/JPEG/WebP and the 5 MiB limit', async () => {
  assert.equal(await validateBundleImage(png()), null);
  for (const file of [new File(['<svg/>'],'logo.svg',{type:'image/svg+xml'}), new File([new Uint8Array(11)],'small.png',{type:'image/png'}), new File(['<html>not an image</html>'],'bad.png',{type:'image/png'}), new File([new Uint8Array(5*1024*1024+1)],'big.png',{type:'image/png'}), new File([new Uint8Array(12)],'bad.jpg',{type:'image/png'})]) assert(await validateBundleImage(file));
  assert.equal(await validateBundleImage(new File([new Uint8Array([255,216,255,0,0,0,0,0,0,0,0,0])],'ok.jpg',{type:'image/jpeg'})), null);
  assert.equal(await validateBundleImage(new File(['RIFF0000WEBP'],'ok.webp',{type:'image/webp'})), null);
});
test('complete-collection filters use actual effective activation, availability and category, with no invented server filtering', () => {
  const active = bundle(), inactive = adaptAdminBundle({ ...adminBundleDto, id: 9, name: 'Inactive set', isActive: false, availability: 'Unavailable', availableQuantity: 0, canAddToCart: false, deactivationReason: 'Disabled' });
  assert.deepEqual(filterManagedBundles([active,inactive], { status: 'inactive', availability: 'Unavailable', search: 'INACTIVE', category: '2' }).map(b => b.id), [9]);
});
function fixture(handler) {
  const calls = [], client = createApiClient({ baseUrl: 'https://bundles-management.fixture.test', getAccessToken: () => 'manager-token', adapter: async config => {
    calls.push(config); assert(config.apiAuth); assert.equal(config.headers.get('Authorization'), 'Bearer manager-token'); const data = await handler(config, new URL(config.url));
    return { config, status: 200, headers: {}, data: JSON.stringify({ success: true, data }) };
  } }); return { service: createAdminBundleService(client), calls };
}
test('Admin listing follows every 20-row page, counts complete data, and never calls public bundle endpoints', async () => {
  const records = Array.from({ length: 21 }, (_, i) => ({ ...adminBundleDto, id: i + 1 }));
  const { service, calls } = fixture((config, url) => { assert.equal(url.pathname, '/api/Admin/Bundles/GetAll'); assert.deepEqual([...url.searchParams.keys()], ['PageNumber','PageSize']); const page = Number(url.searchParams.get('PageNumber')); assert.equal(url.searchParams.get('PageSize'), '20'); return adminBundlePage(records.slice((page-1)*20,page*20), records.length, page); });
  const result = await service.getBundles(); assert.equal(result.length, 21); assert.equal(calls.length, 2);
});
test('later-page errors, changed totals and duplicate IDs prevent partial lists; empty collections remain valid', async () => {
  assert.deepEqual(await fixture(() => adminBundlePage([])).service.getBundles(), []);
  const first = Array.from({ length: 20 }, (_, i) => ({ ...adminBundleDto, id: i + 1 }));
  for (const failure of ['throw','count','duplicate']) {
    const { service, calls } = fixture((config, url) => { if (url.searchParams.get('PageNumber') === '1') return adminBundlePage(first, 21); if (failure === 'throw') throw new Error('Later page unavailable'); return adminBundlePage([{ ...adminBundleDto, id: failure === 'duplicate' ? 1 : 21 }], failure === 'count' ? 22 : 21, 2); });
    await assert.rejects(service.getBundles()); assert.equal(calls.length, 2);
  }
});
test('service uses exact authenticated multipart, activation and image/delete paths without product, cart or order writes', async () => {
  const { service, calls } = fixture(config => config.method === 'delete' ? 'Removed' : adminBundleDto);
  const existing = await service.getBundle('8'); await service.updateBundle(existing, { ...bundleDraft(existing), name: 'Renamed' }); await service.setBundleActive(8, false); await service.setBundleActive(8, true); await service.removeImage(8, 31); await service.removeBundle(8);
  const values = { ...bundleDraft(), name: 'New', price: '10', categoryId: '2', items: [{ productId: '1', quantity: '1' }, { productId: '2', quantity: '1' }] }; await service.createBundle(values, options);
  assert.deepEqual(calls.map(c => [c.method,new URL(c.url).pathname]), [['get','/api/Admin/Bundles/GetById/8'],['patch','/api/Admin/Bundles/Update/8'],['patch','/api/Admin/Bundles/Disable/8'],['patch','/api/Admin/Bundles/Enable/8'],['delete','/api/Admin/Bundles/8/images/31'],['delete','/api/Admin/Bundles/Remove/8'],['post','/api/Admin/Bundles/Create']]);
  assert(calls[1].data instanceof FormData); assert.equal(calls[1].data.has('Items'), false); assert.equal(calls[2].data, undefined); await assert.rejects(service.getBundle('text'), { code: 'INVALID_ID' }); assert.equal(calls.length, 7);
});
test('request cancellation, unknown mutation outcomes and malformed success do not retry writes', async () => {
  const controller = new AbortController(); controller.abort(); const aborted = fixture(() => adminBundlePage([])); await assert.rejects(aborted.service.getBundles({ signal: controller.signal }), { name: 'AbortError' }); assert.equal(aborted.calls.length, 0);
  for (const invalid of [false,true]) {
    const { service, calls } = fixture(() => { if (!invalid) throw new Error('Response lost'); return {}; });
    await assert.rejects(service.setBundleActive(8, false), error => error.outcomeUnknown); assert.equal(calls.length, 1);
  }
});
