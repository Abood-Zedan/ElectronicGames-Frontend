// DTO fixtures for local tests only. No dashboard runtime data is supplied here.
export const emptyOrderStatistics = { totalOrders: 0, pendingOrders: 0, approvedOrders: 0, shippedOrders: 0, deliveredOrders: 0, canceledOrders: 0, paidOrders: 0, unpaidOrders: 0, totalRevenue: 0, totalPendingAmount: 0 };
export const emptyOverviewResponses = {
  '/api/Admin/AdminOrders/Statistics': emptyOrderStatistics,
  '/api/Admin/AdminOrders/GetAll': { page: 1, pageSize: 20, totalCount: 0, items: [] },
  '/api/Admin/Products/GetAll': [],
  '/api/Admin/Categories/GetAll': [],
  '/api/Admin/Brands/GetAll': [],
  '/api/Admin/Bundles/GetAll': { page: 1, pageSize: 1, totalCount: 0, items: [] },
  '/api/Admin/Users/GetAll': { page: 1, pageSize: 20, totalCount: 0, items: [] },
  '/api/Admin/Users/Customers': { page: 1, pageSize: 20, totalCount: 0, items: [] },
};
