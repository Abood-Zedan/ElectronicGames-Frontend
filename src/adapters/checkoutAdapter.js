import { array, record, numericId, text, amount, invalidResponse } from './contract.js';

export function adaptCheckout(dto) {
  record(dto, 'checkout receipt');
  const line = (item, bundle) => {
    record(item, 'order line');
    return { ...item, id: numericId(bundle ? item.bundleId : item.productId), type: bundle ? 'bundle' : 'product',
      name: text(bundle ? item.name : item.productName, 'order item name'),
      quantity: numericId(item.quantity, 'order quantity'), unitPrice: amount(item.unitPrice, 'order unit price'),
      lineTotal: amount(item.lineTotal, 'order line total') };
  };
  const receipt = { orderId: numericId(dto.orderId, 'order identifier'), orderDate: text(dto.orderDate, 'order date'),
    orderStatus: text(dto.orderStatus, 'order status'), paymentMethod: text(dto.paymentMethod, 'payment method'),
    paymentStatus: text(dto.paymentStatus, 'payment status'), city: text(dto.city, 'delivery city'), street: text(dto.street, 'delivery street'),
    totalAmount: amount(dto.totalAmount, 'order total'),
    items: [...array(dto.orderItems, 'order items').map(item => line(item, false)),
      ...array(dto.bundleItems, 'order bundles').map(item => line(item, true))] };
  if (!receipt.items.length || receipt.paymentMethod !== 'Cash') invalidResponse('checkout receipt');
  return receipt;
}
