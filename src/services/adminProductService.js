import { apiClient } from '../api/apiClient.js';
import { ApiError } from '../api/ApiError.js';
import { adaptProduct } from '../adapters/productAdapter.js';
import { adaptCategory } from '../adapters/categoryAdapter.js';
import { adaptBrand } from '../adapters/brandAdapter.js';
import { array, invalidResponse, routeId } from '../adapters/contract.js';
import { buildProductForm, buildProductSubImagesForm } from '../utils/productManagement.js';

export function createAdminProductService(client = apiClient, options = {}) {
  const adapt = dto => adaptProduct(dto, options);
  async function collection(path, mapper, signal, emptyCode) {
    let data;
    try { data = (await client.get(path, { auth: true, signal })).data; }
    catch (error) { if (emptyCode && error.status === 404 && error.code === emptyCode) return []; throw error; }
    const items = array(data).map(mapper);
    if (new Set(items.map(item => item.id)).size !== items.length) invalidResponse('duplicate catalog identifiers');
    return items;
  }
  return {
    getProducts: ({ signal } = {}) => collection('api/Admin/Products/GetAll', adapt, signal, 'Products is empty'),
    async getProduct(id, { signal } = {}) { return adapt((await client.get(`api/Admin/Products/GetById/${routeId(id)}`, { auth: true, signal })).data); },
    getCategories: ({ signal } = {}) => collection('api/Admin/Categories/GetAll', dto => adaptCategory(dto, options), signal, 'Category is empty'),
    getBrands: ({ signal } = {}) => collection('api/Admin/Brands/GetAll', dto => adaptBrand(dto, options), signal),
    async createProduct(values, files = {}, { signal } = {}) {
      const form = await buildProductForm(values, files);
      return client.post('api/Admin/Products/Create', form, { auth: true, signal });
    },
    async updateProduct(existing, values, files = {}, { signal } = {}) {
      const id = routeId(existing.id);
      const form = await buildProductForm(values, { ...files, existing });
      if (![...form.keys()].length) throw new ApiError('No changes to save.', { kind: 'validation', code: 'NO_PRODUCT_CHANGES' });
      return client.patch(`api/Admin/Products/Update/${id}`, form, { auth: true, signal });
    },
    removeProduct: (id, { signal } = {}) => client.delete(`api/Admin/Products/Remove/${routeId(id)}`, { auth: true, signal }),
    async addSubImages(productId, images, { signal } = {}) {
      const id = routeId(productId), form = await buildProductSubImagesForm(images);
      return client.post(`api/Admin/Products/${id}/images`, form, { auth: true, signal });
    },
    // DELETE images/{imageId} exists, but no product read exposes image IDs.
    // Do not infer IDs from URLs or array positions, or offer unsafe deletion.
  };
}
