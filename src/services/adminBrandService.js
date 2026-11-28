import { apiClient } from '../api/apiClient.js';
import { ApiError } from '../api/ApiError.js';
import { adaptAdminBrand } from '../adapters/adminBrandAdapter.js';
import { array, invalidResponse, routeId } from '../adapters/contract.js';
import { buildBrandForm } from '../utils/brandManagement.js';

export function createAdminBrandService(client = apiClient, options = {}) {
  return {
    async getBrands({ signal } = {}) {
      const { data } = await client.get('api/Admin/Brands/GetAll',{ auth:true,signal });
      const brands = array(data,'complete brand collection').map(dto => adaptAdminBrand(dto,options));
      if (new Set(brands.map(brand => brand.id)).size !== brands.length) invalidResponse('duplicate brand identifiers');
      return brands;
    },
    async getBrand(id,{ signal } = {}) {
      return adaptAdminBrand((await client.get(`api/Admin/Brands/GetById/${routeId(id)}`,{ auth:true,signal })).data,options,true);
    },
    async createBrand(values,{ logo,signal } = {}) {
      const form = await buildBrandForm(values,{ logo });
      return client.post('api/Admin/Brands/Create',form,{ auth:true,signal });
    },
    async updateBrand(existing,values,{ logo,signal } = {}) {
      const id = routeId(existing.id), form = await buildBrandForm(values,{ logo,existing });
      return client.patch(`api/Admin/Brands/Update/${id}`,form,{ auth:true,signal });
    },
    async setBrandActive(id,active,{ signal } = {}) {
      if (typeof active !== 'boolean') throw new ApiError('A boolean activation status is required.',{ kind:'validation',code:'INVALID_BRAND_STATUS' });
      return client.patch(`api/Admin/Brands/${active ? 'Enable' : 'Disable'}/${routeId(id)}`,undefined,{ auth:true,signal });
    },
    // No logo-removal contract exists. DELETE would clear Product.BrandId and
    // category links, so neither operation is exposed by this frontend service.
  };
}
