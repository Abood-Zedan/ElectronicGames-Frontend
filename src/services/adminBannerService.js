import { apiClient } from '../api/apiClient.js';
import { ApiError } from '../api/ApiError.js';
import { adaptBanner } from '../adapters/bannerAdapter.js';
import { array, invalidResponse, routeId } from '../adapters/contract.js';
import { buildBannerForm } from '../utils/bannerManagement.js';

export function createAdminBannerService(client = apiClient, options = {}) {
  const root = 'api/Admin/Banners', adapt = dto => {
    const banner = adaptBanner(dto, options);
    if (banner.displayOrder > 1000000) invalidResponse('banner display order');
    return banner;
  };
  async function mutation(method, path, body, signal, id) {
    const result = await client[method](path, body, { auth: true, signal });
    try { const banner = adapt(result.data); if (id && banner.id !== id) invalidResponse('updated banner identifier'); return banner; }
    catch (error) { error.outcomeUnknown = true; throw error; }
  }
  return {
    async getBanners({ signal } = {}) {
      const banners = array((await client.get(root, { auth: true, signal })).data, 'complete banner collection').map(adapt);
      if (new Set(banners.map(banner => banner.id)).size !== banners.length) invalidResponse('duplicate banner identifiers');
      return banners.sort((a, b) => a.displayOrder - b.displayOrder || a.id - b.id);
    },
    async getBanner(id, { signal } = {}) { const expected = routeId(id), banner = adapt((await client.get(`${root}/${expected}`, { auth: true, signal })).data); if (banner.id !== expected) invalidResponse('requested banner identifier'); return banner; },
    async createBanner(values, options = {}, { signal } = {}) { return mutation('post', root, await buildBannerForm(values, options), signal); },
    async updateBanner(existing, values, options = {}, { signal } = {}) { const id = routeId(existing.id); return mutation('patch', `${root}/${id}`, await buildBannerForm(values, { ...options, existing }), signal, id); },
    async setBannerActive(id, active, { signal } = {}) { if (typeof active !== 'boolean') throw new ApiError('Invalid banner status.', { kind: 'validation' }); const expected = routeId(id); return mutation('patch', `${root}/${expected}/${active ? 'Enable' : 'Disable'}`, undefined, signal, expected); },
    removeBanner: (id, { signal } = {}) => client.delete(`${root}/${routeId(id)}`, { auth: true, signal }),
  };
}
