import { Link, useSearchParams } from "react-router";
import { ArrowUpRight } from "lucide-react";
import { brands, categories } from "../mocks/catalog";
import { BrandMark } from "./HomePage";
export default function BrandsPage() {
  const [params] = useSearchParams();
  const brand = brands.includes(params.get("brand"))
    ? params.get("brand")
    : null;
  const brandCategories = {
    PlayStation: ["Consoles", "Games", "Controllers", "Headsets"],
    Xbox: ["Consoles", "Games", "Controllers"],
    Nintendo: ["Consoles", "Games", "Accessories"],
    Logitech: ["Mice", "Keyboards", "Headsets", "Microphones"],
    Razer: ["Mice", "Keyboards", "Headsets"],
    Corsair: ["Keyboards", "Headsets", "PC Cases"],
    MSI: ["Monitors", "PC Cases"],
    ASUS: ["Monitors", "PC Cases"],
  };
  return (
    <div className="container brands-page">
      <div className="page-heading">
        <span className="eyebrow">THE NAMES BEHIND YOUR GAME</span>
        <h1>
          {brand ? `Welcome to ${brand}.` : "Meet your next favorite brand."}
        </h1>
        <p>Find your platform. Build your setup. Make it yours.</p>
      </div>
      {brand ? (
        <div className="brand-detail">
          <BrandMark brand={brand} />
          <h2>Find your {brand} gear.</h2>
          <div className="brand-category-links">
            {(brandCategories[brand] || categories).map((category) => (
              <Link
                key={category}
                to={`/shop?brand=${brand}&category=${encodeURIComponent(category)}`}
              >
                {category}
                <ArrowUpRight size={18} />
              </Link>
            ))}
          </div>
          <Link className="button button-navy" to={`/shop?brand=${brand}`}>
            Explore all {brand}
            <ArrowUpRight size={17} />
          </Link>
          <Link to="/brands" className="text-button">
            Browse all brands
          </Link>
        </div>
      ) : (
        <div className="brand-directory">
          {brands.map((b) => (
            <Link key={b} to={`/brands?brand=${b}`}>
              <BrandMark brand={b} />
              <span>
                Explore the collection
                <ArrowUpRight size={16} />
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
