import { apiClient } from '../api/apiClient.js';
import { ApiError } from '../api/ApiError.js';
import { adaptAdminBundle, adaptAdminBundlePage } from '../adapters/adminBundleAdapter.js';
import { invalidResponse, routeId } from '../adapters/contract.js';
import { buildBundleForm } from '../utils/bundleManagement.js';

export function createAdminBundleService(client = apiClient) {
  const root = 'api/Admin/Bundles/';
  async function mutation(path, form, signal, id) {
    const response = await client[path === 'Create' ? 'post' : 'patch'](root + path, form, { auth: true, signal });
    try { const bundle = adaptAdminBundle(response.data); if (id && bundle.id !== id) invalidResponse('updated bundle identifier'); return { bundle, message: response.message }; }
    catch (error) { error.outcomeUnknown = true; throw error; }
  }
  return {
    async getBundles({ signal } = {}) {
      const items = [], seen = new Set(); let first, page = 1;
      do {
        signal?.throwIfAborted();
        const result = adaptAdminBundlePage((await client.get(root + 'GetAll', { auth: true, signal, query: { PageNumber: page, PageSize: 20 } })).data);
        first ??= result;
        if (result.page !== page || result.totalCount !== first.totalCount) invalidResponse('bundle pagination consistency');
        for (const bundle of result.items) { if (seen.has(bundle.id)) invalidResponse('duplicate bundle identifiers'); seen.add(bundle.id); items.push(bundle); }
        page++;
      } while (items.length < first.totalCount);
      return items;
    },
    async getBundle(id, { signal } = {}) {
      const expected = routeId(id), bundle = adaptAdminBundle((await client.get(root + 'GetById/' + expected, { auth: true, signal })).data);
      if (bundle.id !== expected) invalidResponse('requested bundle identifier'); return bundle;
    },
    async createBundle(values, options = {}, { signal } = {}) { return mutation('Create', await buildBundleForm(values, options), signal); },
    async updateBundle(existing, values, options = {}, { signal } = {}) { const id = routeId(existing.id); return mutation('Update/' + id, await buildBundleForm(values, { ...options, existing }), signal, id); },
    async setBundleActive(id, active, { signal } = {}) {
      if (typeof active !== 'boolean') throw new ApiError('Choose a valid activation status.', { kind: 'validation' });
      const expected = routeId(id); return mutation((active ? 'Enable/' : 'Disable/') + expected, undefined, signal, expected);
    },
    removeBundle: (id, { signal } = {}) => client.delete(root + 'Remove/' + routeId(id), { auth: true, signal }),
    removeImage: (id, imageId, { signal } = {}) => client.delete(root + routeId(id) + '/images/' + routeId(imageId), { auth: true, signal }),
    // Gallery append uses the verified Create/Update SubImages contract.
  };
}
