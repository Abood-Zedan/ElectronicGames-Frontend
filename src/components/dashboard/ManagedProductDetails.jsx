import ProductImage from '../product/ProductImage.jsx';
import { money } from '../../utils/catalog.js';

export default function ManagedProductDetails({ product, brands }) {
  const brand = brands?.find(item => item.id === product.brandId);
  return <div className="managed-product-details">
    <div className="products-image-gallery">
      {[product.image, ...product.subImages].map((image, index) => <ProductImage key={index} product={{ name: `${product.name}${index ? ` image ${index + 1}` : ''}`, image }} width={160} height={160} compact />)}
    </div>
    <h3>{product.name}</h3><p className="products-description">{product.detail}</p>
    <dl className="products-facts">
      <div><dt>Category</dt><dd>Not provided by the product API</dd></div>
      <div><dt>Brand</dt><dd>{brand?.name || (product.brandId === null ? 'No brand assigned' : `Brand #${product.brandId}`)}</dd></div>
      <div><dt>Original price</dt><dd>{money(product.originalPrice)}</dd></div>
      <div><dt>Discount</dt><dd>{product.discountPercent}%</dd></div>
      <div><dt>Final price</dt><dd>{money(product.price)}</dd></div>
      <div><dt>Quantity</dt><dd>{product.stockQuantity}</dd></div>
      <div><dt>Availability</dt><dd>{product.stock ? 'In Stock' : 'Out of Stock'}</dd></div>
      {[1, 2].includes(product.condition) && <div><dt>Condition</dt><dd>{product.condition === 1 ? 'New' : 'Used'}</dd></div>}
    </dl>
    <p className="products-note">Existing image deletion is unavailable because the API does not expose image identifiers.</p>
  </div>;
}
