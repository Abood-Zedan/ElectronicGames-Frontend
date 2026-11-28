import { array, boolean, invalidResponse, record, text } from './contract.js';
import { adaptPageTotal, orderDate } from './dashboardOverviewAdapter.js';

const optionalText = value => value == null ? null : text(value, 'customer field');
export function isCustomerAccount(user) {
  const roles = user.roles.map(role => role.toUpperCase());
  return roles.includes('CUSTOMER') && !roles.some(role => ['ADMIN', 'SUPERADMIN'].includes(role));
}
export function adaptCustomerContact(dto) {
  record(dto, 'customer contact');
  const id = text(dto.id, 'customer identifier');
  if (!id.trim()) invalidResponse('customer identifier');
  return { id, fullName: text(dto.fullName, 'customer name'), email: optionalText(dto.email), phoneNumber: optionalText(dto.phoneNumber) };
}
export function adaptManagedUser(dto) {
  const contact = adaptCustomerContact(dto);
  const roles = array(dto.roles, 'account roles').map(role => {
    const value = text(role, 'account role');
    if (!value.trim()) invalidResponse('account role');
    return value;
  });
  return { ...contact, city: optionalText(dto.city), street: optionalText(dto.street),
    createdAt: orderDate(dto.createdAt).toISOString(), isActive: boolean(dto.isActive, 'account status'), roles };
}
export function adaptCustomerPage(dto, managed = false) {
  const totalCount = adaptPageTotal(dto);
  if (dto.pageSize !== 20) invalidResponse('customer page size');
  const items = dto.items.map(managed ? adaptManagedUser : adaptCustomerContact);
  if (items.length !== Math.min(20, Math.max(0, totalCount - (dto.page - 1) * 20))) invalidResponse('customer page completeness');
  if (new Set(items.map(user => user.id)).size !== items.length) invalidResponse('duplicate customer identifiers');
  return { items, page: dto.page, pageSize: dto.pageSize, totalCount };
}
export function adaptCustomerStatus(dto) {
  record(dto, 'account status');
  return { id: text(dto.id, 'customer identifier'), isActive: boolean(dto.isActive, 'account status') };
}
