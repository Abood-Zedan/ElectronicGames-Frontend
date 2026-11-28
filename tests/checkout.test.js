import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError } from '../src/api/ApiError.js';
import { createApiClient } from '../src/api/apiClient.js';
import { createCheckoutService } from '../src/services/checkoutService.js';
import { createCustomerShoppingService } from '../src/services/customerShoppingService.js';
import { adaptCheckout } from '../src/adapters/checkoutAdapter.js';
import { checkoutKey, completedCheckoutKey, readCheckoutAttempt, submitCheckout, validateCheckout, checkoutError } from '../src/utils/checkout.js';
import { canCustomerCheckout, loginDestination } from '../src/utils/auth.js';

const guid = '11111111-2222-4333-8444-555555555555';
const values = { city: ' Nablus ', street: ' Main street ' };
const request = { requestId: guid, paymentMethod: 1, city: 'Nablus', street: 'Main street' };
const dto = () => ({ orderId: 42, orderDate: '2026-11-24T12:00:00Z', orderStatus: 'Pending', paymentMethod: 'Cash', paymentStatus: 'Pending',
  city: 'Nablus', street: 'Main street', totalAmount: 280,
  orderItems: [{ productId: 2, productName: 'Console', quantity: 2, originalPrice: 100, discount: 10, unitPrice: 90, lineTotal: 180 }],
  bundleItems: [{ bundleId: 101, version: 7, name: 'Gaming bundle', quantity: 1, unitPrice: 100, lineTotal: 100, components: [] }] });
function storage() {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
}
function locks() {
  let held = false;
  return { request: async (_key, lockOptions, run) => {
    if (lockOptions.ifAvailable && lockOptions.signal !== undefined) {
      throw new DOMException("Failed to execute 'request' on 'LockManager': The 'signal' and 'ifAvailable' options cannot be used together.", 'NotSupportedError');
    }
    if (held) return run(null);
    held = true; try { return await run({}); } finally { held = false; }
  } };
}
const options = (overrides = {}) => ({ storage: storage(), locks: locks(), userId: 'customer-a', uuid: () => guid, values,
  service: { placeOrder: async () => adaptCheckout(dto()) }, ...overrides });
function clientFixture(reply) {
  const calls = [];
  const client = createApiClient({ baseUrl: 'https://checkout.fixture.test', getAccessToken: () => 'fixture-token', adapter: async config => {
    calls.push(config);
    const response = await reply(config);
    return { config, status: response.status || 200, headers: { 'content-type': 'application/json' }, data: JSON.stringify(response.body) };
  } });
  return { client, calls };
}

