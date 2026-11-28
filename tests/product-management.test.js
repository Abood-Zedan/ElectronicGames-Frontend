import test from 'node:test';
import assert from 'node:assert/strict';
import { createApiClient } from '../src/api/apiClient.js';
import { createAdminProductService } from '../src/services/adminProductService.js';
import { adaptProduct, sellingPrice } from '../src/adapters/productAdapter.js';
import { buildProductForm, filterManagedProducts, productDraft, productErrorMessage, validateProductDraft } from '../src/utils/productManagement.js';

const dto = { id: 7, name: 'Controller', description: 'Gaming controller', price: 199.99, discount: 12.5, quantity: 3, condition: 2, brandId: 4,
  mainImageUrl: 'https://egfixture.blob.core.windows.net/storefront-media/products/controller.png', subImagesUrl: [] };
const product = adaptProduct(dto);
const png = () => new File([new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0])], 'photo.png', { type: 'image/png' });
const values = () => ({ ...productDraft(), name: 'Controller', description: 'Gaming controller', price: '199.99', discount: '12.50', categoryId: '2', brandId: '4' });
const responses = { '/api/Admin/Products/GetAll': [dto], '/api/Admin/Products/GetById/7': dto,
  '/api/Admin/Categories/GetAll': [{ id: 2, name: 'Accessories', iconUrl: null }],
  '/api/Admin/Brands/GetAll': [{ id: 4, name: 'Brand', isActive: true, categoryIds: [2], logoUrl: null }] };
function fixture() {
  const calls = [];
  const client = createApiClient({ baseUrl: 'https://products.fixture.test', adapter: async config => {
    calls.push(config);
    return { config, status: 200, headers: { 'Content-Type': 'application/json' }, data: JSON.stringify({ success: true,
      data: config.method === 'get' ? responses[new URL(config.url).pathname] : 'Product saved successfully' }) };
  } });
  client.setAccessTokenProvider(() => 'session');
  return { service: createAdminProductService(client), calls };
}

test('management reads use verified authenticated endpoints, numeric IDs and existing product/image/pricing adapters', async () => {
  const { service, calls } = fixture();
  const products = await service.getProducts();
  assert.equal(products.length, 1);
  assert.deepEqual(products[0], product);
  assert.equal(products[0].categoryId, null, 'Category is not fabricated from brand relationships');
  assert.equal(products[0].price, 174.99);
  assert.equal(products[0].condition, 2);
  assert.equal((await service.getProduct(7)).image, dto.mainImageUrl);
  assert.equal((await service.getCategories())[0].id, 2);
  assert.equal((await service.getBrands())[0].isActive, true);
  assert(calls.every(call => call.method === 'get' && call.apiAuth && call.headers.get('Authorization') === 'Bearer session'));
  assert.deepEqual(calls.map(call => new URL(call.url).pathname), Object.keys(responses));
  await assert.rejects(service.getProduct('controller'), { code: 'INVALID_ID' });
  assert.equal(calls.length, 4);
});

test('empty catalog envelopes are exact; protocol errors and permission failures do not become empty products', async () => {
  for (const [method, code] of [['getProducts', 'Products is empty'], ['getCategories', 'Category is empty']]) {
    const service = createAdminProductService({ get: async () => { throw Object.assign(new Error('empty'), { status: 404, code }); } });
    assert.deepEqual(await service[method](), []);
  }
  for (const status of [401,403,404,503]) {
    const failure = Object.assign(new Error('Unavailable'), { status, code: 'NOT_FOUND' });
    await assert.rejects(createAdminProductService({ get: async () => { throw failure; } }).getProducts(), failure);
  }
  for (const data of [{ items: [dto], totalCount: 10 }, [dto, dto]]) {
    await assert.rejects(createAdminProductService({ get: async () => ({ data }) }).getProducts(), { code: 'INVALID_RESPONSE' });
  }
});

