import { apiClient } from '../api/apiClient.js';
import { ApiError } from '../api/ApiError.js';
import { invalidResponse } from '../adapters/contract.js';
import { adaptCustomerContact, adaptCustomerPage, adaptCustomerStatus, adaptManagedUser, isCustomerAccount } from '../adapters/customerManagementAdapter.js';
import { createAdminOrderService } from './adminOrderService.js';
import { customerId, customerQuery } from '../utils/customerManagement.js';

function checkRole(role, manage = false) {
  if (manage ? role !== 'SuperAdmin' : !['Admin', 'SuperAdmin'].includes(role)) throw new ApiError('Customer access is unavailable for this role.', { kind: 'auth', status: 403, code: 'FORBIDDEN' });
}
function requireCustomer(user) {
  if (!isCustomerAccount(user)) throw new ApiError('The account is no longer a customer account.', { status: 403, code: 'NOT_CUSTOMER' });
  return user;
}
export function createCustomerManagementService(client = apiClient) {
  const root = 'api/Admin/Users/', orders = createAdminOrderService(client);
  async function read(path, signal, query) { return (await client.get(root + path, { auth: true, signal, query })).data; }
  async function getCustomer(role, id, { signal } = {}) {
    checkRole(role); customerId(id);
    const dto = await read((role === 'SuperAdmin' ? 'GetById/' : 'Customers/') + encodeURIComponent(id), signal);
    const user = role === 'SuperAdmin' ? requireCustomer(adaptManagedUser(dto)) : adaptCustomerContact(dto);
    if (user.id !== id) invalidResponse('requested customer identifier');
    return user;
  }
  return {
    async getCustomers(role, { page = 1, search = '', signal } = {}) {
      checkRole(role);
      if (role === 'Admin') {
        const result = adaptCustomerPage(await read('Customers', signal, customerQuery(page, search)));
        if (result.page !== page) invalidResponse('requested customer page');
        return { ...result, complete: false };
      }
      // Only a complete, consistent user collection can yield an accurate customer count.
      const users = [], seen = new Set(); let first, current = 1;
      do {
        signal?.throwIfAborted();
        const result = adaptCustomerPage(await read('GetAll', signal, customerQuery(current)), true);
        first ??= result;
        if (result.page !== current || result.totalCount !== first.totalCount) invalidResponse('user pagination consistency');
        for (const user of result.items) {
          if (seen.has(user.id)) invalidResponse('duplicate user identifiers across pages');
          seen.add(user.id); users.push(user);
        }
        current++;
      } while (seen.size < first.totalCount);
      const items = users.filter(isCustomerAccount);
      return { items, totalCount: items.length, complete: true };
    },
    getCustomer,
    async setCustomerActive(role, customer, active, { callerId, signal } = {}) {
      checkRole(role, true); customerId(customer.id);
      if (typeof active !== 'boolean' || !callerId || customer.id === callerId) throw new ApiError('This account cannot be changed here.', { status: 403, code: 'PROTECTED_ACCOUNT' });
      // Fresh roles and status are checked before using the broad SuperAdmin account endpoint.
      const current = await getCustomer(role, customer.id, { signal });
      if (current.isActive !== customer.isActive) throw new ApiError('The account changed. Reload customer details.', { status: 409, code: 'USER_CONFLICT' });
      if (current.isActive === active) throw new ApiError('The account already has this status. Reload customer details.', { kind: 'validation', code: 'USER_CONFLICT' });
      const response = await client.patch(root + (active ? 'Enable/' : 'Disable/') + encodeURIComponent(customer.id), undefined, { auth: true, signal });
      try {
        const result = adaptCustomerStatus(response.data);
        if (result.id !== customer.id || result.isActive !== active) invalidResponse('updated customer status');
        return { ...result, message: response.message };
      } catch (error) { error.outcomeUnknown = true; throw error; }
    },
    async getCustomerOrders(role, id, { signal } = {}) {
      checkRole(role); customerId(id);
      const matching = [], seen = new Set(); let first, page = 1;
      do {
        signal?.throwIfAborted();
        const result = await orders.getOrders({}, page, { signal });
        first ??= result;
        if (result.totalCount !== first.totalCount || result.pageSize !== first.pageSize) invalidResponse('order history pagination consistency');
        for (const order of result.items) {
          if (seen.has(order.id)) invalidResponse('duplicate order identifiers across pages');
          seen.add(order.id);
          if (order.userId === id) matching.push(order);
        }
        page++;
      } while (seen.size < first.totalCount);
      return matching;
    },
    async getCustomerOrder(role, id, orderId, { signal } = {}) {
      checkRole(role); customerId(id);
      const order = await orders.getOrder(orderId, { signal });
      if (order.userId !== id) invalidResponse('customer order ownership');
      return order;
    },
  };
}