test('checkout service sends the exact COD request and JWT through centralized Axios without retries', async () => {
  const { client, calls } = clientFixture(async () => ({ body: { success: true, data: dto() } }));
  const signal = new AbortController().signal;
  const result = await createCheckoutService(client).placeOrder(request, { signal });
  assert.equal(result.orderId, 42);
  assert.equal(result.totalAmount, 280);
  assert.deepEqual(result.items.map(item => [item.type, item.quantity, item.unitPrice, item.lineTotal]), [['product', 2, 90, 180], ['bundle', 1, 100, 100]]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://checkout.fixture.test/api/Customer/CheckOuts/PlaceOrder');
  assert.equal(calls[0].method, 'post');
  assert.equal(calls[0].headers.get('Authorization'), 'Bearer fixture-token');
  assert.deepEqual(JSON.parse(calls[0].data), request);
});

for (const data of [null, { ...dto(), orderId: 0 }, { ...dto(), orderItems: null }, { ...dto(), city: 'Different city' }, { ...dto(), paymentMethod: 'Visa' }]) {
  test('malformed or mismatched successful checkout response remains uncertain: ' + JSON.stringify(data)?.slice(0, 45), async () => {
    const { client, calls } = clientFixture(async () => ({ body: { success: true, data } }));
    await assert.rejects(createCheckoutService(client).placeOrder(request), error => error.outcomeUnknown === true);
    assert.equal(calls.length, 1);
  });
}

test('bundle acknowledgement uses the verified endpoint, current version and JWT', async () => {
  const { client, calls } = clientFixture(async () => ({ body: { success: true, data: {} } }));
  await createCustomerShoppingService(client).acknowledgeBundle({ id: 101, version: 8 });
  assert.equal(calls[0].url, 'https://checkout.fixture.test/api/customer/Cart/AcknowledgeBundle/101');
  assert.equal(calls[0].method, 'post');
  assert.deepEqual(JSON.parse(calls[0].data), { version: 8 });
  assert.equal(calls[0].headers.get('Authorization'), 'Bearer fixture-token');
  assert.throws(() => createCustomerShoppingService(client).acknowledgeBundle({ id: 101, version: 0 }));
  assert.equal(calls.length, 1);
});

test('delivery validation trims required values and enforces Backend limits', () => {
  assert.deepEqual(validateCheckout({ city: '', street: ' ' }), { city: 'Enter your city.', street: 'Enter your street.' });
  assert.deepEqual(Object.keys(validateCheckout({ city: 'x'.repeat(201), street: 'x'.repeat(301) })), ['city', 'street']);
  assert.deepEqual(validateCheckout({ city: 'x'.repeat(200), street: 'x'.repeat(300) }), {});
});

test('customer navigation requires actual Customer role and excludes both administrative roles', () => {
  for (const user of [null, { token: 'present' }, { roles: ['Admin'] }, { roles: ['SuperAdmin'] }, { roles: ['Customer', 'Admin'] }]) {
    assert.equal(canCustomerCheckout(user), false);
    if (user?.roles) assert.notEqual(loginDestination(user, '/checkout'), '/checkout');
  }
  assert.equal(canCustomerCheckout({ roles: ['Customer'] }), true);
  assert.equal(loginDestination({ roles: ['Customer'] }, '/checkout'), '/checkout');
});

test('pending journal is durable before dispatch and success preserves unrelated shopping snapshots', async () => {
  const args = options();
  args.storage.setItem('electronicgames.store.v1', 'unchanged guest snapshot');
  args.storage.setItem('electronicgames.merge.v1', 'unchanged merge journal');
  args.service.placeOrder = async body => {
    const pending = readCheckoutAttempt(args.storage, args.userId);
    assert.equal(pending.status, 'pending'); assert.deepEqual(pending.request, body);
    return adaptCheckout(dto());
  };
  const result = await submitCheckout(args);
  assert.equal(result.attempt.status, 'succeeded');
  assert.deepEqual(result.attempt.request, request);
  assert.equal(readCheckoutAttempt(args.storage, args.userId).receipt.orderId, 42);
  assert.equal(args.storage.getItem('electronicgames.store.v1'), 'unchanged guest snapshot');
  assert.equal(args.storage.getItem('electronicgames.merge.v1'), 'unchanged merge journal');
});

test('successive orders use fresh RequestIds and retain immutable completed receipts', async () => {
  const args = options();
  const first = (await submitCheckout(args)).attempt;
  const firstSnapshot = args.storage.getItem(completedCheckoutKey(args.userId, guid));
  assert.deepEqual(JSON.parse(firstSnapshot), first);
  const nextId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const secondReceipt = adaptCheckout({ ...dto(), orderId: 43, totalAmount: 50, bundleItems: [],
    orderItems: [{ productId: 99, productName: 'New cart product', quantity: 1, unitPrice: 50, lineTotal: 50 }] });
  let sent = 0;
  args.service.placeOrder = async body => { sent++; assert.equal(body.requestId, nextId); return secondReceipt; };
  const second = await submitCheckout({ ...args, expectedRequestId: guid, uuid: () => nextId });
  assert.equal(second.attempt.receipt.orderId, 43);
  assert.notEqual(second.attempt.request.requestId, first.request.requestId);
  assert.equal(args.storage.getItem(completedCheckoutKey(args.userId, guid)), firstSnapshot);
  assert.deepEqual(JSON.parse(args.storage.getItem(completedCheckoutKey(args.userId, nextId))), second.attempt);
  const active = args.storage.getItem(checkoutKey(args.userId));
  for (const id of [guid, nextId]) {
    await assert.rejects(submitCheckout({ ...args, expectedRequestId: nextId, uuid: () => id }), /fresh RequestId/);
  }
  await assert.rejects(submitCheckout({ ...args, resume: true }), /no unresolved checkout/);
  assert.equal(args.storage.getItem(checkoutKey(args.userId)), active);
  assert.equal(sent, 1);
});

test('legacy completed attempt is preserved before rollover, and failed preservation prevents dispatch', async () => {
  for (const failArchive of [false, true]) {
    const args = options(), previous = { userId: args.userId, status: 'succeeded', request, receipt: adaptCheckout(dto()) };
    const original = JSON.stringify(previous);
    args.storage.setItem(checkoutKey(args.userId), original);
    let sent = 0;
    const write = args.storage.setItem;
    if (failArchive) args.storage.setItem = (key, value) => { if (key.includes(':completed:')) throw new Error('Archive storage unavailable'); write(key, value); };
    args.service.placeOrder = async () => {
      sent++;
      assert.equal(args.storage.getItem(completedCheckoutKey(args.userId, guid)), original);
      return adaptCheckout({ ...dto(), orderId: 43 });
    };
    const next = { ...args, expectedRequestId: guid, uuid: () => 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee' };
    if (failArchive) {
      await assert.rejects(submitCheckout(next), /Archive storage unavailable/);
      assert.equal(args.storage.getItem(checkoutKey(args.userId)), original);
      assert.equal(sent, 0);
    } else {
      assert.equal((await submitCheckout(next)).attempt.receipt.orderId, 43);
      assert.equal(args.storage.getItem(completedCheckoutKey(args.userId, guid)), original);
      assert.equal(sent, 1);
    }
  }
});

test('uncertain second order retains its exact request while the completed first order stays immutable', async () => {
  const args = options();
  await submitCheckout(args);
  const firstSnapshot = args.storage.getItem(completedCheckoutKey(args.userId, guid));
  const nextId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  args.service.placeOrder = async () => { throw new ApiError('Connection lost', { outcomeUnknown: true }); };
  await submitCheckout({ ...args, expectedRequestId: guid, uuid: () => nextId });
  const unresolved = readCheckoutAttempt(args.storage, args.userId);
  assert.equal(unresolved.status, 'uncertain');
  await assert.rejects(submitCheckout({ ...args, expectedRequestId: nextId }), /Resume the saved/);
  let resumed;
  args.service.placeOrder = async body => { resumed = JSON.stringify(body); return adaptCheckout({ ...dto(), orderId: 43 }); };
  const result = await submitCheckout({ ...args, resume: true, values: { city: 'Different', street: 'Different' } });
  assert.equal(resumed, JSON.stringify(unresolved.request));
  assert.equal(result.attempt.request.requestId, nextId);
  assert.equal(result.attempt.receipt.orderId, 43);
  assert.equal(args.storage.getItem(completedCheckoutKey(args.userId, guid)), firstSnapshot);
});

test('uncertain checkout survives reload and only explicit resume sends identical RequestId and body', async () => {
  const bodies = [], args = options();
  args.service.placeOrder = async body => { bodies.push(JSON.stringify(body)); throw new ApiError('Timed out', { outcomeUnknown: true, kind: 'timeout' }); };
  await submitCheckout(args);
  assert.equal(readCheckoutAttempt(args.storage, args.userId).status, 'uncertain');
  assert.equal(bodies.length, 1);
  await assert.rejects(submitCheckout({ ...args, expectedRequestId: guid }), /Resume the saved/);
  assert.equal(bodies.length, 1);
  args.service.placeOrder = async body => { bodies.push(JSON.stringify(body)); return adaptCheckout(dto()); };
  const result = await submitCheckout({ ...args, resume: true, values: { city: 'Changed', street: 'Changed' }, uuid: () => { throw new Error('No new ID on resume'); } });
  assert.equal(result.attempt.status, 'succeeded');
  assert.equal(bodies.length, 2); assert.equal(bodies[0], bodies[1]);
});

test('pending crash record is resumed, never silently replaced; attempts are isolated by user', async () => {
  const args = options();
  args.storage.setItem(checkoutKey(args.userId), JSON.stringify({ userId: args.userId, status: 'pending', request }));
  await assert.rejects(submitCheckout({ ...args, expectedRequestId: guid }), /Resume/);
  assert.equal((await submitCheckout({ ...args, userId: 'customer-b' })).attempt.status, 'succeeded');
  assert.equal(readCheckoutAttempt(args.storage, args.userId).status, 'pending');
  assert.equal((await submitCheckout({ ...args, resume: true })).attempt.receipt.orderId, 42);
});

test('cross-tab lock and changed journal prevent duplicate dispatches', async () => {
  let finish, calls = 0;
  const args = options({ service: { placeOrder: async () => { calls++; return new Promise(resolve => { finish = resolve; }); } } });
  const first = submitCheckout(args);
  await Promise.resolve();
  await assert.rejects(submitCheckout(args), /already running/);
  assert.equal(calls, 1);
  finish(adaptCheckout(dto())); await first;
  await assert.rejects(submitCheckout(args), /changed in another tab/);
  assert.equal(calls, 1);
});

test('browser rejects signal plus ifAvailable, while checkout uses valid exclusive non-waiting lock options', async () => {
  const manager = locks(), controller = new AbortController();
  const browserError = "Failed to execute 'request' on 'LockManager': The 'signal' and 'ifAvailable' options cannot be used together.";
  await assert.rejects(manager.request('reproduce', { mode: 'exclusive', ifAvailable: true, signal: controller.signal }, () => {
    assert.fail('The browser must reject these options before invoking the callback');
  }), error => error.name === 'NotSupportedError' && error.message === browserError);
  let acquired = 0, sent = 0;
  const args = options({ signal: controller.signal, locks: { request: (name, lockOptions, run) => {
    acquired++;
    assert.equal(name, 'electronicgames.checkout:customer-a');
    assert.deepEqual(lockOptions, { mode: 'exclusive', ifAvailable: true });
    return manager.request(name, lockOptions, run);
  } } });
  args.service.placeOrder = async (body, requestOptions) => {
    sent++; assert.equal(requestOptions.signal, controller.signal); assert.deepEqual(body, request);
    assert.equal(readCheckoutAttempt(args.storage, args.userId).status, 'pending');
    return adaptCheckout(dto());
  };
  assert.equal((await submitCheckout(args)).attempt.status, 'succeeded');
  assert.equal(acquired, 1); assert.equal(sent, 1);
});

test('lock contention preserves an unresolved attempt and never dispatches or overwrites its request', async () => {
  const args = options(), pending = JSON.stringify({ userId: args.userId, status: 'uncertain', request });
  args.storage.setItem(checkoutKey(args.userId), pending);
  let release, sent = 0;
  const holder = args.locks.request('electronicgames.checkout:' + args.userId, { mode: 'exclusive' }, () => new Promise(resolve => { release = resolve; }));
  args.service.placeOrder = async () => { sent++; return adaptCheckout(dto()); };
  await assert.rejects(submitCheckout({ ...args, resume: true }), /already running in another tab/);
  assert.equal(sent, 0); assert.equal(args.storage.getItem(checkoutKey(args.userId)), pending);
  release(); await holder;
  assert.equal((await submitCheckout({ ...args, resume: true })).attempt.status, 'succeeded');
  assert.equal(sent, 1);
});

test('session cancellation before the acquired-lock callback cannot write or send an order', async () => {
  const controller = new AbortController(); let sent = 0;
  const args = options({ signal: controller.signal, locks: { request: async (_name, lockOptions, run) => {
    assert.deepEqual(lockOptions, { mode: 'exclusive', ifAvailable: true });
    controller.abort(); return run({});
  } }, service: { placeOrder: async () => { sent++; } } });
  await assert.rejects(submitCheckout(args), /session ended/);
  assert.equal(sent, 0); assert.equal(args.storage.getItem(checkoutKey(args.userId)), null);
});

test('cancellation after dispatch retains uncertainty and holds the exclusive lock until the request settles', async () => {
  const controller = new AbortController(); let finish;
  const args = options({ signal: controller.signal, service: { placeOrder: async (_body, requestOptions) => {
    assert.equal(requestOptions.signal, controller.signal);
    return new Promise((resolve, reject) => { finish = () => reject(new ApiError('Request canceled.', { kind: 'aborted', outcomeUnknown: true })); });
  } } });
  const first = submitCheckout(args);
  await Promise.resolve(); controller.abort();
  await assert.rejects(submitCheckout({ ...args, signal: undefined, resume: true }), /already running/);
  finish(); const result = await first;
  assert.equal(result.attempt.status, 'uncertain');
  assert.deepEqual(readCheckoutAttempt(args.storage, args.userId).request, request);
});

test('storage failure, corrupt journal, unsupported locks and cancelled sessions cannot dispatch', async () => {
  for (const mode of ['write', 'corrupt', 'receipt', 'locks', 'abort']) {
    let calls = 0;
    const args = options({ service: { placeOrder: async () => { calls++; } } });
    if (mode === 'write') args.storage.setItem = () => { throw new Error('Storage full'); };
    if (mode === 'corrupt') args.storage.setItem(checkoutKey(args.userId), '{broken');
    if (mode === 'receipt') args.storage.setItem(checkoutKey(args.userId), JSON.stringify({ userId: args.userId, status: 'succeeded', request, receipt: { orderId: 1 } }));
    if (mode === 'locks') args.locks = null;
    if (mode === 'abort') { const controller = new AbortController(); controller.abort(); args.signal = controller.signal; }
    await assert.rejects(submitCheckout(args)); assert.equal(calls, 0, mode);
  }
});

test('confirmed success remains success if receipt persistence fails; pending disk record prevents a new order', async () => {
  const args = options(), write = args.storage.setItem;
  let writes = 0;
  args.storage.setItem = (key, value) => { if (++writes > 1) throw new Error('Storage full'); write(key, value); };
  const result = await submitCheckout(args);
  assert.equal(result.attempt.status, 'succeeded'); assert.equal(result.attempt.receipt.orderId, 42);
  assert.match(result.persistenceError, /order succeeded/);
  assert.equal(readCheckoutAttempt(args.storage, args.userId).status, 'pending');
});

test('a rejection while resuming an uncertain attempt does not erase the earlier uncertainty', async () => {
  const args = options();
  args.storage.setItem(checkoutKey(args.userId), JSON.stringify({ userId: args.userId, status: 'uncertain', request }));
  args.service.placeOrder = async () => { throw new ApiError('Forbidden', { status: 403, code: 'ACCOUNT_DISABLED' }); };
  const result = await submitCheckout({ ...args, resume: true });
  assert.equal(result.attempt.status, 'uncertain'); assert.deepEqual(result.attempt.request, request);
});

for (const code of ['EMPTY_CART', 'INVALID_REQUEST', 'INVALID_QUANTITY', 'PRODUCT_UNAVAILABLE', 'INSUFFICIENT_STOCK', 'INVALID_PRODUCT_PRICE',
  'ORDER_TOTAL_TOO_LARGE', 'BUNDLE_VERSION_CHANGED', 'BUNDLE_UNAVAILABLE', 'BUNDLE_NOT_IN_CART', 'INVALID_BUNDLE_SELECTION',
  'PAYMENT_METHOD_NOT_SUPPORTED', 'INVALID_REQUEST_ID', 'PROFILE_UPDATE_FAILED', 'FORBIDDEN', 'ACCOUNT_DISABLED', 'CUSTOMER_NOT_FOUND', 'UNAUTHENTICATED',
  'CHECKOUT_CONFLICT', 'CHECKOUT_REQUEST_CONFLICT']) {
  test('documented rejection preserves status, details and request without retry: ' + code, async () => {
    let calls = 0;
    const args = options({ service: { placeOrder: async () => { calls++; throw new ApiError('Backend validation', { status: 409, code, details: { City: ['Review city'] } }); } } });
    const result = await submitCheckout(args);
    assert.equal(calls, 1); assert.equal(result.attempt.code, code); assert.equal(result.attempt.httpStatus, 409);
    assert.deepEqual(result.attempt.details, { City: ['Review city'] }); assert.deepEqual(result.attempt.request, request);
    assert.equal(result.attempt.status, code.startsWith('CHECKOUT_') ? 'uncertain' : 'rejected');
    assert(checkoutError({ code, message: 'Backend validation' }));
  });
}
