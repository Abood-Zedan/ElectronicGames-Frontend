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
import CategoryIcon from "../components/product/CategoryIcon";
import BundleCard from "../components/product/BundleCard";
import { resolveBundle } from "../utils/bundles";
import { brands, categories } from "../mocks/catalog";
import { brandLogos } from "../mocks/brandLogos";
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
  const slug = {
    PlayStation: "playstation",
    Xbox: "xbox",
    Nintendo: "nintendo",
    Logitech: "logitechg",
    Razer: "razer",
    Corsair: "corsair",
    MSI: "msi",
    ASUS: "asus",
  }[brand];
  return (
    <span className={`brand-mark brand-${slug}`}>
      <img
        src={`https://cdn.simpleicons.org/${slug}/101F49`}
        alt=""
        width="28"
        height="28"
        loading="lazy"
        onError={(e) => {
          e.currentTarget.style.display = "none";
        }}
      />
      <span>{brand}</span>
    </span>
  );
}
export default function HomePage({
  products,
  bundles = [],
  loading,
  onQuickView,
}) {
  const arrivals = [...products]
    .sort((a, b) => b.arrivedAt.localeCompare(a.arrivedAt))
    .slice(0, 8);
  return (
    <div className="home-page">
      <h1 className="sr-only">
        ElectronicGames: consoles, games, and gaming gear
      </h1>
      <div className="container">
        <HeroCarousel />
        <section className="home-section categories-section">
          <SectionHeading
            eyebrow="FIND YOUR WAY TO PLAY"
            title="A world of gaming."
            to="/shop"
            link="All categories"
          />
          <AutoScrollRail label="Categories" className="category-rail">
            {categories.map((category) => {
              return (
                <Link
                  to={`/shop?category=${encodeURIComponent(category)}`}
                  className="category-card"
                  key={category}
                >
                  <span className="category-icon">
                    <CategoryIcon category={category} />
                  </span>
                  <span>{category}</span>
                </Link>
              );
            })}
          </AutoScrollRail>
        </section>
        <section className="home-section" data-product-section="featured">
          <SectionHeading
            eyebrow="HANDPICKED FOR YOUR NEXT LEVEL"
            title="Find your next favorite."
            to="/shop"
            link="Shop all products"
          />
          <ProductGrid
            products={products.slice(0, 8)}
            loading={loading}
            onQuickView={onQuickView}
          />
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
          <ProductGrid
            products={products.filter((p) => p.offer).slice(0, 6)}
            className="offers-product-grid"
            skeletonCount={6}
            loading={loading}
            onQuickView={onQuickView}
          />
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
          {loading ? (
            <div role="status" className="bundle-loading">
              Finding your next set…
            </div>
          ) : (
            <div className="bundle-grid">
              {bundles.map((definition) => (
                <BundleCard
                  key={definition.id}
                  bundle={resolveBundle(definition, products)}
                />
              ))}
            </div>
          )}
        </section>
        <section className="home-section brands-section">
          <SectionHeading
            eyebrow="THE NAMES BEHIND YOUR GAME"
            title="Great brands. Endless possibilities."
            to="/brands"
            link="All brands"
          />
          <AutoScrollRail label="Brands" className="brand-rail">
            {brands.map((brand) => (
              <Link
                key={brand}
                className="brand-card"
                to={`/brands?brand=${brand}`}
                aria-label={`Shop ${brand} and browse its categories`}
              >
                <span className="brand-card-surface">
                  <span className="brand-logo-area">
                    {brandLogos[brand] ? (
                      <img
                        src={brandLogos[brand]}
                        alt=""
                        width="105"
                        height="65"
                        loading="lazy"
                        draggable="false"
                      />
                    ) : (
                      <span className="brand-logo-fallback">{brand}</span>
                    )}
                  </span>
                  <span className="brand-card-name">{brand}</span>
                </span>
              </Link>
            ))}
          </AutoScrollRail>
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
          <ProductGrid
            products={arrivals}
            loading={loading}
            onQuickView={onQuickView}
            isNew
          />
        </section>
      </div>
    </div>
  );
}
