import { amount, array, invalidResponse, numericId, quantity, record, text } from './contract.js';
import { adaptPageTotal, orderDate, orderStatuses } from './dashboardOverviewAdapter.js';
import { resolveAssetUrl } from '../utils/assets.js';

export const paymentMethods = ['Cash', 'Visa'];
export const paymentStatuses = ['Pending', 'Paid', 'Failed', 'Refunded'];
const optionalText = value => value == null ? null : text(value, 'order text');
const optionalDate = value => value == null ? null : orderDate(value).toISOString();
function member(value, values) {
  if (!values.includes(value)) invalidResponse('order status');
  return value;
}
function summary(dto) {
  record(dto, 'order');
  return { id: numericId(dto.id), userId: text(dto.userId, 'customer identifier'), customerName: optionalText(dto.customerName),
    status: member(dto.status, orderStatuses), paymentMethod: member(dto.paymentMethod, paymentMethods),
    paymentStatus: member(dto.paymentStatus, paymentStatuses), totalAmount: amount(dto.totalAmount, 'order total'),
    date: orderDate(dto.orderDate).toISOString() };
}
export function adaptAdminOrderPage(dto) {
  const totalCount = adaptPageTotal(dto);
  if (dto.pageSize !== 20) invalidResponse('order page size');
  const items = dto.items.map(item => ({ ...summary(item), itemsCount: quantity(item.itemsCount, 'item count') }));
  if (new Set(items.map(item => item.id)).size !== items.length) invalidResponse('duplicate orders');
  if (items.length !== Math.min(20, Math.max(0, totalCount - (dto.page - 1) * 20))) invalidResponse('order page completeness');
  return { items, totalCount, page: dto.page, pageSize: dto.pageSize };
}
export function adaptAdminOrderDetails(dto) {
  const order = summary(dto);
  const items = array(dto.items, 'order items').map(item => {
    record(item);
    const discount = item.discount == null ? null : amount(item.discount, 'historical discount');
    if (discount > 100) invalidResponse('historical discount');
    return { productId: numericId(item.productId), name: text(item.productName, 'saved product name'),
      quantity: numericId(item.count, 'item quantity'), unitPrice: amount(item.price, 'saved price'),
      originalPrice: item.originalPrice == null ? null : amount(item.originalPrice, 'original price'),
      discount, lineTotal: amount(item.totalPrice, 'saved line total') };
  });
  const bundleItems = array(dto.bundleItems, 'bundle order lines').map(item => {
    record(item);
    return { bundleId: numericId(item.bundleId), version: numericId(item.version, 'bundle version'),
      name: text(item.name, 'saved bundle name'), description: text(item.description, 'saved description'), image: resolveAssetUrl(item.image),
      quantity: numericId(item.quantity), unitPrice: amount(item.unitPrice, 'bundle unit price'), lineTotal: amount(item.lineTotal, 'bundle total'),
      components: array(item.components, 'bundle components').map(component => ({
        productId: numericId(record(component).productId), name: text(component.productName, 'saved component name'),
        image: resolveAssetUrl(component.image), quantityPerBundle: numericId(component.quantityPerBundle),
      })) };
  });
  return { ...order, customerEmail: optionalText(dto.customerEmail), customerPhoneNumber: optionalText(dto.customerPhoneNumber),
    city: optionalText(dto.city), street: optionalText(dto.street), carrierName: optionalText(dto.carrierName),
    trackingNumber: optionalText(dto.trackingNumber), paymentId: optionalText(dto.paymentId),
    shippedDate: optionalDate(dto.shippedDate), deliveredDate: optionalDate(dto.deliveredDate), items, bundleItems };
}
