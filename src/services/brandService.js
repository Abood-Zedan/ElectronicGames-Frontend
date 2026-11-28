import { apiClient } from '../api/apiClient.js';
import { adaptBrand } from '../adapters/brandAdapter.js';
import { adaptProduct } from '../adapters/productAdapter.js';
import { list, page, routeId } from '../adapters/contract.js';
export function createBrandService(client = apiClient, options = {}) {
  return {
    async getBrands({ signal } = {}) {
      return list((await client.get('api/customer/Brands/GetAll', { signal })).data, dto => adaptBrand(dto, options));
    },
    async getBrand(id, { signal } = {}) {
      return adaptBrand((await client.get(`api/customer/Brands/GetById/${routeId(id)}`, { signal })).data, options);
    },
    async getBrandProducts(id, { signal, page: number = 1 } = {}) {
      return page((await client.get(`api/customer/Brands/GetProducts/${routeId(id)}`, { signal, query: { page: routeId(number) } })).data, dto => adaptProduct(dto, options));
    },
  };
}
export const brandService = createBrandService();
