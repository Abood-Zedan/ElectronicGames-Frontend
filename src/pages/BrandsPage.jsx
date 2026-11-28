import { Link, useSearchParams } from "react-router";
import { ArrowUpRight } from "lucide-react";
import { useCallback } from 'react';
import { usePublicCatalog } from '../context/PublicCatalogContext';
import useApiResource from '../hooks/useApiResource';
import ApiState from '../components/ui/ApiState';
import { BrandMark } from "./HomePage";
export default function BrandsPage() {
  const [params] = useSearchParams();
  const { services, brands: resource } = usePublicCatalog();
  const brands = resource.data || [];
  const selected = params.get('brand');
  const match = brands.find(b => String(b.id) === selected || b.name === selected);
  const id = match?.id ?? selected;
  const load = useCallback(signal => id ? services.brandService.getBrand(id, { signal }) : Promise.resolve(null), [id, services]);
  const detail = useApiResource(load);
  const brand = detail.data;
  return (
    <div className="container brands-page">
      <div className="page-heading">
        <span className="eyebrow">THE NAMES BEHIND YOUR GAME</span>
        <h1>
          {brand ? `Welcome to ${brand.name}.` : "Meet your next favorite brand."}
        </h1>
        <p>Find your platform. Build your setup. Make it yours.</p>
      </div>
      {selected ? <ApiState resource={detail} label="brand">{brand && (
        <div className="brand-detail">
          <BrandMark brand={brand} />
          <h2>Find your {brand.name} gear.</h2>
          <div className="brand-category-links">
            {(brand.categories || []).map((category) => (
              <Link
                key={category.id}
                to={`/shop?brand=${brand.id}&category=${category.id}`}
              >
                {category.name}
                <ArrowUpRight size={18} />
              </Link>
            ))}
          </div>
          <Link className="button button-navy" to={`/shop?brand=${brand.id}`}>
            Explore all {brand.name}
            <ArrowUpRight size={17} />
          </Link>
          <Link to="/brands" className="text-button">
            Browse all brands
          </Link>
        </div>)}</ApiState> : (
        <ApiState resource={resource} label="brands" empty="No brands yet.">
        <div className="brand-directory">
          {brands.map((b) => (
            <Link key={b.id} to={`/brands?brand=${b.id}`}>
              <BrandMark brand={b} />
              <span>
                Explore the collection
                <ArrowUpRight size={16} />
              </span>
            </Link>
          ))}
        </div></ApiState>
      )}
    </div>
  );
}
