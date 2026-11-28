import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import {
  ArrowUpRight,
  ChevronDown,
  Gamepad2,
  Heart,
  Menu,
  Search,
  ShoppingBag,
} from "lucide-react";
import { usePublicCatalog } from "../../context/PublicCatalogContext";
import { useStore } from "../../context/StoreContext";
import Modal from "../ui/Modal";
import HeaderAccount from "./HeaderAccount";

export function Logo({ onClick, label = "ElectronicGames home" }) {
  return (
    <Link to="/" className="identity" aria-label={label} onClick={onClick}>
      <img src="/images/logo.png" width="50" height="50" alt="" />
      <span>
        Electronic<span>Games</span>
        <small>YOUR WORLD. YOUR GAME.</small>
      </span>
    </Link>
  );
}
export default function Header({ openPanel }) {
  const navigate = useNavigate();
  const location = useLocation();
  const headerRef = useRef(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const element = headerRef.current;
    const onScroll = () => setScrolled(window.scrollY > 32);
    const updateHeight = () => {
      document.documentElement.style.setProperty(
        "--sticky-header-height",
        Math.ceil(element.offsetHeight) + "px",
      );
    };
    onScroll();
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(element);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      document.documentElement.style.removeProperty("--sticky-header-height");
    };
  }, []);
  const { cart, wishlist } = useStore();
  const [query, setQuery] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const count = Object.values(cart).reduce((sum, qty) => sum + qty, 0);
  function search(event) {
    event.preventDefault();
    navigate(
      `/shop${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`,
    );
  }
  function homeClick(event) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    if (location.pathname === "/") {
      window.scrollTo({
        top: 0,
        left: 0,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    } else {
      navigate("/", { state: { scrollToHomeTop: true } });
    }
  }
  const catalog = usePublicCatalog();
  const categories = catalog.categories.data || [];
  const accessories = String(categories.find(category => category.name === "Accessories")?.id || "Accessories");
  const links = [
    { title: "PlayStation", brand: "PlayStation" },
    { title: "Xbox", brand: "Xbox" },
    { title: "Nintendo", brand: "Nintendo" },
    { title: "PC Gaming", brand: "Logitech" },
  ].map((link) => {
    const apiBrand = (catalog.brands.data || []).find(b => b.name === link.brand);
    const brandId = Number.isSafeInteger(apiBrand?.id) && apiBrand.id > 0
      ? apiBrand.id
      : null;
    return { ...link, brandId, to: brandId === null ? "/shop" : `/shop?brand=${brandId}` };
  });
  const searchParams = new URLSearchParams(location.search);
  const isShopLinkActive = ({ brand, category, offers } = {}) =>
    location.pathname === "/shop" &&
    (!brand || searchParams.get("brand") === brand) &&
    (!category || searchParams.get("category") === category) &&
    (!offers || searchParams.get("offers") === "true");
  const categoryMenuActive =
    location.pathname === "/bundles" ||
    (location.pathname === "/shop" && searchParams.has("category"));
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <div className="announcement">
        <div className="container">
          <span>
            <Gamepad2 size={14} /> Welcome to your next level.
          </span>
          <span>
            Gaming starts here.{" "}
            <Link to="/shop">
              Find your gear <ArrowUpRight size={12} />
            </Link>
          </span>
        </div>
      </div>
      <header
        ref={headerRef}
        className={`site-header ${scrolled ? "is-scrolled" : ""}`}
      >
        <div className="container header-main">
          <button
            className="icon-button mobile-menu"
            aria-label="Open navigation menu"
            onClick={() => setMobileOpen(true)}
          >
            <Menu />
          </button>
          <Logo onClick={homeClick} label="ElectronicGames – Home" />
          <form className="search-form" role="search" onSubmit={search}>
            <label className="sr-only" htmlFor="site-search">
              Search products, brands and categories
            </label>
            <Search size={19} />
            <input
              type="search"
              id="site-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search games, consoles, accessories…"
            />
            <button type="submit" aria-label="Search store">
              <ArrowUpRight size={19} />
            </button>
          </form>
          <div className="header-actions">
            <HeaderAccount />
            <button
              onClick={() => openPanel("wishlist")}
              className="header-action"
              aria-label={`Open wishlist, ${wishlist.length} items`}
            >
              <span className="badge-wrap">
                <Heart />
                {wishlist.length > 0 && (
                  <b aria-hidden="true">{wishlist.length}</b>
                )}
              </span>
              <span>Wishlist</span>
            </button>
            <button
              onClick={() => openPanel("cart")}
              className="header-action"
              aria-label={`Open cart, ${count} items`}
            >
              <span className="badge-wrap">
                <ShoppingBag />
                {count > 0 && <b aria-hidden="true">{count}</b>}
              </span>
              <span>My cart</span>
            </button>
          </div>
        </div>
        <nav className="desktop-nav" aria-label="Main navigation">
          <div className="container nav-inner">
            <details
              className={`category-menu ${categoryMenuActive ? "is-active" : ""}`}
            >
              <summary>
                <Menu size={17} />
                All categories
                <ChevronDown size={13} />
              </summary>
              <div className="category-dropdown">
                <Link
                  to="/bundles"
                  className={
                    location.pathname === "/bundles" ? "nav-link-active" : ""
                  }
                  aria-current={
                    location.pathname === "/bundles" ? "page" : undefined
                  }
                  onClick={(event) =>
                    event.currentTarget
                      .closest("details")
                      .removeAttribute("open")
                  }
                >
                  Gaming bundles
                  <ArrowUpRight size={13} />
                </Link>
                {categories.map((category) => (
                  <Link
                    key={category.id}
                    to={`/shop?category=${category.id}`}
                    className={
                      isShopLinkActive({ category: String(category.id) }) ? "nav-link-active" : ""
                    }
                    aria-current={
                      isShopLinkActive({ category: String(category.id) }) ? "page" : undefined
                    }
                    onClick={(event) =>
                      event.currentTarget
                        .closest("details")
                        .removeAttribute("open")
                    }
                  >
                    {category.name}
                    <ArrowUpRight size={13} />
                  </Link>
                ))}
              </div>
            </details>
            <div className="nav-links">
              {links.map((link) => (
                <Link
                  key={link.title}
                  to={link.to}
                  className={
                    link.brandId !== null && isShopLinkActive({ brand: String(link.brandId) })
                      ? "nav-link-active"
                      : ""
                  }
                  aria-current={
                    link.brandId !== null && isShopLinkActive({ brand: String(link.brandId) }) ? "page" : undefined
                  }
                >
                  {link.title}
                </Link>
              ))}
              <Link
                to={`/shop?category=${accessories}`}
                className={
                  isShopLinkActive({ category: accessories })
                    ? "nav-link-active"
                    : ""
                }
                aria-current={
                  isShopLinkActive({ category: accessories })
                    ? "page"
                    : undefined
                }
              >
                Accessories
              </Link>
              <Link
                to="/shop?category=Gaming%20Chairs"
                className={
                  isShopLinkActive({ category: "Gaming Chairs" })
                    ? "nav-link-active"
                    : ""
                }
                aria-current={
                  isShopLinkActive({ category: "Gaming Chairs" })
                    ? "page"
                    : undefined
                }
              >
                Gaming chairs
              </Link>
            </div>
            <Link
              className={`nav-deals ${isShopLinkActive({ offers: true }) ? "nav-link-active" : ""}`}
              aria-current={
                isShopLinkActive({ offers: true }) ? "page" : undefined
              }
              to="/shop?offers=true"
            >
              Hot deals <span className="small-dot" />
            </Link>
          </div>
        </nav>
      </header>
      <Modal
        open={mobileOpen}
        onOpenChange={setMobileOpen}
        title="Explore ElectronicGames"
        description="Find your platform, your category, your next game."
        drawer
      >
        <nav className="mobile-navigation" aria-label="Mobile navigation">
          <Link to="/bundles" onClick={() => setMobileOpen(false)}>
            Gaming bundles
            <ArrowUpRight size={17} />
          </Link>
          <Link to="/shop" onClick={() => setMobileOpen(false)}>
            Shop all products
            <ArrowUpRight size={17} />
          </Link>
          {links.map((link) => (
            <Link
              key={link.title}
              to={link.to}
              onClick={() => setMobileOpen(false)}
            >
              {link.title}
              <ArrowUpRight size={17} />
            </Link>
          ))}
          <details>
            <summary>Shop by category</summary>
            {categories.map((category) => (
              <Link
                key={category.id}
                to={`/shop?category=${category.id}`}
                onClick={() => setMobileOpen(false)}
              >
                {category.name}
              </Link>
            ))}
          </details>
        </nav>
      </Modal>
    </>
  );
}
