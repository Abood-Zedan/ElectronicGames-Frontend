import { apiClient } from '../api/apiClient.js';
import { adaptAdminOrderDetails, adaptAdminOrderPage } from '../adapters/adminOrderAdapter.js';
import { adaptOrderStatistics } from '../adapters/dashboardOverviewAdapter.js';
import { invalidResponse, routeId } from '../adapters/contract.js';
import { orderQuery, orderTransitionBody } from '../utils/orderManagement.js';

export function createAdminOrderService(client = apiClient) {
  const root = 'api/Admin/AdminOrders/';
  return {
    async getOrders(filters = {}, page = 1, { signal } = {}) {
      const result = adaptAdminOrderPage((await client.get(root + 'GetAll', { auth: true, signal, query: orderQuery(filters, page) })).data);
      if (result.page !== page) invalidResponse('requested order page');
      return result;
    },
    async getStatistics({ signal } = {}) {
      return adaptOrderStatistics((await client.get(root + 'Statistics', { auth: true, signal })).data);
    },
    async getOrder(id, { signal } = {}) {
      const expected = routeId(id);
      const result = adaptAdminOrderDetails((await client.get(root + 'GetById/' + expected, { auth: true, signal })).data);
      if (result.id !== expected) invalidResponse('requested order identifier');
      return result;
    },
    async transition(order, action, fields, { signal } = {}) {
      const id = routeId(order.id), body = orderTransitionBody(order, action, fields);
      // No automatic retries or cancellation endpoint: the latter does not enforce Pending-only cancellation.
      const response = await client.patch(root + action + '/' + id, body, { auth: true, signal });
      try {
        const result = adaptAdminOrderDetails(response.data);
        if (result.id !== id) invalidResponse('updated order identifier');
        return { order: result, message: response.message };
      } catch (error) { error.outcomeUnknown = true; throw error; }
    },
  };
}
