import { productStock } from '../../utils/bundles.js';
import ProductBadges from './ProductBadges.jsx';

export default function ProductStockIndicator({ product, details = false }) {
  const available = productStock(product) > 0;
  return <span className={`product-stock ${details ? 'availability' : 'product-availability'}`}>
    {available && <span className="product-stock-label"><span className="stock-dot" aria-hidden="true" />IN STOCK</span>}
    <ProductBadges product={product} condition />
  </span>;
}
