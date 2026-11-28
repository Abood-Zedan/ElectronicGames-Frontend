import test from "node:test";
import assert from "node:assert/strict";
import { createApiClient } from "../src/api/apiClient.js";
import { createProductService } from "../src/services/productService.js";
import { adaptProduct, sellingPrice } from "../src/adapters/productAdapter.js";
import { createCategoryService } from "../src/services/categoryService.js";
import { createBrandService } from "../src/services/brandService.js";
import { createBannerService } from "../src/services/bannerService.js";
import { createTrendingOfferService } from "../src/services/trendingOfferService.js";
import { adaptTrendingOffer } from "../src/adapters/trendingOfferAdapter.js";
import { adaptBundle } from "../src/adapters/bundleAdapter.js";
import { adaptBrand } from "../src/adapters/brandAdapter.js";
import { adaptBanner } from "../src/adapters/bannerAdapter.js";
import { money, discount } from "../src/utils/catalog.js";
import { readFileSync, readdirSync } from "node:fs";
import { getMaximumCartQuantity, getCartLines } from "../src/utils/bundles.js";
import { createBundleService } from "../src/services/bundleService.js";

const baseUrl = "https://api.example.test";
export const productDto = { id: 1, brandId: 2, name: "API product", description: "Supplied description",
  price: 100.05, discount: 10, quantity: 3, condition: 1,
  mainImageUrl: "https://storage123.blob.core.windows.net/storefront-media/products/product.jpg", subImagesUrl: ["https://storage123.blob.core.windows.net/storefront-media/products/side.jpg"] };
