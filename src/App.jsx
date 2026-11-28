import { useEffect, useMemo, useState } from "react";
import { BrowserRouter, Link, Route, Routes, useLocation } from "react-router";
import StoreProvider from "./context/StoreProvider";
import Header from "./components/layout/Header";
import Footer from "./components/layout/Footer";
import ContactInformation from "./components/layout/ContactInformation";
import ShoppingPanel from "./components/layout/ShoppingPanel";
import Modal from "./components/ui/Modal";
import ProductDetails from "./components/product/ProductDetails";
import HomePage from "./pages/HomePage";
import CatalogPage from "./pages/CatalogPage";
import ProductPage from "./pages/ProductPage";
import BrandsPage from "./pages/BrandsPage";
import BundlesPage from "./pages/BundlesPage";
import AboutUsPage from "./pages/AboutUsPage";
import WarrantyMaintenancePage from "./pages/WarrantyMaintenancePage";
import CancellationPolicyPage from "./pages/CancellationPolicyPage";
import PublicCatalogProvider from "./context/PublicCatalogProvider";
import { usePublicCatalog } from "./context/PublicCatalogContext";
import AuthProvider from "./context/AuthProvider";
import AuthPage from "./pages/AuthPage";
import AccountPage from "./pages/AccountPage";
import CheckoutPage from './pages/CheckoutPage';
import MyOrdersPage from './pages/MyOrdersPage';
import CustomerOrderDetailsPage from './pages/CustomerOrderDetailsPage';
import { createCustomerOrderService } from './services/customerOrderService.js';
import { createCheckoutService } from './services/checkoutService.js';
import PasswordRecoveryPage from "./pages/PasswordRecoveryPage";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import DashboardLayout from "./components/dashboard/DashboardLayout";
import { createDashboardOverviewService } from "./services/dashboardOverviewService";
import { createAdminProductService } from "./services/adminProductService";
import { createAdminCategoryService } from "./services/adminCategoryService";
import { createAdminBrandService } from "./services/adminBrandService";
import { createAdminOrderService } from "./services/adminOrderService";
import { createCustomerManagementService } from "./services/customerManagementService";
import { createAdminBundleService } from "./services/adminBundleService";
import { createAdminBannerService } from "./services/adminBannerService";
import { createAdminTrendingOfferService } from "./services/adminTrendingOfferService";

