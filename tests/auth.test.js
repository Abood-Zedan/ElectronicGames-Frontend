import test from 'node:test';
import assert from 'node:assert/strict';
import { createApiClient } from '../src/api/apiClient.js';
import { ApiError } from '../src/api/ApiError.js';
import { createAuthService } from '../src/services/authService.js';
import { createCustomerShoppingService } from '../src/services/customerShoppingService.js';
import { SESSION_KEY, readToken, restoreSession, safeDestination, validateAuthForm, authFieldErrors, authError } from '../src/utils/auth.js';
import { GUEST_KEY, MERGE_KEY, buildMerge, mergeGuest, readGuest } from '../src/utils/guestMerge.js';
import { adaptShopping } from '../src/adapters/shoppingAdapter.js';

const claims = { sub: 'customer-1', name: 'لاعب جديد', role: ['Customer'], exp: Math.floor(Date.now() / 1000) + 1800 };
const jwt = data => 'test.' + Buffer.from(JSON.stringify(data)).toString('base64url') + '.test';
function storage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
}
function transport(respond) {
  const calls = [];
  const client = createApiClient({ baseUrl: 'https://fixture.example.test', adapter: async config => {
    calls.push(config);
    const result = await respond(config);
    return { config, status: result.status ?? 200, headers: { 'Content-Type': 'application/json' }, data: JSON.stringify(result.body ?? { success: true, data: result.data }) };
  } });
  return { client, calls };
}
const successCart = body => ({ requestId: body.requestId, added: body.items.map(item => ({ productId: item.productId, guestCount: item.count, previousCount: 0, count: item.count })), updated: [], skipped: [], mergedBundles: body.bundles.map(item => ({ bundleId: item.bundleId, guestCount: item.count, count: item.count })), skippedBundles: [], cart: {} });
const successWish = body => ({ addedProductIds: body.productIds, alreadyPresentProductIds: [], skippedItems: [], addedBundleIds: body.bundleIds, alreadyPresentBundleIds: [], skippedBundles: [], wishlist: {} });
const mergeOptions = (store, service) => ({ storage: store, accountId: 'customer-1', service, uuid: () => '6fa73163-8c05-45ec-b45a-a44e210dd5d1' });

