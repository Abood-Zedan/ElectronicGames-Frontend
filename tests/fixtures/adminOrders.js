export const savedOrder = {
  id: 41, userId: 'customer-identity', customerName: 'Order Customer', customerEmail: 'customer@example.test', customerPhoneNumber: '+970599123456',
  status: 'Pending', paymentMethod: 'Cash', paymentStatus: 'Pending', totalAmount: 240, orderDate: '2026-11-01T10:30:00',
  shippedDate: null, deliveredDate: null, paymentId: null, carrierName: null, trackingNumber: null, city: 'Nablus', street: 'Saved street',
  items: [{ productId: 7, productName: 'Saved controller', count: 2, price: 90, originalPrice: 100, discount: 10, totalPrice: 180 }],
  bundleItems: [{ bundleId: 9, version: 3, name: 'Saved bundle', description: 'Historical bundle', image: 'https://egfixture.blob.core.windows.net/storefront-media/bundles/snapshot.png', quantity: 1, unitPrice: 60, lineTotal: 60, components: [{ productId: 8, productName: 'Saved accessory', image: null, quantityPerBundle: 2 }] }],
};
export const orderSummary = (order = savedOrder) => ({ id: order.id, userId: order.userId, customerName: order.customerName, status: order.status, paymentMethod: order.paymentMethod, paymentStatus: order.paymentStatus, totalAmount: order.totalAmount, orderDate: order.orderDate, itemsCount: order.items.length + order.bundleItems.length });
export const orderPage = (items = [orderSummary()], totalCount = items.length, page = 1) => ({ items, totalCount, page, pageSize: 20 });
export const orderStatistics = { totalOrders: 1, pendingOrders: 1, approvedOrders: 0, shippedOrders: 0, deliveredOrders: 0, canceledOrders: 0, paidOrders: 0, unpaidOrders: 1, totalRevenue: 0, totalPendingAmount: 240 };
