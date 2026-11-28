import { apiClient } from '../api/apiClient.js';
import { adaptBundle } from '../adapters/bundleAdapter.js';
import { list, page, routeId } from '../adapters/contract.js';
export function createBundleService(client = apiClient, options = {}) {
  const adapt = dto => adaptBundle(dto, options);
  return {
    async getHomeBundles({ signal } = {}) {
      return list((await client.get('api/customer/Bundles/Home', { signal })).data, adapt);
    },
    async getBundles({ signal, page: number = 1, pageSize = 12, search, categoryId, availability } = {}) {
      return page((await client.get('api/customer/Bundles/GetAll', { signal, query: { PageNumber: routeId(number), PageSize: routeId(pageSize), Search: search, CategoryId: categoryId == null ? undefined : routeId(categoryId), Availability: availability } })).data, adapt);
    },
    async getBundle(id, { signal } = {}) {
      return adapt((await client.get(`api/customer/Bundles/GetById/${routeId(id)}`, { signal })).data);
    },
  };
}
export const bundleService = createBundleService();
