import { amount, array, invalidResponse, numericId, quantity, record, text } from './contract.js';
import { orderDate, orderStatuses } from './dashboardOverviewAdapter.js';
import { resolveAssetUrl } from '../utils/assets.js';

const optionalText = (value, field) => value == null ? null : text(value, field);
const optionalAmount = (value, field) => value == null ? null : amount(value, field);
function supported(value, choices, field) {
  if (!choices.includes(value)) invalidResponse(field);
  return value;
}

export function adaptCustomerOrder(dto) {
  record(dto, 'customer order');
  return {
    id: numericId(dto.orderId, 'order identifier'),
    date: orderDate(dto.orderDate).toISOString(),
    status: supported(dto.orderStatus, orderStatuses, 'order status'),
    paymentMethod: supported(dto.paymentMethod, ['Cash', 'Visa'], 'payment method'),
    paymentStatus: supported(dto.paymentStatus, ['Pending', 'Paid', 'Failed', 'Refunded'], 'payment status'),
    totalAmount: amount(dto.totalAmount, 'order total'),
    city: optionalText(dto.city, 'city'), street: optionalText(dto.street, 'street'),
  };
}

export function adaptCustomerOrders(dto) {
  const orders = array(dto, 'customer orders').map(adaptCustomerOrder);
  if (new Set(orders.map(order => order.id)).size !== orders.length) invalidResponse('duplicate order identifiers');
  return orders.sort((a, b) => Date.parse(b.date) - Date.parse(a.date) || b.id - a.id);
}

export function adaptCustomerOrderDetails(dto) {
  const order = adaptCustomerOrder(dto);
  const items = array(dto.orderItems, 'saved order items').map(item => {
    record(item, 'saved product');
    return { productId: numericId(item.productId, 'product identifier'),
      name: text(item.productName, 'saved product name'), quantity: quantity(item.quantity),
      originalPrice: optionalAmount(item.originalPrice, 'original price'), discount: optionalAmount(item.discount, 'discount'),
      unitPrice: amount(item.unitPrice, 'unit price'), lineTotal: amount(item.lineTotal, 'line total') };
  });
  const bundleItems = array(dto.bundleItems, 'saved bundle items').map(item => {
    record(item, 'saved bundle');
    return { bundleId: numericId(item.bundleId, 'bundle identifier'), version: numericId(item.version, 'bundle version'),
      name: text(item.name, 'saved bundle name'), description: optionalText(item.description, 'bundle description'),
      image: resolveAssetUrl(item.image), quantity: quantity(item.quantity),
      unitPrice: amount(item.unitPrice, 'bundle unit price'), lineTotal: amount(item.lineTotal, 'bundle line total'),
      components: array(item.components, 'saved bundle components').map(component => {
        record(component, 'saved component');
        return { productId: numericId(component.productId, 'component identifier'),
          name: text(component.productName, 'saved component name'), image: resolveAssetUrl(component.image),
          quantityPerBundle: quantity(component.quantityPerBundle, 'quantity per bundle') };
      }) };
  });
  return { ...order, items, bundleItems,
    itemCount: [...items, ...bundleItems].reduce((sum, item) => sum + item.quantity, 0) };
}
