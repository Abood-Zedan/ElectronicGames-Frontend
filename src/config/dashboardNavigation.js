import { Boxes, Flame, FolderTree, Image, LayoutDashboard, Package, ShieldCheck, ShoppingBag, Tags, Users } from 'lucide-react';

const sharedSections = [
  { path: '', label: 'Overview', icon: LayoutDashboard },
  { path: 'products', label: 'Products', icon: Package },
  { path: 'categories', label: 'Categories', icon: FolderTree },
  { path: 'brands', label: 'Brands', icon: Tags },
  { path: 'orders', label: 'Orders', icon: ShoppingBag },
  { path: 'customers', label: 'Customers', icon: Users },
  { path: 'banners', label: 'Hero Banners', icon: Image },
  { path: 'trending-offers', label: 'Trending Offers', icon: Flame },
  { path: 'bundles', label: 'Bundles', icon: Boxes },
];

// These are route permissions and future section names, never a stored user role.
export const dashboardNavigation = {
  Admin: { base: '/admin', sections: sharedSections },
  SuperAdmin: { base: '/superadmin', sections: [...sharedSections, { path: 'admin-management', label: 'Admin Management', icon: ShieldCheck }] },
};

export function getDashboardPath(user) {
  if (!Array.isArray(user?.roles)) return null;
  const role = ['SuperAdmin', 'Admin'].find(value => user.roles.includes(value));
  return role ? dashboardNavigation[role].base : null;
}
