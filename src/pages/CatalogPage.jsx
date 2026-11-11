import { Link, useSearchParams } from "react-router";
import { ArrowLeft, Search, SlidersHorizontal } from "lucide-react";
import { categories, brands } from "../mocks/catalog";
import { filterProducts } from "../utils/catalog";
import ProductGrid from "../components/product/ProductGrid";
export default function CatalogPage({ products, loading, onQuickView }) {
  const [params, setParams] = useSearchParams();
  const category = params.get("category") || "All";
  const brand = params.get("brand") || "All";
  const query = params.get("q") || "";
  const sort = params.get("sort") || "featured";
  const offers = params.get("offers") === "true";
  const results = filterProducts(
    offers ? products.filter((p) => p.offer) : products,
    { query, category, brand, sort, maxPrice: params.get("max") || Infinity },
  );
  function update(key, value) {
    const next = new URLSearchParams(params);
    if (!value || value === "All") next.delete(key);
    else next.set(key, value);
    setParams(next);
  }
  return (
    <div className="container catalog-page">
      <Link className="back-link" to="/">
        <ArrowLeft size={15} />
        Back to home
      </Link>
      <div className="page-heading">
        <span className="eyebrow">FIND YOUR NEXT LEVEL</span>
        <h1>
          {query
            ? `Results for “${query}”`
            : offers
              ? "Great gear. Better prices."
              : brand !== "All"
                ? `Explore ${brand}.`
                : category !== "All"
                  ? `${category}. Your way.`
                  : "Your next favorite is here."}
        </h1>
        <p>Explore the gear that brings your world of gaming to life.</p>
      </div>
      <div className="catalog-toolbar">
        <span className="filter-caption">
          <SlidersHorizontal size={16} />
          Refine your search
        </span>
        <label>
          Category
          <select
            value={category}
            onChange={(e) => update("category", e.target.value)}
          >
            <option>All</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Brand
          <select
            value={brand}
            onChange={(e) => update("brand", e.target.value)}
          >
            <option>All</option>
            {brands.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        </label>
        <label>
          Budget
          <select
            value={params.get("max") || ""}
            onChange={(e) => update("max", e.target.value)}
          >
            <option value="">Any price</option>
            <option value="300">Under ₪300</option>
            <option value="500">Under ₪500</option>
            <option value="1500">Under ₪1,500</option>
          </select>
        </label>
        <label>
          Sort by
          <select value={sort} onChange={(e) => update("sort", e.target.value)}>
            <option value="featured">Featured</option>
            <option value="newest">Newest arrivals</option>
            <option value="price-asc">Price: low to high</option>
            <option value="price-desc">Price: high to low</option>
          </select>
        </label>
      </div>
      <div className="results-heading">
        <span>
          {loading
            ? "Finding your gear…"
            : `${results.length} ${results.length === 1 ? "product" : "products"}`}
        </span>
        {params.size > 0 && (
          <button className="text-button" onClick={() => setParams({})}>
            Clear all filters
          </button>
        )}
      </div>
      {!loading && !results.length ? (
        <div className="empty-results">
          <Search size={38} />
          <h2>No matches this time.</h2>
          <p>
            Try another search or clear your filters. More gear is on the way.
          </p>
          <button className="button button-navy" onClick={() => setParams({})}>
            Explore all products
          </button>
        </div>
      ) : (
        <ProductGrid
          products={results}
          loading={loading}
          onQuickView={onQuickView}
        />
      )}
    </div>
  );
}
