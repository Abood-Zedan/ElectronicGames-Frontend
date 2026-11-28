import { Link } from "react-router";
import {
  ArrowUpRight,
  Flame,
  Headphones,
  ShieldCheck,
  Sparkles,
  Truck,
  Package,
} from "lucide-react";
import HeroCarousel from "../components/carousel/HeroCarousel";
import AutoScrollRail from "../components/carousel/AutoScrollRail";
import ProductGrid from "../components/product/ProductGrid";
import ProductImage from "../components/product/ProductImage";
import BundleCard from "../components/product/BundleCard";
import { usePublicCatalog } from "../context/PublicCatalogContext";
import ApiState from "../components/ui/ApiState";


export function SectionHeading({
  eyebrow,
  title,
  to,
  link = "View all",
  icon: Icon,
}) {
  return (
    <div className="section-heading">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h2>
          {Icon && <Icon size={23} />}
          {title}
        </h2>
      </div>
      {to && (
        <Link className="section-link" to={to}>
          {link}
          <ArrowUpRight size={16} />
        </Link>
      )}
    </div>
  );
}
export function BrandMark({ brand }) {
  return (
    <span className="brand-mark">
      <ProductImage product={{ image: brand.logoUrl, name: brand.name }} width={28} height={28} compact decorative />
      <span>{brand.name}</span>
    </span>
  );
}
export default function HomePage({
  products,
  loading,
  onQuickView,
}) {
  const catalog = usePublicCatalog();
  const categories = catalog.categories.data || [], brands = catalog.brands.data || [];
  const arrivals = products.filter(p => p.arrivedAt).sort((a,b) => b.arrivedAt.localeCompare(a.arrivedAt)).slice(0,8);
  const bundles = catalog.bundles.data || [];
  return (
    <div className="home-page">
      <h1 className="sr-only">
        ElectronicGames: consoles, games, and gaming gear
      </h1>
      <div className="container">
        <ApiState resource={catalog.banners} label="hero banners" empty="No active banners yet."><HeroCarousel slides={catalog.banners.data || []} /></ApiState>
        <section className="home-section categories-section">
          <SectionHeading
            eyebrow="FIND YOUR WAY TO PLAY"
            title="A world of gaming."
            to="/shop"
            link="All categories"
          />
          <ApiState resource={catalog.categories} label="categories" empty="No categories yet."><AutoScrollRail label="Categories" className="category-rail">
            {categories.map((category) => {
              return (
                <Link
                  to={`/shop?category=${category.id}`}
                  className="category-card"
                  key={category.id}
                >
                  <span className="category-icon">
                    <ProductImage product={{ image: category.iconUrl, name: category.name }} width={64} height={64} style={{ objectFit: "contain", maxWidth: "100%" }} compact decorative />
                  </span>
                  <span>{category.name}</span>
                </Link>
              );
            })}
          </AutoScrollRail></ApiState>
        </section>
        <section className="home-section" data-product-section="featured">
          <SectionHeading
            eyebrow="HANDPICKED FOR YOUR NEXT LEVEL"
            title="Find your next favorite."
            to="/shop"
            link="Shop all products"
          />
          <ApiState resource={catalog.products} loadingContent={<ProductGrid products={[]} loading skeletonCount={8} />} label="products" empty="No products yet."><ProductGrid
            products={products.slice(0, 8)}
            loading={loading}
            onQuickView={onQuickView}
          /></ApiState>
        </section>
        <div className="benefits">
          <div>
            <Truck />
            <span>
              <strong>Ready for your next adventure</strong>
              <small>Explore gear for every platform</small>
            </span>
          </div>
          <div>
            <ShieldCheck />
            <span>
              <strong>Shop with confidence</strong>
              <small>Clear details. Easy comparisons.</small>
            </span>
          </div>
          <div>
            <Headphones />
            <span>
              <strong>A store that speaks gaming</strong>
              <small>Built around the way you play</small>
            </span>
          </div>
        </div>
      </div>
      <section className="offers-section" data-product-section="offers">
        <div className="container">
          <SectionHeading
            eyebrow="BIG ON PLAY. BETTER ON PRICE."
            title="Trending offers"
            icon={Flame}
            to="/shop?offers=true"
            link="Explore all offers"
          />
          <ApiState resource={catalog.offers} loadingContent={<ProductGrid products={[]} loading skeletonCount={6} className="offers-product-grid" />} label="trending offers" empty="No active offers yet."><ProductGrid
            products={(catalog.offers.data || []).slice(0, 6)}
            className="offers-product-grid"
            skeletonCount={6}
            loading={catalog.offers.loading}
            onQuickView={onQuickView}
          /></ApiState>
          <div className="offer-footnote">
            <span className="small-dot" />A few great reasons to upgrade your
            game.
          </div>
        </div>
      </section>
      <div className="container">
        <section
          className="home-section bundles-section"
          id="bundles"
          aria-labelledby="bundles-heading"
        >
          <div id="bundles-heading">
            <SectionHeading
              eyebrow="MADE TO PLAY TOGETHER"
              title="Better together."
              icon={Package}
              to="/bundles"
              link="Explore all bundles"
            />
          </div>
          <p className="bundles-intro">
            The right gear, brought together. Thoughtful sets with more value in
            every box.
          </p>
          <ApiState resource={catalog.bundles} label="bundles" empty="No bundles yet."><div className="bundle-grid">{bundles.map(bundle => <BundleCard key={bundle.id} bundle={bundle} />)}</div></ApiState>
        </section>
        <section className="home-section brands-section">
          <SectionHeading
            eyebrow="THE NAMES BEHIND YOUR GAME"
            title="Great brands. Endless possibilities."
            to="/brands"
            link="All brands"
          />
          <ApiState resource={catalog.brands} label="brands" empty="No brands yet."><AutoScrollRail label="Brands" className="brand-rail">
            {brands.map((brand) => (
              <Link
                key={brand.id}
                className="brand-card"
                to={`/brands?brand=${brand.id}`}
                aria-label={`Shop ${brand.name} and browse its categories`}
              >
                <span className="brand-card-surface">
                  <span className="brand-logo-area">
                    <ProductImage product={{ image: brand.logoUrl, name: brand.name }} width={105} height={65} compact decorative />
                  </span>
                  <span className="brand-card-name">{brand.name}</span>
                </span>
              </Link>
            ))}
          </AutoScrollRail></ApiState>
        </section>
        <section
          className="home-section arrivals-section"
          data-product-section="arrivals"
        >
          <SectionHeading
            eyebrow="FRESH GEAR. NEW POSSIBILITIES."
            title="Just landed."
            icon={Sparkles}
            to="/shop?sort=newest"
            link="Discover what’s new"
          />
          <ApiState resource={{ ...catalog.products, data: arrivals }} label="new arrivals" loadingContent={<ProductGrid products={[]} loading skeletonCount={8} />} empty="New arrival information is not available yet."><ProductGrid
            products={arrivals}
            loading={loading}
            onQuickView={onQuickView}
          /></ApiState>
        </section>
      </div>
    </div>
  );
}