test('JWT restores names and roles from actual .NET claims, rejects expired and malformed tokens', () => {
  const prefix = 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/';
  const session = readToken(jwt({ [prefix + 'nameidentifier']: 'id', [prefix + 'name']: 'محمد', 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role': ['Customer', 'Admin'], exp: claims.exp }));
  assert.equal(session.user.name, 'محمد');
  assert.deepEqual(session.user.roles, ['Customer', 'Admin']);
  for (const token of ['bad', jwt({ ...claims, exp: 1 }), jwt({ ...claims, nbf: claims.exp + 1 }), jwt({ exp: claims.exp })]) assert.throws(() => readToken(token), { code: 'INVALID_SESSION' });
});
test('session persistence restores only unexpired tokens and clears invalid values', () => {
  const store = storage({ [SESSION_KEY]: jwt(claims) });
  assert.equal(restoreSession(store).user.id, 'customer-1');
  store.setItem(SESSION_KEY, 'broken');
  assert.equal(restoreSession(store), null);
  assert.equal(store.getItem(SESSION_KEY), null);
});
test('return paths preserve internal destinations and reject external or auth-loop paths', () => {
  assert.equal(safeDestination('/shop?brand=4'), '/shop?brand=4');
  for (const path of ['//evil.test', 'https://evil.test', '/\\evil.test', '/login', '/register?returnTo=/', '/forgot-password', '/a\n']) assert.equal(safeDestination(path), '/account');
});
test('phone-first login accepts phone or email without imposing registration password rules', () => {
  assert.deepEqual(validateAuthForm({ identifier: '+970 599 123 456', password: 'legacy' }), {});
  assert.deepEqual(validateAuthForm({ identifier: 'player@example.test', password: 'legacy' }), {});
  assert.deepEqual(Object.keys(validateAuthForm({ identifier: '', password: '' })), ['identifier', 'password']);
});
test('registration validates optional email, required name/phone, actual password rules and confirmation', () => {
  const valid = { fullName: 'Player', phoneNumber: '0599123456', email: '', password: 'Pass12', confirmPassword: 'Pass12' };
  assert.deepEqual(validateAuthForm(valid, true), {});
  assert.equal(Object.keys(validateAuthForm({ ...valid, fullName: ' ', phoneNumber: 'invalid', email: 'invalid', password: 'short', confirmPassword: 'different' }, true)).length, 5);
});
test('auth services use verified DTOs, omit confirmation and never attach a JWT to public credentials', async () => {
  const { client, calls } = transport(config => ({ data: config.url.endsWith('/Login') ? { token: jwt(claims) } : 'Registration successful' }));
  client.setAccessTokenProvider(() => 'must-not-be-sent');
  const service = createAuthService(client);
  assert.equal((await service.login({ identifier: ' 0599123456 ', password: 'Pass12' })).user.id, 'customer-1');
  const registered = await service.register({ fullName: ' Player ', phoneNumber: ' 0599123456 ', email: ' ', password: 'Pass12', confirmPassword: 'not-sent' });
  assert.equal(registered, 'Registration successful');
  assert.deepEqual(JSON.parse(calls[0].data), { emailOrPhoneNumber: '0599123456', password: 'Pass12' });
  assert.deepEqual(JSON.parse(calls[1].data), { fullName: 'Player', phoneNumber: '0599123456', email: null, password: 'Pass12' });
  assert.equal(new URL(calls[0].url).pathname, '/api/identity/Account/Login');
  assert.equal(new URL(calls[1].url).pathname, '/api/identity/Account/Register');
  assert(calls.every(config => !config.headers.has('Authorization')));
});
test('auth errors preserve account restrictions, model validation and duplicate-field feedback', async () => {
  for (const code of ['INVALID_CREDENTIALS', 'ACCOUNT_DISABLED', 'ACCOUNT_LOCKED', 'LOGIN_NOT_ALLOWED']) {
    const { client } = transport(() => ({ status: 403, body: { success: false, errorCode: code, message: 'Backend restriction' } }));
    await assert.rejects(createAuthService(client).login({ identifier: '0599', password: 'bad' }), error => error.code === code && Boolean(authError(error)));
  }
  assert.deepEqual(authFieldErrors(new ApiError('Already used', { code: 'DUPLICATE_PHONE' })), { phoneNumber: 'Already used' });
  assert.deepEqual(authFieldErrors(new ApiError('Invalid', { details: { FullName: ['Required'], Email: ['Invalid address'] } })), { fullName: 'Required', email: 'Invalid address' });
});
test('protected 401 invalidates a session once; public login 401 does not', async () => {
  const { client } = transport(() => ({ status: 401, body: { success: false, message: 'Invalid token' } }));
  client.setAccessTokenProvider(() => jwt(claims));
  let invalidated = 0;
  client.setUnauthorizedHandler(() => invalidated++);
  await assert.rejects(client.get('api/customer/Cart/Get', { auth: true }));
  assert.equal(invalidated, 1);
  await assert.rejects(client.post('api/identity/Account/Login', {}));
  assert.equal(invalidated, 1);
});
test('password recovery follows exact backend bool responses and lowercase code DTO field', async () => {
  const { client, calls } = transport(() => ({ body: true }));
  const service = createAuthService(client);
  assert.equal(await service.forgotPassword(' a@example.test '), true);
  assert.equal(await service.resetPassword({ email: 'a@example.test', code: ' 123456 ', password: 'New123' }), true);
  assert.equal(calls[1].method, 'patch');
  assert.deepEqual(JSON.parse(calls[1].data), { email: 'a@example.test', code: '123456', newPassword: 'New123' });
});
test('customer shopping service uses JWT and verified product/bundle paths and payloads', async () => {
  const { client, calls } = transport(() => ({ data: {} }));
  client.setAccessTokenProvider(() => jwt(claims));
  const service = createCustomerShoppingService(client);
  const product = { id: 5, type: 'product' }, bundle = { id: 9, type: 'bundle', version: 7 };
  await service.getCart(); await service.getWishlist();
  await service.add(product); await service.add(bundle);
  await service.quantity(product, 3); await service.quantity(bundle, 2);
  await service.quantity(product, 0); await service.quantity(bundle, 0);
  await service.wish(product, false); await service.wish(bundle, false);
  await service.wish(product, true); await service.wish(bundle, true);
  assert.deepEqual(calls.map(config => new URL(config.url).pathname), ['/api/customer/Cart/Get','/api/customer/Wishlist/Get','/api/customer/Cart/AddItem','/api/customer/Cart/AddBundle/9','/api/customer/Cart/UpdateItem/5','/api/customer/Cart/UpdateBundle/9','/api/customer/Cart/RemoveItem/5','/api/customer/Cart/RemoveBundle/9','/api/customer/Wishlist/AddItem','/api/customer/Wishlist/AddBundle/9','/api/customer/Wishlist/RemoveItem/5','/api/customer/Wishlist/RemoveBundle/9']);
  assert(calls.every(config => config.headers.get('Authorization') === 'Bearer ' + jwt(claims)));
  assert.deepEqual(JSON.parse(calls[3].data), { count: 1, version: 7 });
  await assert.rejects(service.add({ id: 'text' }), { code: 'INVALID_ID' });
});
test('merge builds only real numeric IDs, preserves legacy entries and never invents bundle versions', () => {
  const body = buildMerge({ cart: { 2: 3, legacy: 2, 'bundle:4': 1, 'bundle:5': 2 }, wishlist: [2, 2, 'bundle:4', 'legacy'], bundleVersions: { 'bundle:5': 7 } }, 'request');
  assert.deepEqual(body.cart.items, [{ productId: 2, count: 3 }]);
  assert.deepEqual(body.cart.bundles, [{ bundleId: 5, count: 2, version: 7 }]);
  assert.deepEqual(body.wishlist, { productIds: [2], bundleIds: [4] });
});
test('confirmed cart/wishlist merges remove only acknowledged guest entries and retain unresolved data', async () => {
  const store = storage({ [GUEST_KEY]: JSON.stringify({ cart: { 2: 3, legacy: 1, 'bundle:5': 2 }, wishlist: [2, 'bundle:5', 'legacy'], bundleVersions: { 'bundle:5': 7 } }) });
  let requests = 0;
  const service = { mergeCart: async body => { requests++; assert.equal(JSON.parse(store.getItem(MERGE_KEY))['customer-1'].cart.status, 'pending'); return successCart(body); }, mergeWishlist: async body => { requests++; return successWish(body); } };
  const notes = await mergeGuest(mergeOptions(store, service));
  assert.deepEqual(readGuest(store).cart, { legacy: 1 });
  assert.deepEqual(readGuest(store).wishlist, ['legacy']);
  assert.equal(notes.length, 2);
  await mergeGuest(mergeOptions(store, service));
  assert.equal(requests, 2);
});
test('partial merge preserves skipped quantities and prevents automatic replay on later initialization', async () => {
  const store = storage({ [GUEST_KEY]: JSON.stringify({ cart: { 2: 1, 3: 4 }, wishlist: [2, 3] }) });
  let calls = 0;
  const service = { mergeCart: async body => { calls++; const response = successCart({ ...body, items: [body.items[0]] }); return { ...response, skipped: [{ productId: 3, count: 4, reason: 'OUT_OF_STOCK' }] }; },
    mergeWishlist: async () => ({ addedProductIds: [2], alreadyPresentProductIds: [], skippedItems: [{ productId: 3, reason: 'PRODUCT_INACTIVE' }], addedBundleIds: [], alreadyPresentBundleIds: [], skippedBundles: [] }) };
  await mergeGuest(mergeOptions(store, service));
  assert.deepEqual(readGuest(store).cart, { 3: 4 }); assert.deepEqual(readGuest(store).wishlist, [3]);
  await mergeGuest(mergeOptions(store, service)); assert.equal(calls, 1);
});
test('ambiguous cart timeout is never replayed after reload or a different account login', async () => {
  const store = storage({ [GUEST_KEY]: JSON.stringify({ cart: { 2: 3 }, wishlist: [] }) });
  let calls = 0;
  const service = { mergeCart: async () => { calls++; throw new ApiError('Request timed out.', { kind: 'timeout', outcomeUnknown: true }); } };
  await mergeGuest(mergeOptions(store, service));
  const snapshot = store.getItem(GUEST_KEY);
  await mergeGuest(mergeOptions(store, service));
  await mergeGuest({ ...mergeOptions(store, service), accountId: 'different-account' });
  assert.equal(calls, 1); assert.equal(store.getItem(GUEST_KEY), snapshot);
});
test('storage failure or corrupt merge journal prevents dispatch and preserves guest data', async () => {
  for (const broken of [storage({ [MERGE_KEY]: '{bad', [GUEST_KEY]: '{"cart":{"2":1}}' }), { ...storage({ [GUEST_KEY]: '{"cart":{"2":1}}' }), setItem: () => { throw new Error('Storage disabled'); } }]) {
    let calls = 0;
    const notes = await mergeGuest(mergeOptions(broken, { mergeCart: async () => calls++ }));
    assert.equal(calls, 0); assert(notes.length > 0); assert.equal(readGuest(broken).cart[2], 1);
  }
});
test('malformed merge acknowledgements cannot clear data or trigger an automatic resend', async () => {
  const store = storage({ [GUEST_KEY]: '{"cart":{"2":1},"wishlist":[]}' });
  let calls = 0;
  const service = { mergeCart: async () => { calls++; return { requestId: 'wrong' }; } };
  await mergeGuest(mergeOptions(store, service)); await mergeGuest(mergeOptions(store, service));
  assert.equal(calls, 1); assert.equal(readGuest(store).cart[2], 1);
});
test('guest edits made during an in-flight merge retain new quantities after acknowledgement', async () => {
  const store = storage({ [GUEST_KEY]: '{"cart":{"2":1},"wishlist":[]}' });
  await mergeGuest(mergeOptions(store, { mergeCart: async body => { store.setItem(GUEST_KEY, '{"cart":{"2":3,"4":2},"wishlist":[]}'); return successCart(body); } }));
  assert.deepEqual(readGuest(store).cart, { 2: 2, 4: 2 });
});
test('customer shopping adapter preserves server prices and totals instead of using guest pricing', () => {
  const product = { productId: 2, productName: 'Server product', mainImage: '/images/p.png', count: 3, originalPrice: 25, discount: 20, price: 20 };
  const value = adaptShopping({ items: [product], bundles: [], cartTotal: 60 }, { items: [{ ...product, mainImageUrl: '/images/p.png', unitPrice: 20, isAvailable: false, isInStock: false }], bundles: [] }, { assetBaseUrl: 'https://fixture.example.test', products: [{ id: 2, price: 999, stockQuantity: 4 }] });
  assert.equal(value.cartLines[0].price, 20); assert.equal(value.cartTotal, 60);
  assert.equal(value.cartLines[0].image, null);
  assert.equal(value.wishlistItems[0].image, null);
  assert.equal(value.wishlistItems[0].isAvailable, false); assert.deepEqual(value.wishlist, [2]);
});

test('an acknowledged merge recovers local cleanup after interruption without another HTTP request', async () => {
  const before = { cart: { 2: 1 }, wishlist: [], bundleVersions: {} };
  const after = { cart: {}, wishlist: [], bundleVersions: {} };
  for (const snapshot of [before, after]) {
    const store = storage({ [GUEST_KEY]: JSON.stringify(snapshot), [MERGE_KEY]: JSON.stringify({ 'customer-1': { cart: { status: 'acknowledged', before, after, remaining: false } } }) });
    let calls = 0;
    await mergeGuest(mergeOptions(store, { mergeCart: async () => calls++ }));
    assert.equal(calls, 0); assert.deepEqual(readGuest(store), after);
    assert.equal(JSON.parse(store.getItem(MERGE_KEY))['customer-1'].cart.status, 'complete');
  }
});
test('aborted initialization never dispatches a guest merge', async () => {
  const store = storage({ [GUEST_KEY]: '{"cart":{"2":1},"wishlist":[2]}' });
  const controller = new AbortController(); controller.abort();
  let calls = 0;
  await mergeGuest({ ...mergeOptions(store, { mergeCart: async () => calls++, mergeWishlist: async () => calls++ }), signal: controller.signal });
  assert.equal(calls, 0); assert.equal(store.getItem(MERGE_KEY), null);
});
test('registration rejects malformed success data instead of claiming an account was created', async () => {
  const { client } = transport(() => ({ data: null }));
  await assert.rejects(createAuthService(client).register({ fullName: 'Player', phoneNumber: '0599', email: '', password: 'Pass12' }), error => error.kind === 'protocol' && error.outcomeUnknown);
});
