import { amount, array, invalidResponse, numericId, quantity, record, text } from './contract.js';

export const orderStatuses = ['Pending', 'Approved', 'Shipped', 'Delivered', 'Canceled'];
const statusFields = ['pendingOrders', 'approvedOrders', 'shippedOrders', 'deliveredOrders', 'canceledOrders'];

export function adaptOrderStatistics(dto) {
  record(dto, 'order statistics');
  const result = { totalOrders: quantity(dto.totalOrders, 'total orders'), totalRevenue: amount(dto.totalRevenue, 'total revenue') };
  for (const field of statusFields) result[field] = quantity(dto[field], field);
  if (statusFields.reduce((sum, field) => sum + result[field], 0) !== result.totalOrders) invalidResponse('order status totals');
  return result;
}

function completeRecords(dto) {
  const entries = array(dto, 'complete catalog collection');
  const ids = entries.map(item => numericId(record(item).id));
  if (new Set(ids).size !== ids.length) invalidResponse('duplicate catalog identifiers');
  return entries;
}

export const adaptCatalogCount = dto => completeRecords(dto).length;
export function adaptInventory(dto) {
  const products = completeRecords(dto);
  const stock = products.map(product => quantity(product.quantity, 'product stock'));
  return { totalProducts: products.length, withStock: stock.filter(value => value > 0).length, zeroStock: stock.filter(value => value === 0).length };
}

export function adaptPageTotal(dto) {
  record(dto, 'page');
  numericId(dto.page, 'page number');
  numericId(dto.pageSize, 'page size');
  const total = quantity(dto.totalCount, 'total count');
  const items = array(dto.items, 'page items');
  if (items.length > dto.pageSize || items.length > total) invalidResponse('page totals');
  return total;
}

export function adaptUserManagementPage(dto) {
  const totalCount = adaptPageTotal(dto);
  const expected = Math.min(dto.pageSize, Math.max(0, totalCount - (dto.page - 1) * dto.pageSize));
  if (dto.items.length !== expected) invalidResponse('user page completeness');
  const items = dto.items.map(item => {
    record(item, 'user account');
    const id = text(item.id, 'user identifier');
    if (!id.trim()) invalidResponse('user identifier');
    const roles = array(item.roles, 'user roles').map(role => {
      const value = text(role, 'user role');
      if (!value.trim()) invalidResponse('user role');
      return value.toUpperCase();
    });
    return { id, isCustomer: roles.includes('CUSTOMER') && !roles.some(role => ['ADMIN', 'SUPERADMIN'].includes(role)) };
  });
  return { page: dto.page, pageSize: dto.pageSize, totalCount, items };
}

export function orderDate(value) {
  text(value, 'order date');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?$/i.test(value)) invalidResponse('order date');
  // Order.OrderDate is written as UTC; SQL DateTime can serialize without an offset.
  const date = new Date(/(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : value + 'Z');
  if (!Number.isFinite(date.getTime())) invalidResponse('order date');
  return date;
}

export function adaptRecentOrders(dto) {
  adaptPageTotal(dto);
  if (dto.page !== 1) invalidResponse('recent orders page');
  const ids = new Set();
  return dto.items.map(item => {
    record(item, 'order');
    const id = numericId(item.id, 'order identifier');
    if (ids.has(id)) invalidResponse('duplicate order identifiers');
    ids.add(id);
    const status = text(item.status, 'order status');
    const paymentMethod = text(item.paymentMethod, 'payment method');
    const paymentStatus = text(item.paymentStatus, 'payment status');
    if (!orderStatuses.includes(status) || !['Cash', 'Visa'].includes(paymentMethod) || !['Pending', 'Paid', 'Failed', 'Refunded'].includes(paymentStatus)) invalidResponse('order status');
    return { id, customerName: item.customerName == null ? null : text(item.customerName, 'customer name'),
      date: orderDate(item.orderDate).toISOString(), total: amount(item.totalAmount, 'order total'), status, paymentMethod, paymentStatus };
  }).slice(0, 5);
}
