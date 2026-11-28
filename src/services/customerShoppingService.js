import { apiClient } from '../api/apiClient.js';
import { routeId, numericId } from '../adapters/contract.js';

export function createCustomerShoppingService(client = apiClient) {
  const options = signal => ({ auth: true, signal });
  const data = async promise => (await promise).data;
  return {
    getCart: ({ signal } = {}) => data(client.get('api/customer/Cart/Get', options(signal))),
    getWishlist: ({ signal } = {}) => data(client.get('api/customer/Wishlist/Get', options(signal))),
    mergeCart: (body, { signal } = {}) => data(client.post('api/customer/Cart/Merge', body, options(signal))),
    mergeWishlist: (body, { signal } = {}) => data(client.post('api/customer/Wishlist/Merge', body, options(signal))),
    acknowledgeBundle: (item, { signal } = {}) => data(client.post(`api/customer/Cart/AcknowledgeBundle/${routeId(item.id)}`,
      { version: numericId(item.version, 'bundle version') }, options(signal))),
    async add(item, { signal } = {}) {
      return data(item.type === 'bundle'
        ? client.post(`api/customer/Cart/AddBundle/${routeId(item.id)}`, { count: 1, version: item.version }, options(signal))
        : client.post('api/customer/Cart/AddItem', { productId: routeId(item.id), count: 1 }, options(signal)));
    },
    async quantity(item, count, { signal } = {}) {
      const suffix = item.type === 'bundle' ? 'Bundle' : 'Item';
      const path = `api/customer/Cart/${count === 0 ? 'Remove' : 'Update'}${suffix}/${routeId(item.id)}`;
      return data(count === 0 ? client.delete(path, options(signal))
        : client.put(path, { count, ...(item.type === 'bundle' ? { version: item.version } : {}) }, options(signal)));
    },
    async wish(item, remove, { signal } = {}) {
      const suffix = item.type === 'bundle' ? 'Bundle' : 'Item';
      const path = `api/customer/Wishlist/${remove ? 'Remove' : 'Add'}${suffix}`;
      return data(remove ? client.delete(`${path}/${routeId(item.id)}`, options(signal))
        : item.type === 'bundle' ? client.post(`${path}/${routeId(item.id)}`, undefined, options(signal))
        : client.post(path, { productId: routeId(item.id) }, options(signal)));
    },
  };
}
export const customerShoppingService = createCustomerShoppingService();
