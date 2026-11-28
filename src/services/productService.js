import { apiClient } from "../api/apiClient.js";
import { adaptProduct } from "../adapters/productAdapter.js";
import { list, routeId } from "../adapters/contract.js";

export function createProductService(client = apiClient, options = {}) {
  const adapt = (dto) => adaptProduct(dto, options);
  return {
    async getProducts({ signal } = {}) {
      try {
        const { data } = await client.get("api/customer/Products/GetAll", { signal });
        return list(data, adapt);
      } catch (error) {
        if (error.status === 404 && error.code === "Products is empty") return [];
        throw error;
      }
    },
    async getProduct(id, { signal } = {}) {
      const { data } = await client.get(`api/customer/Products/GetById/${routeId(id)}`, { signal });
      return adapt(data);
    },
  };
}
export const productService = createProductService();
