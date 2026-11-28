import { apiClient } from '../api/apiClient.js';
import { adaptCatalogCount, adaptInventory, adaptOrderStatistics, adaptPageTotal, adaptRecentOrders, adaptUserManagementPage } from '../adapters/dashboardOverviewAdapter.js';
import { invalidResponse } from '../adapters/contract.js';

export function createDashboardOverviewService(client = apiClient) {
  async function get(path, signal, query) {
    return (await client.get(path, { auth: true, signal, query })).data;
  }
  async function completeCatalog(path, signal, emptyCode) {
    try { return await get(path, signal); }
    catch (error) {
      if (error.status === 404 && error.code === emptyCode) return [];
      throw error;
    }
  }
  return {
    async getCustomerCount(role, { signal } = {}) {
      if (role === 'Admin') {
        const dto = await get('api/Admin/Users/Customers', signal, { Page: 1 });
        const total = adaptPageTotal(dto);
        if (dto.page !== 1) invalidResponse('customer page number');
        return total;
      }
      if (role !== 'SuperAdmin') invalidResponse('dashboard role');
      let page = 1, firstPage, count = 0;
      const seen = new Set();
      do {
        signal?.throwIfAborted();
        const result = adaptUserManagementPage(await get('api/Admin/Users/GetAll', signal, { Page: page }));
        firstPage ??= result;
        if (result.page !== page || result.pageSize !== firstPage.pageSize || result.totalCount !== firstPage.totalCount) invalidResponse('user pagination consistency');
        for (const user of result.items) {
          if (seen.has(user.id)) invalidResponse('duplicate user identifiers');
          seen.add(user.id);
          if (user.isCustomer) count++;
        }
        page++;
      } while (seen.size < firstPage.totalCount);
      return count;
    },
    async getStatistics({ signal } = {}) { return adaptOrderStatistics(await get('api/Admin/AdminOrders/Statistics', signal)); },
    async getRecentOrders({ signal } = {}) { return adaptRecentOrders(await get('api/Admin/AdminOrders/GetAll', signal, { Page: 1 })); },
    async getInventory({ signal } = {}) { return adaptInventory(await completeCatalog('api/Admin/Products/GetAll', signal, 'Products is empty')); },
    async getCategoryCount({ signal } = {}) { return adaptCatalogCount(await completeCatalog('api/Admin/Categories/GetAll', signal, 'Category is empty')); },
    async getBrandCount({ signal } = {}) { return adaptCatalogCount(await get('api/Admin/Brands/GetAll', signal)); },
    async getBundleCount({ signal } = {}) { return adaptPageTotal(await get('api/Admin/Bundles/GetAll', signal, { PageNumber: 1, PageSize: 1 })); },
  };
}
