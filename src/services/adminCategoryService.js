import { apiClient } from '../api/apiClient.js';
import { ApiError } from '../api/ApiError.js';
import { adaptCategory } from '../adapters/categoryAdapter.js';
import { array, invalidResponse, routeId } from '../adapters/contract.js';
import { validateCategoryDraft } from '../utils/categoryManagement.js';

export function createAdminCategoryService(client = apiClient, options = {}) {
  const adapt = dto => adaptCategory(dto, options);
  async function validate(name, fields) {
    const details = await validateCategoryDraft(name, fields);
    if (Object.keys(details).length) throw new ApiError('Please correct the highlighted fields.', { kind:'validation',code:'INVALID_CATEGORY_FORM',details });
  }
  return {
    async getCategories({ signal } = {}) {
      let data;
      try { data = (await client.get('api/Admin/Categories/GetAll', { auth:true,signal })).data; }
      catch (error) { if (error.status === 404 && error.code === 'Category is empty') return []; throw error; }
      const categories = array(data,'complete category collection').map(adapt);
      if (new Set(categories.map(category => category.id)).size !== categories.length) invalidResponse('duplicate category identifiers');
      return categories;
    },
    async getCategory(id, { signal } = {}) {
      return adapt((await client.get(`api/Admin/Categories/GetById/${routeId(id)}`, { auth:true,signal })).data);
    },
    async createCategory(name, { icon, signal } = {}) {
      await validate(name,{ icon });
      if (!icon) return client.post('api/Admin/Categories/Create', { Name:name }, { auth:true,signal });
      const form = new FormData(); form.append('Name',name); form.append('Icon',icon);
      return client.post('api/Admin/Categories/CreateWithIcon',form,{ auth:true,signal });
    },
    async updateCategory(existing, name, { icon, removeIcon = false, signal } = {}) {
      const id = routeId(existing.id);
      await validate(name,{ icon,removeIcon });
      if (!icon && !removeIcon) {
        if (name === existing.name) throw new ApiError('No changes to save.',{ kind:'validation',code:'NO_CATEGORY_CHANGES' });
        return client.put(`api/Admin/Categories/Update/${id}`,{ Name:name },{ auth:true,signal });
      }
      const form = new FormData();
      if (name !== existing.name) form.append('Name',name);
      if (icon) form.append('Icon',icon);
      if (removeIcon) form.append('RemoveIcon','true');
      return client.patch(`api/Admin/Categories/Update/${id}`,form,{ auth:true,signal });
    },
    // DELETE is intentionally not exposed: its cascade can remove products.
    // The user approved disabling deletion until a safe backend contract exists.
  };
}
