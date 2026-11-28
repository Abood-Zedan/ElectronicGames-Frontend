import { apiClient } from '../api/apiClient.js';
import { adaptBanner } from '../adapters/bannerAdapter.js';
import { list } from '../adapters/contract.js';
export function createBannerService(client = apiClient, options = {}) {
  return { async getBanners({ signal } = {}) {
    const { data } = await client.get('api/customer/Banners/Active', { signal });
    return list(data, dto => adaptBanner(dto, options)).sort((a,b) => a.displayOrder - b.displayOrder);
  } };
}
export const bannerService = createBannerService();
