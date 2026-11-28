import { Heart, Check, ArrowUpRight } from "lucide-react";
import { Link } from "react-router";
import { useStore } from "../../context/StoreContext";
import { discount, money } from "../../utils/catalog";
import { productStock } from "../../utils/bundles";
import ProductImage from "./ProductImage";
import ProductGallery from "./ProductGallery";
import PurchaseButton from "./PurchaseButton";
import ProductBadges from './ProductBadges';
import ProductStockIndicator from './ProductStockIndicator';
export default function ProductDetails({ product, quick = false, close }) {
  const { wishlist, toggleWish } = useStore();
  const saved = wishlist.includes(product.id);
  const inStock = productStock(product) > 0;
  return (
    <div className="product-details">
      {quick ? <div className="details-image">
        <ProductImage product={product} eager />
        <ProductBadges product={product} />
      </div> : <ProductGallery product={product} />}
      <div className="details-copy">
        <span className="eyebrow">
          {[product.brand, product.category].filter(Boolean).join(" \u00b7 ")}
        </span>
        {quick ? <h3>{product.name}</h3> : <h1>{product.name}</h1>}
        <p>{product.detail}</p>
        <ul>
          {(product.specs || []).map((spec) => (
            <li key={spec}>
              <Check size={16} />
              {spec}
            </li>
          ))}
        </ul>
        <div className="details-pricing">
          <strong>{money(product.price)}</strong>
          {discount(product) > 0 && (
            <>
              <del>{money(product.originalPrice)}</del>
              <span>Save {money(product.originalPrice - product.price)}</span>
            </>
          )}
        </div>
        <ProductStockIndicator product={product} details />
        <div className="details-actions">
          <PurchaseButton item={product} disabled={!inStock} />
          <button
            className={`icon-button details-heart ${saved ? "is-saved" : ""}`}
            onClick={() => toggleWish(product)}
            aria-label={`${saved ? "Remove" : "Save"} ${product.name} ${saved ? "from" : "to"} wishlist`}
            aria-pressed={saved}
          >
            <Heart fill={saved ? "currentColor" : "none"} size={22} />
          </button>
        </div>
        {quick && (
          <Link
            className="text-button"
            to={`/product/${product.id}`}
            onClick={close}
          >
            View full product details
            <ArrowUpRight size={16} />
          </Link>
        )}
      </div>
    </div>
  );
}
