import test from 'node:test';
import assert from 'node:assert/strict';
import { createApiClient } from '../src/api/apiClient.js';
import { createCustomerOrderService } from '../src/services/customerOrderService.js';
import { adaptCustomerOrderDetails, adaptCustomerOrders } from '../src/adapters/customerOrderAdapter.js';

const summary = (id = 1) => ({ orderId: id, orderDate: '2026-11-24T10:00:00', orderStatus: 'Pending', paymentMethod: 'Cash', paymentStatus: 'Pending', totalAmount: 290, city: null, street: null });
const details = () => ({ ...summary(), orderItems: [{ productId: 5, productName: 'Saved console', quantity: 2, originalPrice: 100, discount: 10, unitPrice: 90, lineTotal: 180 }], bundleItems: [{ bundleId: 8, version: 3, name: 'Saved bundle', description: 'Historic description', image: 'https://egmedia.blob.core.windows.net/storefront-media/bundles/saved.png', quantity: 1, unitPrice: 110, lineTotal: 110, components: [{ productId: 9, productName: 'Saved game', quantityPerBundle: 2, image: 'https://egmedia.blob.core.windows.net/storefront-media/products/game.png' }] }] });

test('customer adapters retain historical fields and bundle snapshots without current catalog lookups', () => {
  const order = adaptCustomerOrderDetails(details());
  assert.equal(order.id, 1); assert.equal(order.date, '2026-11-24T10:00:00.000Z');
  assert.equal(order.city, null); assert.equal(order.itemCount, 3);
  assert.deepEqual(order.items[0], { productId: 5, name: 'Saved console', quantity: 2, originalPrice: 100, discount: 10, unitPrice: 90, lineTotal: 180 });
  assert.equal('image' in order.items[0], false);
  assert.equal(order.bundleItems[0].version, 3);
  assert.equal(order.bundleItems[0].components[0].quantityPerBundle, 2);
  assert.equal(order.bundleItems[0].components[0].image, details().bundleItems[0].components[0].image);
  assert.equal(order.totalAmount, 290);
});
test('customer list accepts empty history and sorts newest first, then largest ID', () => {
  assert.deepEqual(adaptCustomerOrders([]), []);
  assert.deepEqual(adaptCustomerOrders([summary(), { ...summary(2), orderDate: '2026-11-25T10:00:00Z' }, summary(3)]).map(order => order.id), [2, 3, 1]);
});
test('legacy orders retain missing optional values, Visa and empty historical lines', () => {
  const order = adaptCustomerOrderDetails({ ...summary(), paymentMethod: 'Visa', orderItems: [], bundleItems: [] });
  assert.equal(order.itemCount, 0); assert.equal(order.paymentMethod, 'Visa');
  const dto = details(); delete dto.orderItems[0].originalPrice; delete dto.orderItems[0].discount;
  assert.equal(adaptCustomerOrderDetails(dto).items[0].originalPrice, null);
  assert.equal(adaptCustomerOrderDetails(dto).items[0].discount, null);
  dto.bundleItems[0].image = 'javascript:alert(1)';
  assert.equal(adaptCustomerOrderDetails(dto).bundleItems[0].image, null);
});
test('malformed customer payloads fail explicitly instead of inventing data', () => {
  for (const dto of [null, {}, { ...summary(), orderId: '1' }, { ...summary(), orderStatus: 'Processing' }, { ...summary(), totalAmount: -1 }]) {
    assert.throws(() => adaptCustomerOrders([dto]), { code: 'INVALID_RESPONSE' });
  }
  assert.throws(() => adaptCustomerOrders([summary(), summary()]), { code: 'INVALID_RESPONSE' });
  assert.throws(() => adaptCustomerOrderDetails({ ...summary(), orderItems: null, bundleItems: [] }), { code: 'INVALID_RESPONSE' });
});

function fixture(body, status = 200) {
  const calls = [];
  const client = createApiClient({ baseUrl: 'https://orders.fixture.test', getAccessToken: () => 'fixture-token', adapter: async config => {
    calls.push(config);
    return { config, status, headers: { 'content-type': 'application/json' }, data: JSON.stringify(body) };
  } });
  return { service: createCustomerOrderService(client), calls };
}
test('customer service uses only exact authenticated GET endpoints and centralized envelope handling', async () => {
  const list = fixture({ success: true, data: [summary()] });
  const signal = new AbortController().signal;
  assert.equal((await list.service.getOrders({ signal }))[0].id, 1);
  assert.equal(list.calls[0].url, 'https://orders.fixture.test/api/Customer/Orders');
  assert.equal(list.calls[0].method, 'get'); assert.equal(list.calls[0].headers.get('Authorization'), 'Bearer fixture-token');
  const detail = fixture({ success: true, data: details() });
  assert.equal((await detail.service.getOrder('1', { signal })).id, 1);
  assert.equal(detail.calls[0].url, 'https://orders.fixture.test/api/Customer/Orders/1');
  assert.equal(detail.calls[0].method, 'get'); assert.equal(detail.calls[0].data, undefined);
  assert(detail.calls[0].signal);
  await assert.rejects(detail.service.getOrder('text'), { code: 'INVALID_ID' });
  assert.equal(detail.calls.length, 1);
  await assert.rejects(detail.service.getOrder(2), { code: 'INVALID_RESPONSE' });
});
for (const status of [401, 403, 404, 503]) test(`customer service preserves HTTP ${status} errors without retries`, async () => {
  const { service, calls } = fixture({ success: false, errorCode: status === 404 ? 'ORDER_NOT_FOUND' : 'UNAVAILABLE', message: 'Unavailable' }, status);
  await assert.rejects(service.getOrder(1), error => error.status === status);
  assert.equal(calls.length, 1);
});
test('customer GET cancellation is preserved', async () => {
  const { service, calls } = fixture({ success: true, data: [] });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(service.getOrders({ signal: controller.signal }), error => error.name === 'AbortError');
  assert.equal(calls.length, 0);
});
