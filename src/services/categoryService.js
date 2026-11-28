import { apiClient } from "../api/apiClient.js";
import { adaptCategory } from "../adapters/categoryAdapter.js";
import { list, routeId } from "../adapters/contract.js";

export function createCategoryService(client = apiClient, options = {}) {
  const adapt = (dto) => adaptCategory(dto, options);
  return {
    async getCategories({ signal } = {}) {
      try {
        const { data } = await client.get("api/customer/Categories/GetAll", { signal });
        return list(data, adapt);
      } catch (error) {
        if (error.status === 404 && error.code === "Category is empty") return [];
        throw error;
      }
    },
    async getCategory(id, { signal } = {}) {
      const { data } = await client.get(`api/customer/Categories/GetById/${routeId(id)}`, { signal });
      return adapt(data);
    },
  };
}
export const categoryService = createCategoryService();