test('create sends only verified multipart fields and preserves decimal strings, category/brand IDs and file parts', async () => {
  const { service, calls } = fixture();
  const mainImage = png(), subImages = [png(), png()];
  await service.createProduct(values(), { mainImage, subImages });
  const call = calls[0];
  assert.equal(call.method, 'post'); assert.equal(new URL(call.url).pathname, '/api/Admin/Products/Create');
  assert.equal(call.apiAuth, true); assert.equal(call.headers.get('Authorization'), 'Bearer session');
  assert(call.data instanceof FormData);
  assert.equal(call.headers.has('Content-Type'), false, 'Transport supplies the multipart boundary');
  assert.equal(call.data.get('Price'), '199.99'); assert.equal(call.data.get('Discount'), '12.50');
  assert.equal(call.data.get('CategoryId'), '2'); assert.equal(call.data.get('BrandId'), '4');
  assert.equal(call.data.get('Condition'), '1'); assert.equal(call.data.get('MainImage').name, 'photo.png');
  assert.equal(call.data.getAll('SubImages').length, 2);
  assert.deepEqual([...new Set(call.data.keys())], ['Name','Description','Price','Discount','Quantity','Condition','CategoryId','BrandId','MainImage','SubImages']);
});

test('partial edits preserve fields and support stock, category, brand clearing and main replacement; sub-images require a separate action', async () => {
  const unchanged = await buildProductForm(productDraft(product), { existing: product });
  assert.deepEqual([...unchanged.keys()], []);
  const { service, calls } = fixture();
  await assert.rejects(service.updateProduct(product, { ...productDraft(product), price: '0199.99', quantity: '03' }), { code: 'NO_PRODUCT_CHANGES' });
  assert.equal(calls.length, 0, 'Do not send a no-op PATCH that the backend would report as a failed save');
  await assert.rejects(service.updateProduct(product, productDraft(product), { subImages: [png()] }), { code: 'SEPARATE_PRODUCT_IMAGE_UPLOAD' });
  assert.equal(calls.length, 0);
  await service.updateProduct(product, { ...productDraft(product), quantity: '0', brandId: '', categoryId: '3' }, { mainImage: png() });
  const call = calls[0];
  assert.equal(call.method, 'patch'); assert.equal(new URL(call.url).pathname, '/api/Admin/Products/Update/7');
  assert.deepEqual([...call.data.keys()], ['Quantity','CategoryId','ClearBrand','MainImage']);
  assert.equal(call.data.has('SubImages'), false);
  assert.equal(call.data.get('ClearBrand'), 'true'); assert.equal(call.data.get('Quantity'), '0');
  assert.equal(call.data.has('BrandId'), false);
  const assign = await buildProductForm({ ...productDraft(product), brandId: '9' }, { existing: product });
  assert.equal(assign.get('BrandId'), '9'); assert.equal(assign.has('ClearBrand'), false);
});