export function transport(payload, status = 200) {
  const calls = [];
  const client = createApiClient({ baseUrl, adapter: async (config) => {
    calls.push(config);
    return { config, status, statusText: "", headers: { "Content-Type": "application/json" },
      data: JSON.stringify(payload) };
  } });
  return { client, calls };
}
export const ok = (data) => ({ success: true, statusCode: 200, data });
test('bundles preserve server totals, version, availability and optional conflict metadata', async () => {
  const dto = { id: 5, name: 'Set', description: 'Real set', categoryId: 3, price: 80, individualTotal: 100, savings: 20,
    imageUrl: '/images/set.png', availableQuantity: 2, canAddToCart: true, availability: 'Available', version: 7,
    requiresAcknowledgement: true, stockConflict: true, items: [{ productId: 1, productName: 'Component', imageUrl: null, quantity: 2, isDeleted: false }] };
  const request = transport(ok(dto));
  const bundle = await createBundleService(request.client, { assetBaseUrl: baseUrl }).getBundle(5);
  assert.equal(bundle.price, 80);
  assert.equal(bundle.combinedPrice, 100);
  assert.equal(bundle.version, 7);
  assert.equal(bundle.stockConflict, true);
  assert.equal(bundle.requiresAcknowledgement, true);
  assert.equal(bundle.components[0].product.stockQuantity, undefined);
  assert.equal(new URL(request.calls[0].url).pathname, '/api/customer/Bundles/GetById/5');
  const home = transport(ok([]));
  assert.deepEqual(await createBundleService(home.client).getHomeBundles(), []);
  const listing = transport(ok({ items: [dto], page: 2, pageSize: 12, totalCount: 13 }));
  assert.equal((await createBundleService(listing.client, { assetBaseUrl: baseUrl }).getBundles({ page: 2 })).items[0].availableQuantity, 2);
  assert.equal(new URL(listing.calls[0].url).searchParams.get('PageNumber'), '2');
});
test('trending offers use the dedicated active collection and preserve unique product IDs', async () => {
  const request = transport(ok([{ displayOrder: 2, product: productDto }, { displayOrder: 2, product: productDto }]));
  const offers = await createTrendingOfferService(request.client, { assetBaseUrl: baseUrl }).getOffers();
  assert.equal(offers.length, 1);
  assert.equal(offers[0].price, 90.05);
  assert.equal(offers[0].displayOrder, 2);
  assert.equal(new URL(request.calls[0].url).pathname, '/api/customer/TrendingOffers/Active');
});
test("trending offer adapter delegates the nested product and retains its supplied order without mutation", () => {
  const dto = { id: 999, displayOrder: 7, product: structuredClone(productDto) };
  const before = structuredClone(dto);
  const options = { assetBaseUrl: baseUrl };
  assert.deepEqual(adaptTrendingOffer(dto, options), {
    ...adaptProduct(dto.product, options),
    displayOrder: 7,
  });
  assert.equal(adaptTrendingOffer(dto, options).id, productDto.id);
  assert.deepEqual(dto, before);
  assert.equal(adaptTrendingOffer({ ...dto, displayOrder: 1000000 }, options).displayOrder, 1000000);
});
test("trending offer adapter rejects missing nested products and invalid ordering instead of defaulting", () => {
  for (const displayOrder of [undefined, null, 0, -1, 1.5, "1", NaN, Infinity, 1000001]) {
    assert.throws(() => adaptTrendingOffer({ displayOrder, product: productDto }), { code: "INVALID_RESPONSE" });
  }
  for (const dto of [null, [], {}, { displayOrder: 1 }, { displayOrder: 1, product: null }, { displayOrder: 1, product: {} }]) {
    assert.throws(() => adaptTrendingOffer(dto), { code: "INVALID_RESPONSE" });
  }
});
test("empty offers stay empty and failed or malformed collections never become fallback offers", async () => {
  assert.deepEqual(await createTrendingOfferService(transport(ok([])).client).getOffers(), []);
  const failed = transport({ success: false, errorCode: "UNAVAILABLE" }, 503);
  await assert.rejects(createTrendingOfferService(failed.client).getOffers(), { status: 503 });
  assert.equal(failed.calls.length, 1);
  await assert.rejects(createTrendingOfferService(transport(ok(null)).client).getOffers(), { code: "INVALID_RESPONSE" });
});
test("trending offer service honors backend ordering across distinct numeric products", async () => {
  const request = transport(ok([
    { displayOrder: 2, product: productDto },
    { displayOrder: 1, product: { ...productDto, id: 2 } },
  ]));
  const offers = await createTrendingOfferService(request.client, { assetBaseUrl: baseUrl }).getOffers();
  assert.deepEqual(offers.map(offer => [offer.id, offer.displayOrder]), [[2, 1], [1, 2]]);
});
test('active banners map optional overlays, mobile images and content position without invented copy', async () => {
  const request = transport(ok([{ id: 4, imageUrl: '/images/banner.png', mobileImageUrl: '/images/mobile.png', contentPosition: 'Right', displayOrder: 0, isActive: true }]));
  const [banner] = await createBannerService(request.client, { assetBaseUrl: baseUrl }).getBanners();
  assert.equal(banner.title, null);
  assert.equal(banner.buttonLink, null);
  assert.equal(banner.contentPosition, 'Right');
  assert.equal(banner.mobileImage, null);
  assert.equal(banner.image, null);
  assert.equal(new URL(request.calls[0].url).pathname, '/api/customer/Banners/Active');
});
test('brands preserve real category relationships and paged brand products', async () => {
  const dto = { id: 2, name: 'Brand', logoUrl: '/images/brand.svg', isActive: true, categoryIds: [3], categories: [{ id: 3, name: 'Consoles' }] };
  const detail = transport(ok(dto));
  const found = await createBrandService(detail.client, { assetBaseUrl: baseUrl }).getBrand(2);
  assert.equal(found.logoUrl, null);
  assert.deepEqual(found.categories, dto.categories);
  assert.equal(new URL(detail.calls[0].url).pathname, '/api/customer/Brands/GetById/2');
  const listing = transport(ok([]));
  assert.deepEqual(await createBrandService(listing.client).getBrands(), []);
  const products = transport(ok({ items: [productDto], page: 2, pageSize: 20, totalCount: 21 }));
  const result = await createBrandService(products.client, { assetBaseUrl: baseUrl }).getBrandProducts('2', { page: 2 });
  assert.equal(result.items[0].id, 1);
  assert.equal(result.totalCount, 21);
  assert.equal(new URL(products.calls[0].url).pathname, '/api/customer/Brands/GetProducts/2');
  assert.equal(new URL(products.calls[0].url).searchParams.get('page'), '2');
});

