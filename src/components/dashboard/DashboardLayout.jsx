import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { Route, Routes, useLocation } from 'react-router';
import { useAuth } from '../../context/AuthContext.js';
import { dashboardNavigation } from '../../config/dashboardNavigation.js';
import DashboardHeader from './DashboardHeader.jsx';
import DashboardSidebar from './DashboardSidebar.jsx';
import DashboardOverview from '../../pages/dashboard/DashboardOverview.jsx';
import ProductsManagementPage from '../../pages/dashboard/ProductsManagementPage.jsx';
import CategoriesManagementPage from '../../pages/dashboard/CategoriesManagementPage.jsx';
import BrandsManagementPage from '../../pages/dashboard/BrandsManagementPage.jsx';
import OrdersManagementPage from '../../pages/dashboard/OrdersManagementPage.jsx';
import CustomersManagementPage from '../../pages/dashboard/CustomersManagementPage.jsx';
import BundlesManagementPage from '../../pages/dashboard/BundlesManagementPage.jsx';
import BannersManagementPage from '../../pages/dashboard/BannersManagementPage.jsx';
import TrendingOffersManagementPage from '../../pages/dashboard/TrendingOffersManagementPage.jsx';
import DashboardSectionState from '../../pages/dashboard/DashboardSectionState.jsx';
import '../../styles/dashboard/dashboard.css';

export default function DashboardLayout({ role, overviewService, productService, categoryService, brandService, orderService, customerService, bundleService, bannerService, trendingOfferService }) {
  const { user } = useAuth();
  const location = useLocation();
  const currentRole = user.roles.find(value => value === role);
  const navigation = dashboardNavigation[currentRole];
  const [openRoute, setOpenRoute] = useState(null);
  const sidebarOpen = openRoute === location.key;
  const main = useRef(null);
  const previousPath = useRef(location.pathname);
  const page = navigation.sections.find(section => location.pathname.replace(/\/$/, '') === navigation.base + (section.path ? '/' + section.path : ''));
  const title = page?.label || 'Page not found';
  useEffect(() => {
    document.title = `${title} | ${currentRole} | ElectronicGames`;
    if (previousPath.current !== location.pathname) {
      previousPath.current = location.pathname;
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      main.current?.focus({ preventScroll: true });
    }
  }, [title, currentRole, location.pathname]);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 900px)');
    const resize = event => { if (!event.matches) setOpenRoute(null); };
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, []);
  return <Dialog.Root open={sidebarOpen} onOpenChange={open => setOpenRoute(open ? location.key : null)}>
    <div className="dashboard-shell" data-dashboard-role={currentRole}>
      <a className="dashboard-skip" href="#dashboard-main">Skip to dashboard content</a>
      <aside className="dashboard-sidebar"><DashboardSidebar navigation={navigation} role={currentRole} /></aside>
      <div className="dashboard-workspace">
        <DashboardHeader title={title} role={currentRole} sidebarOpen={sidebarOpen} />
        <main id="dashboard-main" ref={main} className="dashboard-main" tabIndex={-1}>
          <Routes>
            <Route index element={<DashboardOverview role={currentRole} service={overviewService} />} />
            <Route path="products" element={<ProductsManagementPage service={productService} />} />
            <Route path="categories" element={<CategoriesManagementPage service={categoryService} />} />
            <Route path="brands" element={<BrandsManagementPage service={brandService} categoryService={categoryService} />} />
            <Route path="orders" element={<OrdersManagementPage service={orderService} />} />
            <Route path="customers" element={<CustomersManagementPage role={currentRole} service={customerService} />} />
            <Route path="bundles" element={<BundlesManagementPage service={bundleService} productService={productService} />} />
            <Route path="banners" element={<BannersManagementPage service={bannerService} />} />
            <Route path="trending-offers" element={<TrendingOffersManagementPage service={trendingOfferService} productService={productService} />} />
            {navigation.sections.filter(section => section.path && !['products','categories','brands','orders','customers','bundles','banners','trending-offers'].includes(section.path)).map(section => <Route key={section.path} path={section.path}
              element={<DashboardSectionState title={section.label} base={navigation.base} />} />)}
            <Route path="*" element={<DashboardSectionState base={navigation.base} missing />} />
          </Routes>
        </main>
      </div>
      <Dialog.Portal>
        <Dialog.Overlay className="dashboard-sidebar-overlay" />
        <Dialog.Content className="dashboard-mobile-sidebar">
          <Dialog.Title className="sr-only">Dashboard navigation</Dialog.Title>
          <Dialog.Description className="sr-only">Navigate your {currentRole} workspace.</Dialog.Description>
          <Dialog.Close className="dashboard-sidebar-close" aria-label="Close dashboard navigation"><X size={21} aria-hidden="true" /></Dialog.Close>
          <DashboardSidebar navigation={navigation} role={currentRole} onNavigate={() => setOpenRoute(null)} />
        </Dialog.Content>
      </Dialog.Portal>
    </div>
  </Dialog.Root>;
}