test('dedicated sub-image upload repeats lowercase images parts, validates files, uses JWT/cancellation and returns the success envelope', async () => {
  const { service, calls } = fixture();
  const controller = new AbortController();
  const result = await service.addSubImages('7', [png(), png()], { signal: controller.signal });
  const call = calls[0];
  assert.equal(call.method, 'post'); assert.equal(new URL(call.url).pathname, '/api/Admin/Products/7/images');
  assert.deepEqual([...call.data.keys()], ['images', 'images']); assert.equal(call.data.getAll('images').length, 2);
  assert.equal(call.headers.has('Content-Type'), false); assert.equal(call.headers.get('Authorization'), 'Bearer session'); assert(call.signal);
  assert.equal(typeof result.data, 'string'); assert.equal(result.data, 'Product saved successfully');
  assert.equal(service.removeSubImage, undefined, 'No deletion operation without discoverable ProductImage IDs');
  for (const images of [[], [new File(['HTML'], 'error.png', { type: 'image/png' })], [new File(['svg'], 'x.svg', { type: 'image/svg+xml' })], [new File([new Uint8Array(5242881)], 'large.png', { type: 'image/png' })]]) await assert.rejects(service.addSubImages(7, images), { code: 'INVALID_PRODUCT_IMAGES' });
  await assert.rejects(service.addSubImages('url.png', [png()]), { code: 'INVALID_ID' });
  controller.abort(); await assert.rejects(service.addSubImages(7, [png()], { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(calls.length, 1, 'Invalid/canceled uploads never dispatch');
  let requests = 0; const failure = Object.assign(new Error('Lost response'), { outcomeUnknown: true });
  await assert.rejects(createAdminProductService({ post: async () => { requests++; throw failure; } }).addSubImages(7, [png()]), failure);
  assert.equal(requests, 1, 'No automatic retry of ambiguous append');
});

test('invalid fields, IDs and image sizes/types/signatures block create before any request', async () => {
  const { service, calls } = fixture();
  const invalid = { ...values(), name: '', description: '', price: '-1', discount: '101', quantity: '-1', condition: '0', categoryId: 'bad', brandId: 'bad' };
  const errors = await validateProductDraft(invalid);
  for (const key of ['name','description','price','discount','quantity','condition','categoryId','brandId','mainImage']) assert(errors[key], key);
  await assert.rejects(service.createProduct(invalid), { code: 'INVALID_PRODUCT_FORM' });
  assert.equal(calls.length, 0);
  for (const file of [new File(['<html>error</html>'], 'error.png', { type: 'image/png' }), new File(['svg'], 'image.svg', { type: 'image/svg+xml' }),
    new File([], 'empty.png', { type: 'image/png' }), new File(['x'], 'wrong.png', { type: 'image/jpeg' }), new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'large.png', { type: 'image/png' })]) {
    assert((await validateProductDraft(values(), { mainImage: file })).mainImage);
    assert((await validateProductDraft(values(), { mainImage: png(), subImages: [file] })).subImages);
  }
  for (const [name, value] of [['price','1.234'], ['discount','-1'], ['quantity','1.5'], ['quantity','2147483648']]) {
    assert((await validateProductDraft({ ...values(), [name]: value }, { mainImage: png() }))[name]);
  }
  assert.deepEqual(await validateProductDraft(values(), { mainImage: png() }), {});
  const jpeg = new File([new Uint8Array([255,216,255])], 'photo.jpeg', { type: 'image/jpeg' });
  const webp = new File(['RIFF0000WEBP'], 'photo.webp', { type: 'image/webp' });
  assert.deepEqual(await validateProductDraft(values(), { mainImage: jpeg, subImages: [webp] }), {});
});

test('delete uses only Remove with numeric ID; mutations never retry ambiguous failures', async () => {
  const { service, calls } = fixture();
  await service.removeProduct(7);
  assert.equal(calls[0].method, 'delete'); assert.equal(new URL(calls[0].url).pathname, '/api/Admin/Products/Remove/7');
  assert.throws(() => service.removeProduct('image.png'), { code: 'INVALID_ID' });
  let requests = 0;
  const failure = Object.assign(new Error('timeout'), { outcomeUnknown: true });
  const failing = createAdminProductService({ post: async () => { requests++; throw failure; } });
  await assert.rejects(failing.createProduct(values(), { mainImage: png() }), failure);
  assert.equal(requests, 1);
  assert.match(productErrorMessage(failure), /Do not repeat/);
  assert.match(productErrorMessage({ status: 403 }), /permission/);
});

test('management reads cancel before transport and filters cover the complete loaded collection without invented stock thresholds', async () => {
  const { service, calls } = fixture(); const controller = new AbortController(); controller.abort();
  for (const method of ['getProducts','getCategories','getBrands']) await assert.rejects(service[method]({ signal: controller.signal }), { name: 'AbortError' });
  assert.equal(calls.length, 0);
  const products = [product, { ...product, id: 8, name: 'Console', stockQuantity: 0, brandId: null }];
  assert.equal(filterManagedProducts(products, { search: ' conTrollER ', brand: '4', stock: 'in' }).length, 1);
  assert.equal(filterManagedProducts(products, { brand: 'none', stock: 'out' })[0].id, 8);
  assert.equal(filterManagedProducts(products, { search: 'missing' }).length, 0);
  assert.equal(sellingPrice(1.01,50), 0.51);
});
