import { Eye, Heart } from "lucide-react";
import { Link } from "react-router";
import { useStore } from "../../context/StoreContext";
import { discount, money } from "../../utils/catalog";
import { productStock } from "../../utils/bundles";
import ProductImage from "./ProductImage";
import PurchaseButton from "./PurchaseButton";
import ProductBadges from './ProductBadges';
import ProductStockIndicator from './ProductStockIndicator';

export default function ProductCard({ product, onQuickView }) {
  const { wishlist, toggleWish } = useStore();
  const wished = wishlist.includes(product.id);
  const saving = discount(product);
  const inStock = productStock(product) > 0;
  return (
    <article className="product-card" data-product-id={product.id}>
      <div className="product-image-wrap">
        <Link
          to={`/product/${product.id}`}
          className="product-image-link"
          aria-label={`View ${product.name}`}
        >
          <ProductImage product={product} />
        </Link>
        <ProductBadges product={product} />
        <button
          className={`wishlist-button ${wished ? "is-saved" : ""}`}
          onClick={() => toggleWish(product)}
          aria-label={`${wished ? "Remove" : "Save"} ${product.name} ${wished ? "from" : "to"} wishlist`}
          aria-pressed={wished}
        >
          <Heart size={18} fill={wished ? "currentColor" : "none"} />
        </button>
        <button className="quick-view" onClick={() => onQuickView(product)}>
          <Eye size={15} />
          Quick view
        </button>
      </div>
      <div className="product-body">
        <span className="product-meta">
          {product.brand}
          {product.brand && product.category && <span>{"\u00b7"}</span>}
          {product.category}
        </span>
        <h3>
          <Link to={`/product/${product.id}`}>{product.name}</Link>
        </h3>
        <ProductStockIndicator product={product} />
        <div className="product-bottom">
          <div className="price-group">
            <strong>{money(product.price)}</strong>
            {saving > 0 && <del>{money(product.originalPrice)}</del>}
          </div>
          <PurchaseButton
            item={product}
            className="add-button"
            disabled={!inStock}
            label="Add"
          />
        </div>
      </div>
    </article>
  );
}
