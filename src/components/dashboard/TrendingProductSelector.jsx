import { useState } from 'react';
import ProductImage from '../product/ProductImage.jsx';
import { money } from '../../utils/catalog.js';

export default function TrendingProductSelector({ resource, offers, value, onChange, disabled, error }) {
  const [search, setSearch] = useState('');
  const products = resource.data || [], selected = products.find(product => String(product.id) === value);
  const matches = products.filter(product => product.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()) || String(product.id) === search.trim());
  const options = selected && !matches.includes(selected) ? [selected, ...matches] : matches;
  return <section className="trending-product-selector" aria-label="Offer product selection">
    <label htmlFor="trending-product-search">Find a product<input id="trending-product-search" type="search" value={search} onChange={event => setSearch(event.target.value)} disabled={disabled} /></label>
    {resource.loading && <div className="trending-management-loading" role="status" aria-label="Loading product choices"><span /><span /></div>}
    {resource.error && <div className="trending-management-error" role="alert"><p>Product choices could not load. Your selection is preserved.</p><button type="button" className="trending-management-button secondary" onClick={resource.retry} disabled={disabled}>Retry product choices</button></div>}
    {!resource.loading && !resource.error && !products.length && <p>No products are available in the catalog.</p>}
    {!resource.loading && !resource.error && products.length > 0 && !matches.length && <p>No matching products.</p>}
    <label htmlFor="trending-product">Product<select id="trending-product" name="productId" value={value} onChange={event => onChange(event.target.value)} disabled={disabled || resource.loading || Boolean(resource.error)} aria-invalid={Boolean(error)} aria-describedby={error ? 'trending-product-error' : 'trending-product-help'}>
      <option value="">Select a product</option>
      {value && !products.some(product => String(product.id) === value) && <option value={value} disabled>Product #{value} — not in loaded catalog</option>}
      {options.map(product => { const existing = offers.some(offer => offer.id === product.id); return <option key={product.id} value={product.id} disabled={existing}>{product.name} (#{product.id}){existing ? ' — already selected' : ''}</option>; })}
    </select></label>
    {error && <p className="trending-field-error" id="trending-product-error">{[].concat(error).join(' ')}</p>}
    <p className="trending-management-note" id="trending-product-help">One product per request. Already configured products are disabled. Zero stock or no discount does not prevent adding an offer. Product and category activation are not exposed here; public visibility is determined by the backend.</p>
    {selected && <div className="trending-selected-product"><ProductImage product={selected} className="trending-product-image" width={80} height={80} compact /><div><strong>{selected.name}</strong><p>Original: {money(selected.originalPrice)} · Discount: {selected.discountPercent}%</p><p>Current: {money(selected.price)} · Stock quantity: {selected.stockQuantity}</p></div></div>}
  </section>;
}
