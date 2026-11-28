import ProductImage from '../product/ProductImage.jsx';
import { money } from '../../utils/catalog.js';
import { orderDateLabel } from '../../utils/orderManagement.js';

export default function ManagedBundleDetails({ bundle, products, onRemoveImage, disabled }) {
  const field = (label, value) => <div><dt>{label}</dt><dd>{value ?? 'Not provided'}</dd></div>;
  return <div className="managed-bundle-details"><ProductImage product={bundle} compact width={120} height={120} className="managed-bundle-image" /><h3>{bundle.name}</h3><p>{bundle.description || 'No description provided.'}</p>
    <dl className="bundle-management-fields">{field('Individual purchase total', bundle.combinedPrice == null ? null : money(bundle.combinedPrice))}{field('Bundle price', money(bundle.price))}{field('Savings', bundle.savings == null ? null : money(bundle.savings))}{field('Category', bundle.categoryName)}{field('Effective activation', bundle.isActive ? 'Active' : 'Inactive')}{field('Availability', bundle.availability)}{field('Available bundle quantity', bundle.availableQuantity)}{field('Deactivation reason', bundle.deactivationReason)}{field('Homepage', bundle.showOnHome ? 'Shown when eligible' : 'Not shown')}{field('Display order', bundle.displayOrder)}{field('Version', bundle.version)}{field('Expiry (UTC)', bundle.expiryDate ? orderDateLabel(bundle.expiryDate) : null)}</dl>
    <p className="bundle-management-note">Pricing, savings and available quantity are returned by the backend. Individual purchase total uses discounted component unit prices. No independent bundle discount field is provided. Activation is effective availability, not a separately exposed stored flag.</p>
    <h3>Components</h3><p className="bundle-management-note">Stock and unit prices below come from the current Admin product catalog when loaded. They are not historical order prices. Component activation and category membership are not exposed.</p>
    {products.error && <p className="bundle-management-note">Product lookup failed. Saved bundle components remain visible.</p>}
    <div className="bundle-management-table-scroll" role="region" aria-label="Bundle components" tabIndex={0}><table className="bundle-management-table"><thead><tr>{['Product', 'Required quantity', 'Current stock', 'Current unit price', 'Relationship'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{bundle.components.map(component => {
      const current = products.data?.find(product => product.id === component.productId);
      return <tr key={component.productId}><th scope="row"><ProductImage product={component.product} compact width={48} height={48} className="managed-bundle-image" />{component.product.name}<small>#{component.productId}</small></th><td>{component.quantity}</td><td>{current?.stockQuantity ?? 'Not provided'}</td><td>{current ? money(current.price) : 'Not provided'}</td><td>{component.isDeleted ? 'Product deleted' : 'Saved component'}</td></tr>;
    })}</tbody></table></div>
    <h3>Secondary images</h3>{!bundle.subImages.length ? <p>No secondary images.</p> : <div className="bundle-management-gallery">{bundle.subImages.map(image => <div key={image.id}><ProductImage product={{ name: bundle.name, image: image.imageUrl }} compact width={100} height={100} className="managed-bundle-image" /><button className="bundle-management-button secondary" disabled={disabled} onClick={() => onRemoveImage(image)}>Remove image #{image.id}</button></div>)}</div>}
  </div>;
}
