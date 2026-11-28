import { apiClient } from '../api/apiClient.js';
import { adaptCustomerOrders, adaptCustomerOrderDetails } from '../adapters/customerOrderAdapter.js';
import { routeId, invalidResponse } from '../adapters/contract.js';

export function createCustomerOrderService(client = apiClient) {
  return {
    async getOrders({ signal } = {}) {
      return adaptCustomerOrders((await client.get('api/Customer/Orders', { auth: true, signal })).data);
    },
    async getOrder(id, { signal } = {}) {
      const orderId = routeId(id);
      const order = adaptCustomerOrderDetails((await client.get(`api/Customer/Orders/${orderId}`, { auth: true, signal })).data);
      if (order.id !== orderId) invalidResponse('requested order identifier');
      return order;
    },
  };
}