test("products map numeric IDs, real images, stock and exact discounted prices without invented metadata", () => {
  const product = adaptProduct(productDto, { assetBaseUrl: baseUrl });
  assert.equal(product.id, 1);
  assert.equal(product.price, 90.05);
  assert.equal(product.originalPrice, 100.05);
  assert.equal(product.stockQuantity, 3);
  assert.equal(product.image, productDto.mainImageUrl);
  assert.equal(product.brand, null);
  assert.equal(product.categoryId, null);
  assert.equal(product.platform, null);
  assert.equal(product.arrivedAt, null);
  assert.deepEqual(product.specs, []);
  assert.equal(sellingPrice(0.29, 50), 0.15);
  assert.equal(sellingPrice(100, 100), 0);
  assert.throws(() => sellingPrice(100, 101), { kind: "protocol" });
});
test("product category mapping retains supplied IDs without changing other adapted fields", () => {
  const options = { assetBaseUrl: baseUrl };
  const legacy = adaptProduct(productDto, options);
  const dto = { ...productDto, categoryId: 42 };
  const before = structuredClone(dto);
  const product = adaptProduct(dto, options);
  assert.equal(product.categoryId, 42);
  assert.equal(product.category, null);
  assert.deepEqual(product, { ...legacy, categoryId: 42 });
  assert.deepEqual(dto, before);
});
test("product category mapping preserves null and missing relationships", () => {
  for (const dto of [productDto, { ...productDto, categoryId: null }, { ...productDto, categoryId: undefined }]) {
    const product = adaptProduct(dto, { assetBaseUrl: baseUrl });
    assert.equal(product.categoryId, null);
    assert.equal(product.category, null);
  }
});
test("product category mapping rejects malformed supplied IDs using existing contract validation", () => {
  for (const categoryId of [0, -1, 1.5, "42", Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => adaptProduct({ ...productDto, categoryId }, { assetBaseUrl: baseUrl }),
      { kind: "protocol", code: "INVALID_RESPONSE" });
  }
});

test("product service uses confirmed list/detail GET routes and propagates cancellation", async () => {
  const { client, calls } = transport(ok([productDto, productDto]));
  const service = createProductService(client, { assetBaseUrl: baseUrl });
  assert.equal((await service.getProducts()).length, 1);
  assert.equal(new URL(calls[0].url).pathname, "/api/customer/Products/GetAll");
  const detail = transport(ok(productDto));
  const controller = new AbortController();
  const found = await createProductService(detail.client, { assetBaseUrl: baseUrl }).getProduct("1", { signal: controller.signal });
  assert.equal(found.id, 1);
  assert.equal(new URL(detail.calls[0].url).pathname, "/api/customer/Products/GetById/1");
  await assert.rejects(service.getProduct("ps5"), { code: "INVALID_ID" });
  controller.abort();
  await assert.rejects(service.getProducts({ signal: controller.signal }), { name: "AbortError" });
});
test("only the backend's explicit empty-product response becomes an empty catalog", async () => {
  const empty = transport({ success: false, errorCode: "Products is empty", data: null }, 404);
  assert.deepEqual(await createProductService(empty.client).getProducts(), []);
  const failed = transport({ success: false, errorCode: "UNAVAILABLE", data: null }, 503);
  await assert.rejects(createProductService(failed.client).getProducts(), { status: 503 });
  const malformed = transport(ok({ items: [] }));
  await assert.rejects(createProductService(malformed.client).getProducts(), { code: "INVALID_RESPONSE" });
});

test("categories map identifiers and uploaded icons, preserving null icons and explicit empty responses", async () => {
  const { client, calls } = transport(ok([{ id: 3, name: "Consoles", iconUrl: "/images/category.svg" }]));
  const categories = await createCategoryService(client, { assetBaseUrl: baseUrl }).getCategories();
  assert.deepEqual(categories, [{ id: 3, name: "Consoles", iconUrl: null }]);
  assert.equal(new URL(calls[0].url).pathname, "/api/customer/Categories/GetAll");
  const detail = transport(ok({ id: 3, name: "Consoles", iconUrl: null }));
  assert.equal((await createCategoryService(detail.client).getCategory("3")).iconUrl, null);
  assert.equal(new URL(detail.calls[0].url).pathname, "/api/customer/Categories/GetById/3");
  const empty = transport({ success: false, errorCode: "Category is empty" }, 404);
  assert.deepEqual(await createCategoryService(empty.client).getCategories(), []);
  const bad = transport({ success: false, errorCode: "NOT_FOUND" }, 404);
  await assert.rejects(createCategoryService(bad.client).getCategories(), { status: 404 });
});

