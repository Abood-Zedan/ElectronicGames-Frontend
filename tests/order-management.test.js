import test from 'node:test';
import assert from 'node:assert/strict';
import { adaptAdminOrderDetails, adaptAdminOrderPage } from '../src/adapters/adminOrderAdapter.js';
import { createAdminOrderService } from '../src/services/adminOrderService.js';
import { createApiClient } from '../src/api/apiClient.js';
import { availableOrderActions, orderDateLabel, orderQuery, orderTransitionBody, paymentMethodLabel } from '../src/utils/orderManagement.js';
import { money } from '../src/utils/catalog.js';
import { savedOrder, orderSummary, orderPage, orderStatistics } from './fixtures/adminOrders.js';

test('order DTOs retain numeric IDs, UTC dates, nullable customer fields and exact historical amounts', () => {
  const result = adaptAdminOrderDetails(savedOrder);
  assert.equal(result.id, 41); assert.equal(result.userId, 'customer-identity'); assert.equal(result.date, '2026-11-01T10:30:00.000Z');
  assert.deepEqual(result.items[0], { productId: 7, name: 'Saved controller', quantity: 2, unitPrice: 90, originalPrice: 100, discount: 10, lineTotal: 180 });
  assert.equal(result.bundleItems[0].version, 3); assert.equal(result.bundleItems[0].image, savedOrder.bundleItems[0].image); assert.equal(result.bundleItems[0].components[0].quantityPerBundle, 2);
  const legacy = adaptAdminOrderDetails({ ...savedOrder, customerName: null, customerEmail: null, items: [{ ...savedOrder.items[0], originalPrice: null, discount: null, price: 81.37, totalPrice: 162.74 }] });
  assert.equal(legacy.customerName, null); assert.equal(legacy.items[0].originalPrice, null); assert.equal(legacy.items[0].discount, null); assert.equal(legacy.items[0].unitPrice, 81.37); assert.equal(legacy.totalAmount, 240);
  assert.equal(orderDateLabel(result.date), '1 Nov 2026, 10:30'); assert.match(money(result.totalAmount), /240/); assert.match(money(result.totalAmount), /₪/);
});
test('complete pages are not truncated to Overview latest five and empty/out-of-range pages are valid', () => {
  const items = Array.from({ length: 20 }, (_, i) => orderSummary({ ...savedOrder, id: i + 1 }));
  assert.equal(adaptAdminOrderPage(orderPage(items, 21)).items.length, 20);
  assert.equal(adaptAdminOrderPage(orderPage([orderSummary()], 21, 2)).page, 2);
  assert.deepEqual(adaptAdminOrderPage(orderPage([])).items, []);
  assert.deepEqual(adaptAdminOrderPage(orderPage([], 0, 2)).items, []);
  assert.throws(() => adaptAdminOrderPage(orderPage([orderSummary(), orderSummary()])), /duplicate/);
  assert.throws(() => adaptAdminOrderPage(orderPage([], 21)), /completeness/);
});
test('malformed IDs, enums, amounts, items and dates fail without fabricating fields', () => {
  for (const patch of [{ id: '41' }, { status: 'Unknown' }, { paymentMethod: 'Stripe' }, { paymentStatus: 'Success' }, { totalAmount: -1 }, { orderDate: 'not a date' }, { items: null }, { bundleItems: null }]) assert.throws(() => adaptAdminOrderDetails({ ...savedOrder, ...patch }));
  assert.throws(() => adaptAdminOrderDetails({ ...savedOrder, items: [{ ...savedOrder.items[0], discount: 101 }] }));
  assert.equal(adaptAdminOrderDetails({ ...savedOrder, bundleItems: [{ ...savedOrder.bundleItems[0], image: 'https://untrusted.test/logo.svg' }] }).bundleItems[0].image, null);
});
test('server filters match actual DTO names; invalid ranges and unsupported parameters do not become API requests', () => {
  assert.deepEqual(orderQuery({ status: 'Canceled', paymentMethod: 'Cash', paymentStatus: 'Pending', from: '2026-11-01', to: '2026-11-21', search: 'ignored' }, 2), { Page: 2, Status: 'Canceled', PaymentMethod: 'Cash', PaymentStatus: 'Pending', From: '2026-11-01', To: '2026-11-21' });
  for (const filter of [{ status: 'All' }, { paymentStatus: 'Invalid' }, { paymentMethod: 'Card' }, { from: '2026-02-30' }, { from: '2026-11-22', to: '2026-11-21' }]) assert.throws(() => orderQuery(filter));
  assert.throws(() => orderQuery({}, 0));
});
test('only actual status transitions are offered, including Visa and cash guards; no cancellation or payment operations', () => {
  const order = adaptAdminOrderDetails(savedOrder);
  assert.deepEqual(availableOrderActions(order), ['Approve']);
  assert.deepEqual(availableOrderActions({ ...order, paymentMethod: 'Visa' }), []);
  assert.deepEqual(availableOrderActions({ ...order, paymentMethod: 'Visa', paymentStatus: 'Paid' }), ['Approve']);
  assert.deepEqual(availableOrderActions({ ...order, status: 'Approved' }), ['Ship']);
  assert.deepEqual(availableOrderActions({ ...order, status: 'Shipped' }), ['Deliver']);
  assert.deepEqual(availableOrderActions({ ...order, status: 'Shipped', paymentStatus: 'Paid' }), []);
  for (const status of ['Pending', 'Approved', 'Shipped', 'Delivered', 'Canceled']) {
    assert(!availableOrderActions({ ...order, status }).includes('Cancel'));
    assert.throws(() => orderTransitionBody({ ...order, status }, 'Cancel'));
    assert.throws(() => orderTransitionBody({ ...order, status }, 'MarkPaid'));
  }
  assert.deepEqual(availableOrderActions({ ...order, status: 'Delivered' }), []);
  assert.throws(() => orderTransitionBody(order, 'Ship'));
});
test('ship and COD delivery bodies follow request DTOs and require actual collection confirmation', () => {
  const order = adaptAdminOrderDetails(savedOrder);
  assert.equal(orderTransitionBody(order, 'Approve'), undefined);
  assert.deepEqual(orderTransitionBody({ ...order, status: 'Approved' }, 'Ship', { carrierName: ' Carrier ', trackingNumber: ' Track ' }), { carrierName: 'Carrier', trackingNumber: 'Track' });
  assert.throws(() => orderTransitionBody({ ...order, status: 'Approved' }, 'Ship', { carrierName: 'x'.repeat(101), trackingNumber: 'x' }));
  assert.throws(() => orderTransitionBody({ ...order, status: 'Shipped' }, 'Deliver'));
  assert.deepEqual(orderTransitionBody({ ...order, status: 'Shipped' }, 'Deliver', { confirmCashCollected: true }), { confirmCashCollected: true });
  assert.deepEqual(orderTransitionBody({ ...order, status: 'Shipped', paymentMethod: 'Visa' }, 'Deliver'), { confirmCashCollected: false });
  assert.equal(paymentMethodLabel('Cash'), 'Cash on delivery'); assert.equal(paymentMethodLabel('Visa'), 'Visa');
});
function fixture(failure) {
  const calls = [];
  const client = createApiClient({ baseUrl: 'https://orders.fixture.test', getAccessToken: () => 'fixture-token', adapter: async config => {
    calls.push(config); assert.equal(config.apiAuth, true); assert.equal(config.headers.get('Authorization'), 'Bearer fixture-token');
    if (failure) throw failure;
    const path = new URL(config.url).pathname;
    const data = path.endsWith('Statistics') ? orderStatistics : path.endsWith('GetAll') ? orderPage() : savedOrder;
    return { config, status: 200, headers: {}, data: JSON.stringify({ success: true, data }) };
  } });
  return { service: createAdminOrderService(client), calls };
}
test('centralized client uses only verified authenticated read and PATCH paths with numeric IDs', async () => {
  const { service, calls } = fixture(); const controller = new AbortController();
  await service.getOrders({ status: 'Pending' }, 1, { signal: controller.signal }); await service.getStatistics();
  const order = await service.getOrder('41');
  await service.transition(order, 'Approve');
  await service.transition({ ...order, status: 'Approved' }, 'Ship', { carrierName: 'Carrier', trackingNumber: '123' });
  await service.transition({ ...order, status: 'Shipped' }, 'Deliver', { confirmCashCollected: true });
  assert.deepEqual(calls.map(c => [c.method, new URL(c.url).pathname]), [['get','/api/Admin/AdminOrders/GetAll'], ['get','/api/Admin/AdminOrders/Statistics'], ['get','/api/Admin/AdminOrders/GetById/41'], ['patch','/api/Admin/AdminOrders/Approve/41'], ['patch','/api/Admin/AdminOrders/Ship/41'], ['patch','/api/Admin/AdminOrders/Deliver/41']]);
  assert.equal(new URL(calls[0].url).searchParams.get('Status'), 'Pending'); assert.equal(new URL(calls[0].url).searchParams.get('Page'), '1');
  assert.equal(calls[3].data, undefined); assert.deepEqual(JSON.parse(calls[4].data), { carrierName: 'Carrier', trackingNumber: '123' });
  assert.deepEqual(JSON.parse(calls[5].data), { confirmCashCollected: true });
  await assert.rejects(service.getOrder('text'), { code: 'INVALID_ID' }); assert.equal(calls.length, 6);
  assert.equal(service.cancel, undefined); assert.equal(service.markPaid, undefined);
});
test('aborted reads do not dispatch and network mutations are ambiguous without retries or stock writes', async () => {
  const { service, calls } = fixture(new Error('Connection lost')); const controller = new AbortController(); controller.abort();
  await assert.rejects(service.getOrders({}, 1, { signal: controller.signal }), { name: 'AbortError' }); assert.equal(calls.length, 0);
  await assert.rejects(service.transition(adaptAdminOrderDetails(savedOrder), 'Approve'), error => error.outcomeUnknown === true);
  assert.equal(calls.length, 1); assert.match(calls[0].url, /Approve\/41$/);
});
test('malformed mutation success is uncertain and wrong details/page IDs are rejected', async () => {
  const client = { get: async () => ({ data: orderPage([], 0, 2) }), patch: async () => ({ data: {} }) };
  const service = createAdminOrderService(client);
  await assert.rejects(service.getOrders(), /requested order page/);
  await assert.rejects(service.transition(adaptAdminOrderDetails(savedOrder), 'Approve'), error => error.outcomeUnknown === true);
  client.get = async () => ({ data: { ...savedOrder, id: 42 } });
  await assert.rejects(service.getOrder(41), /requested order identifier/);
});
