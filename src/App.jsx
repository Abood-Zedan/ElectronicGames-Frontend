import { useEffect, useState } from "react";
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
import { bundleService } from "./services/bundleService";
import { catalogService } from "./services/catalogService";
const infoContent = {
  "Shipping & delivery":
    "Delivery coverage, costs, and estimated delivery dates will be shown once the store shipping policy is confirmed.",
  "Returns & refunds":
    "The confirmed return window, eligibility requirements, and refund process will be available before purchasing is enabled.",
  "Frequently asked questions":
    "You can browse products, compare prices, save favorites, and build a cart in this preview. Your cart and wishlist are saved in this browser. Purchases and account sign-in are not enabled yet.",
  Privacy:
    "This local preview saves only your cart and wishlist in your browser. Newsletter submissions are not stored or sent. Product images are served locally; brand marks load from an external provider. A complete privacy policy will be added before launch.",
  Terms:
    "This is a demonstration storefront. Catalog prices, discounts, and stock are sample data. No orders or payments are processed.",
};
function Storefront() {
  const location = useLocation();
  const isInformationPage = ["/about-us", "/warranty-maintenance"].includes(
    location.pathname,
  );
  const [panel, setPanel] = useState(null);
  const [quickView, setQuickView] = useState(null);
  const [info, setInfo] = useState(null);
  const [catalog, setCatalog] = useState({
    products: [],
    bundles: [],
    loading: true,
    error: false,
  });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      catalogService.getProducts({ signal: controller.signal }),
      bundleService.getBundles({ signal: controller.signal }),
    ])
      .then(([products, bundles]) =>
        setCatalog({ products, bundles, loading: false, error: false }),
      )
      .catch((error) => {
        if (error.name !== "AbortError")
          setCatalog({
            products: [],
            bundles: [],
            loading: false,
            error: true,
          });
      });
    return () => controller.abort();
  }, [attempt]);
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
  const common = {
    products: catalog.products,
    bundles: catalog.bundles,
    loading: catalog.loading,
    onQuickView: setQuickView,
  };
  return (
    <>
      <Header openPanel={setPanel} />
      <main id="main" tabIndex={-1}>
        {catalog.error && !isInformationPage ? (
          <div className="empty-results">
            <h1>Unable to load the store.</h1>
            <p>Please try again.</p>
            <button
              className="button button-navy"
              onClick={() => setAttempt(attempt + 1)}
            >
              Try again
            </button>
          </div>
        ) : (
          <Routes>
            <Route path="/" element={<HomePage {...common} />} />
            <Route path="/shop" element={<CatalogPage {...common} />} />
            <Route path="/product/:id" element={<ProductPage {...common} />} />
            <Route path="/brands" element={<BrandsPage />} />
            <Route path="/about-us" element={<AboutUsPage />} />
            <Route
              path="/warranty-maintenance"
              element={<WarrantyMaintenancePage />}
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
        )}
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
export default function App() {
  return (
    <BrowserRouter>
      <StoreProvider>
        <Storefront />
      </StoreProvider>
    </BrowserRouter>
  );
}
