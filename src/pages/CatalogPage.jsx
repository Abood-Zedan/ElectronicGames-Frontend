import { Link, useSearchParams } from "react-router";
import { ArrowLeft, Search, SlidersHorizontal } from "lucide-react";
import { useCallback, useEffect, useState } from 'react';
import { usePublicCatalog } from '../context/PublicCatalogContext';
import useApiResource from '../hooks/useApiResource';
import ApiState from '../components/ui/ApiState';
import { filterProducts } from "../utils/catalog";
import ProductGrid from "../components/product/ProductGrid";
export default function CatalogPage({ onQuickView }) {
  const [params, setParams] = useSearchParams();
  const category = params.get("category") || "All";
  const brand = params.get("brand") || "All";
  const query = params.get("q") || "";
  const sort = params.get("sort") || "featured";
  const offers = params.get("offers") === "true";
  const catalog = usePublicCatalog();
  const { rememberProducts } = catalog;
  const categories = catalog.categories.data || [], brands = catalog.brands.data || [];
  const parsedBrandId = /^\d+$/.test(brand) ? Number(brand) : null;
  const numericBrandId = Number.isSafeInteger(parsedBrandId) && parsedBrandId > 0
    ? parsedBrandId
    : null;
  const selectedBrand = brands.find(b => b.id === numericBrandId || b.name === brand);
  const brandId = brand === "All" ? null : numericBrandId ?? (
    Number.isSafeInteger(selectedBrand?.id) && selectedBrand.id > 0 ? selectedBrand.id : null
  );
  const unresolvedBrand = brand !== "All" && brandId === null;
  const [page, setPage] = useState({ key: '', number: 1 });
  const pageKey = brand;
  const number = page.key === pageKey ? page.number : 1;
  const loadBrand = useCallback(signal => brandId !== null && !offers ? catalog.services.brandService.getBrandProducts(brandId, { signal, page: number }) : Promise.resolve(null), [brandId, offers, catalog.services, number]);
  const brandProducts = useApiResource(loadBrand);
  useEffect(() => { if (brandProducts.data) rememberProducts(brandProducts.data.items); }, [brandProducts.data, rememberProducts]);
  const resource = offers ? catalog.offers : unresolvedBrand
    ? { ...catalog.brands, data: [], error: null }
    : brand !== 'All' ? { ...brandProducts, data: brandProducts.data?.items } : catalog.products;
  const products = (resource.data || []).map(p => ({ ...p, brand: brands.find(b => b.id === p.brandId)?.name ?? null }));
  const loading = resource.loading;
  const unsupported = category !== 'All' && !products.some(p => p.categoryId != null) ? 'Product category relationships are not provided by the catalog yet.' : sort === 'newest' && !products.some(p => p.arrivedAt) ? 'New arrival information is not available yet.' : null;
  const results = filterProducts(
    products,
    { query, category, brand: brandId === null ? brand : String(brandId), sort, maxPrice: params.get("max") || Infinity },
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
                ? `Explore ${selectedBrand?.name || brand}.`
                : category !== "All"
                  ? `${categories.find(c => String(c.id) === category)?.name || category}. Your way.`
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
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>
        <label>
          Brand
          <select
            value={brandId === null ? brand : String(brandId)}
            onChange={(e) => update("brand", e.target.value)}
          >
            <option>All</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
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
            <option value="newest" disabled={!products.some(p => p.arrivedAt)}>Newest arrivals</option>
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
      <ApiState resource={resource} loadingContent={<ProductGrid products={[]} loading skeletonCount={8} />} label="products" empty={unresolvedBrand ? "This brand is not available." : "No products yet."}>{unsupported ? <div className="empty-results">{unsupported}</div> : !loading && !results.length ? (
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
      )}</ApiState>
      {brand !== "All" && !offers && brandProducts.data && brandProducts.data.totalCount > brandProducts.data.pageSize && <div className="results-heading" aria-label="Brand product pages"><button className="text-button" disabled={number <= 1} onClick={() => setPage({ key: pageKey, number: number - 1 })}>Previous</button><span>Page {number}</span><button className="text-button" disabled={number * brandProducts.data.pageSize >= brandProducts.data.totalCount} onClick={() => setPage({ key: pageKey, number: number + 1 })}>Next</button></div>}
    </div>
  );
}
