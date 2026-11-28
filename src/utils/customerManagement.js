import { ApiError } from '../api/ApiError.js';

export const emptyCustomerFilters = { search: '', active: '', city: '' };
export function customerId(value) {
  if (typeof value !== 'string' || !value.trim() || value === '.' || value === '..' || /[\s/\\?#%]/.test(value)) {
    throw new ApiError('A valid account identifier is required.', { kind: 'configuration', code: 'INVALID_CUSTOMER_ID' });
  }
  return value;
}
export function customerQuery(page = 1, search = '') {
  if (!Number.isSafeInteger(page) || page < 1 || page > Math.floor(2147483647 / 20)) throw new ApiError('Invalid customer page.', { kind: 'validation' });
  if (typeof search !== 'string' || search.length > 100) throw new ApiError('Search must contain at most 100 characters.', { kind: 'validation' });
  return { Page: page, ...(search.trim() ? { Search: search.trim() } : {}) };
}
export function filterCustomers(customers, filters) {
  const search = filters.search.trim().toLocaleLowerCase(), city = filters.city.trim().toLocaleLowerCase();
  return customers.filter(customer => (!search || [customer.fullName, customer.phoneNumber, customer.email].some(value => value?.toLocaleLowerCase().includes(search))) &&
    (!filters.active || customer.isActive === (filters.active === 'active')) && (!city || customer.city?.toLocaleLowerCase().includes(city)));
}
export function customerErrorMessage(error) {
  if (error.outcomeUnknown) return 'The account update outcome is uncertain. Reload customer details before making another change. Do not resubmit automatically.';
  if (error.status === 403) return error.code === 'NOT_CUSTOMER' ? 'This account is not eligible for Customers Management.' : 'You do not have permission to perform this customer operation.';
  return error.message || 'Customer information could not load. Please try again.';
}