const infoContent = {
  "Shipping & delivery":
    "Delivery coverage, costs, and estimated delivery dates will be shown once the store shipping policy is confirmed.",
  "Returns & refunds":
    "The confirmed return window, eligibility requirements, and refund process will be available before purchasing is enabled.",
  "Frequently asked questions":
    "You can browse products, compare prices, save favorites, and build a cart as a guest. Sign in as a Customer to review your account cart and check out using Cash on Delivery.",
  Privacy:
    "Guest cart and wishlist data are saved in your browser. Sign-in tokens are kept for this browser tab. Account cart and wishlist data are provided by the store backend. Newsletter submissions are not stored or sent. A complete privacy policy will be added before launch.",
  Terms:
    "Catalog prices and availability are provided by the store backend. Customer checkout supports Cash on Delivery; no online payment is collected.",
};
function Storefront({ checkoutService, customerOrderService }) {
  const location = useLocation();
  const [panel, setPanel] = useState(null);
  const [quickView, setQuickView] = useState(null);
  const [info, setInfo] = useState(null);
  useEffect(() => {
    const smoothHome =
      location.pathname === "/" && location.state?.scrollToHomeTop;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    window.scrollTo({
      top: 0,
      left: 0,
      behavior: smoothHome && !reduced ? "smooth" : "instant",
    });
  }, [location.pathname, location.search, location.state]);
  const catalog = usePublicCatalog();
  const common = { products: catalog.products.data || [], loading: catalog.products.loading, onQuickView: setQuickView };
  return (
    <>
      <Header openPanel={setPanel} />
      <main id="main" tabIndex={-1}>
          <Routes>
            <Route path="/login" element={<AuthPage key="login" />} />
            <Route path="/register" element={<AuthPage key="register" register />} />
            <Route path="/forgot-password" element={<PasswordRecoveryPage />} />
            <Route path="/account" element={<ProtectedRoute><AccountPage /></ProtectedRoute>} />
            <Route path="/account/orders" element={<ProtectedRoute roles={['Customer']} excludeRoles={['Admin', 'SuperAdmin']}><MyOrdersPage service={customerOrderService} /></ProtectedRoute>} />
            <Route path="/account/orders/:id" element={<ProtectedRoute roles={['Customer']} excludeRoles={['Admin', 'SuperAdmin']}><CustomerOrderDetailsPage service={customerOrderService} /></ProtectedRoute>} />
            <Route path="/checkout" element={<ProtectedRoute roles={['Customer']} excludeRoles={['Admin', 'SuperAdmin']}><CheckoutPage key={location.key} service={checkoutService} /></ProtectedRoute>} />
            <Route path="/" element={<HomePage {...common} />} />
            <Route path="/shop" element={<CatalogPage {...common} />} />
            <Route path="/product/:id" element={<ProductPage {...common} />} />
            <Route path="/brands" element={<BrandsPage />} />
            <Route path="/about-us" element={<AboutUsPage />} />
            <Route
              path="/warranty-maintenance"
              element={<WarrantyMaintenancePage />}
            />
            <Route
              path="/cancellation-policy"
              element={<CancellationPolicyPage />}
            />
            <Route path="/bundles" element={<BundlesPage {...common} />} />
            <Route path="/bundles/:id" element={<BundlesPage {...common} />} />
            <Route
              path="*"
              element={
                <div className="empty-results">
                  <h1>This page took a wrong turn.</h1>
                  <Link to="/" className="button button-navy">
                    Back to home
                  </Link>
                </div>
              }
            />
          </Routes>
      </main>
      <Footer openPanel={setPanel} onInfo={setInfo} />
      <ShoppingPanel panel={panel} setPanel={setPanel} />
      <Modal
        open={Boolean(quickView)}
        onOpenChange={(open) => {
          if (!open) setQuickView(null);
        }}
        title="A closer look"
        description="Your next favorite, in a little more detail."
      >
        {quickView && (
          <ProductDetails
            product={quickView}
            quick
            close={() => setQuickView(null)}
          />
        )}
      </Modal>
      <Modal
        open={Boolean(info)}
        onOpenChange={(open) => {
          if (!open) setInfo(null);
        }}
        title={
          info === "Contact us" ? "Contact Us" : info || "Store information"
        }
        description={
          info === "Contact us"
            ? "Connect with ElectronicGames through our social media channels."
            : "ElectronicGames store information"
        }
      >
        {info === "Contact us" ? (
          <ContactInformation />
        ) : (
          <p className="info-copy">{infoContent[info]}</p>
        )}
      </Modal>
    </>
  );
}
export default function App({ services, authService, shoppingService, client }) {
  const checkoutService = useMemo(() => createCheckoutService(client), [client]);
  const customerOrderService = useMemo(() => createCustomerOrderService(client), [client]);
  const overviewService = useMemo(() => createDashboardOverviewService(client), [client]);
  const adminProductService = useMemo(() => createAdminProductService(client), [client]);
  const adminCategoryService = useMemo(() => createAdminCategoryService(client), [client]);
  const adminBrandService = useMemo(() => createAdminBrandService(client), [client]);
  const adminOrderService = useMemo(() => createAdminOrderService(client), [client]);
  const customerManagementService = useMemo(() => createCustomerManagementService(client), [client]);
  const adminBundleService = useMemo(() => createAdminBundleService(client), [client]);
  const adminBannerService = useMemo(() => createAdminBannerService(client), [client]);
  const adminTrendingOfferService = useMemo(() => createAdminTrendingOfferService(client), [client]);
  return (
    <BrowserRouter>
      <AuthProvider service={authService} client={client}>
        <Routes>
          <Route path="/superadmin/*" element={<ProtectedRoute roles={['SuperAdmin']}><DashboardLayout role="SuperAdmin" overviewService={overviewService} productService={adminProductService} categoryService={adminCategoryService} brandService={adminBrandService} orderService={adminOrderService} customerService={customerManagementService} bundleService={adminBundleService} bannerService={adminBannerService} trendingOfferService={adminTrendingOfferService} /></ProtectedRoute>} />
          <Route path="/admin/*" element={<ProtectedRoute roles={['Admin']}><DashboardLayout role="Admin" overviewService={overviewService} productService={adminProductService} categoryService={adminCategoryService} brandService={adminBrandService} orderService={adminOrderService} customerService={customerManagementService} bundleService={adminBundleService} bannerService={adminBannerService} trendingOfferService={adminTrendingOfferService} /></ProtectedRoute>} />
          <Route path="*" element={<PublicCatalogProvider services={services}><StoreProvider shoppingService={shoppingService}>
            <Storefront checkoutService={checkoutService} customerOrderService={customerOrderService} />
          </StoreProvider></PublicCatalogProvider>} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
