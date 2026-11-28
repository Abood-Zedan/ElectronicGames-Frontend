import { ApiError } from '../api/ApiError.js';
import { orderStatuses } from '../adapters/dashboardOverviewAdapter.js';
import { paymentMethods, paymentStatuses } from '../adapters/adminOrderAdapter.js';

export const emptyOrderFilters = { status: '', paymentMethod: '', paymentStatus: '', from: '', to: '' };
export function orderQuery(filters = {}, page = 1) {
  if (!Number.isSafeInteger(page) || page < 1) throw new ApiError('Invalid order page.', { kind: 'configuration' });
  const query = { Page: page };
  for (const [key, values] of [['status', orderStatuses], ['paymentMethod', paymentMethods], ['paymentStatus', paymentStatuses]]) {
    if (!filters[key]) continue;
    if (!values.includes(filters[key])) throw new ApiError('Invalid order filter.', { kind: 'configuration' });
    query[key[0].toUpperCase() + key.slice(1)] = filters[key];
  }
  for (const key of ['from', 'to']) {
    const value = filters[key];
    if (!value) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value || value === '9999-12-31') {
      throw new ApiError('Enter a valid date.', { kind: 'configuration' });
    }
    query[key === 'from' ? 'From' : 'To'] = value;
  }
  if (query.From && query.To && query.From > query.To) throw new ApiError('From must be earlier than or equal to To.', { kind: 'configuration' });
  return query;
}
export function availableOrderActions(order) {
  if (order.status === 'Pending' && (order.paymentMethod !== 'Visa' || order.paymentStatus === 'Paid')) return ['Approve'];
  if (order.status === 'Approved') return ['Ship'];
  if (order.status === 'Shipped' && (order.paymentMethod !== 'Cash' || order.paymentStatus === 'Pending')) return ['Deliver'];
  return [];
}
export function orderTransitionBody(order, action, fields = {}) {
  if (!availableOrderActions(order).includes(action)) throw new ApiError('This transition is unavailable. Reload order details.', { kind: 'configuration' });
  if (action === 'Ship') {
    const carrierName = fields.carrierName?.trim(), trackingNumber = fields.trackingNumber?.trim();
    if (!carrierName || !trackingNumber || carrierName.length > 100 || trackingNumber.length > 100) throw new ApiError('Carrier and tracking number are required (maximum 100 characters each).', { kind: 'configuration' });
    return { carrierName, trackingNumber };
  }
  if (action === 'Deliver') {
    if (order.paymentMethod === 'Cash' && fields.confirmCashCollected !== true) throw new ApiError('Confirm actual cash collection before delivery.', { kind: 'configuration' });
    return { confirmCashCollected: order.paymentMethod === 'Cash' && fields.confirmCashCollected === true };
  }
  return undefined;
}
export function orderErrorMessage(error) {
  if (error.outcomeUnknown) return 'The request outcome is uncertain. Reload order details before making another change. Do not resubmit automatically.';
  if (error.status === 403) return 'You do not have permission to access these orders.';
  return error.message || 'Orders could not load. Please try again.';
}
export const orderDateLabel = value => new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(value));
export const paymentMethodLabel = value => value === 'Cash' ? 'Cash on delivery' : value;