test('all public services honor pre-aborted signals without touching the transport', async () => {
  const request = transport(ok([]));
  const controller = new AbortController(); controller.abort();
  const calls = [
    () => createProductService(request.client).getProduct(1, { signal: controller.signal }),
    () => createCategoryService(request.client).getCategories({ signal: controller.signal }),
    () => createBrandService(request.client).getBrands({ signal: controller.signal }),
    () => createBannerService(request.client).getBanners({ signal: controller.signal }),
    () => createTrendingOfferService(request.client).getOffers({ signal: controller.signal }),
    () => createBundleService(request.client).getHomeBundles({ signal: controller.signal }),
    () => createBundleService(request.client).getBundles({ signal: controller.signal }),
  ];
  for (const call of calls) await assert.rejects(call(), { name: 'AbortError' });
  assert.equal(request.calls.length, 0);
});
test('malformed DTOs fail explicitly rather than becoming partially invented catalog entries', () => {
  for (const dto of [{ ...productDto, id: '1' }, { ...productDto, quantity: -1 }, { ...productDto, subImagesUrl: {} }]) assert.throws(() => adaptProduct(dto, { assetBaseUrl: baseUrl }), { code: 'INVALID_RESPONSE' });
  assert.throws(() => adaptBrand({ id: 1, name: 'Brand', isActive: true, categoryIds: {} }), { code: 'INVALID_RESPONSE' });
  assert.throws(() => adaptBanner({ id: 1, contentPosition: 'Unknown' }), { code: 'INVALID_RESPONSE' });
  assert.throws(() => adaptBundle({ id: 1, price: 1, items: {} }), { code: 'INVALID_RESPONSE' });
});
test('missing bundle totals and acknowledgements remain unknown and server prices are never recomputed', () => {
  const dto = { id: 9, name: 'Bundle', description: '', categoryId: 1, price: 50.25, availableQuantity: 2, canAddToCart: true, version: 4,
    items: [{ productId: 1, productName: 'Product', quantity: 1, isDeleted: false }] };
  const bundle = adaptBundle(dto);
  assert.equal(bundle.combinedPrice, null);
  assert.equal(bundle.savings, null);
  assert.equal(bundle.requiresAcknowledgement, undefined);
  assert.equal(bundle.acknowledgedVersion, undefined);
  assert.equal(bundle.stockConflict, undefined);
  const products = [adaptProduct({ ...productDto, quantity: 10 }, { assetBaseUrl: baseUrl })];
  assert.equal(getMaximumCartQuantity('bundle:9', {}, products, [bundle]), 2);
  assert.equal(getMaximumCartQuantity(1, { 'bundle:9': 2 }, products, [bundle]), 8);
  assert.equal(getCartLines({ 'bundle:9': 1 }, products, [bundle])[0].price, 50.25);
  assert.equal(getCartLines({ '1': 1 }, products, [bundle])[0].id, 1);
});
test('currency keeps backend cents and percentage badges use the supplied percentage', () => {
  assert.match(money(90.05), /90\.05/);
  assert.equal(discount({ price: 0.01, originalPrice: 0.01, discountPercent: 10 }), 10);
});
test('runtime frontend modules have no mock catalog dependencies or native Fetch calls', () => {
  for (const name of readdirSync(new URL('../src/', import.meta.url), { recursive: true })) {
    if (name.startsWith('mocks') || !/\.(js|jsx)$/.test(name)) continue;
    const source = readFileSync(new URL('../src/' + name.replaceAll('\\','/'), import.meta.url), 'utf8');
    assert.doesNotMatch(source, /from\s+['"][^'"]*mocks\//, name);
    assert.doesNotMatch(source, /\bfetch\s*\(/, name);
  }
});
