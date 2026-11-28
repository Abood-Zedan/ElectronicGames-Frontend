export const managedCustomer = { id: 'customer-1', fullName: 'Alice Customer', email: 'alice@example.test', phoneNumber: '+970599123456', city: 'Nablus', street: 'Customer street', createdAt: '2026-10-01T09:15:00', isActive: true, roles: ['Customer'] };
export const secondCustomer = { ...managedCustomer, id: 'customer-2', fullName: 'Bob Without Orders', email: null, phoneNumber: '+972599987654', city: 'Ramallah', street: null, isActive: false };
export const contact = user => ({ id: user.id, fullName: user.fullName, email: user.email, phoneNumber: user.phoneNumber });
export const accountRecords = [managedCustomer, secondCustomer,
  { ...managedCustomer, id: 'admin-account', fullName: 'Admin Account', roles: ['Admin'] },
  { ...managedCustomer, id: 'manager-account', fullName: 'SuperAdmin Account', roles: ['SuperAdmin'] },
  { ...managedCustomer, id: 'mixed-admin', fullName: 'Mixed Admin', roles: ['Customer','Admin'] },
  { ...managedCustomer, id: 'mixed-superadmin', fullName: 'Mixed SuperAdmin', roles: ['Customer','SuperAdmin'] },
  { ...managedCustomer, id: 'unassigned', fullName: 'No Role', roles: [] },
];
export const customerPage = (items, totalCount = items.length, page = 1) => ({ page, pageSize: 20, totalCount, items });
