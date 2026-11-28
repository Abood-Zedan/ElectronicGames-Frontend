import { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, Images, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import useApiResource from '../../hooks/useApiResource.js';
import ProductImage from '../../components/product/ProductImage.jsx';
import ProductManagementDialog from '../../components/dashboard/ProductManagementDialog.jsx';
import ProductManagementForm from '../../components/dashboard/ProductManagementForm.jsx';
import ProductSubImagesForm from '../../components/dashboard/ProductSubImagesForm.jsx';
import ManagedProductDetails from '../../components/dashboard/ManagedProductDetails.jsx';
import { filterManagedProducts, productErrorMessage } from '../../utils/productManagement.js';
import { money } from '../../utils/catalog.js';
import '../../styles/dashboard/products.css';

function ResourceError({ resource, label }) {
  return <div className="products-error" role="alert"><p>{productErrorMessage(resource.error)}</p>
    <button type="button" className="products-button secondary" onClick={resource.retry}>Retry {label}</button></div>;
}

function LoadedProduct({ id, mode, service, categories, brands, onSuccess, onCancel, onBusyChange, onUncertain }) {
  const resource = useApiResource(useCallback(signal => service.getProduct(id, { signal }), [service, id]));
  if (resource.loading) return <div className="products-loading" role="status" aria-label="Loading product details"><span /><span /><span /></div>;
  if (resource.error) return <ResourceError resource={resource} label="product details" />;
  if (mode === 'images') return <ProductSubImagesForm existing={resource.data} {...{ service, onSuccess, onCancel, onBusyChange, onUncertain }} />;
  return mode === 'details' ? <ManagedProductDetails product={resource.data} brands={brands.data} /> :
    <ProductManagementForm existing={resource.data} {...{ service, categories, brands, onSuccess, onCancel, onBusyChange, onUncertain }} />;
}

function DeleteProduct({ product, service, onSuccess, onCancel, onBusyChange, onUncertain }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(null);
  const lock = useRef(false), controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function remove() {
    if (lock.current || error?.outcomeUnknown) return;
    lock.current = true; setBusy(true); onBusyChange(true); setError(null);
    controller.current = new AbortController();
    const signal = controller.current.signal;
    try {
      await service.removeProduct(product.id, { signal });
      if (!signal.aborted) onSuccess('Product removed successfully.');
    } catch (failure) {
      if (!signal.aborted) { setError(failure); if (failure.outcomeUnknown) onUncertain(); }
    } finally {
      lock.current = false;
      if (!signal.aborted) { setBusy(false); onBusyChange(false); }
    }
  }
  return <div aria-busy={busy}>
    <p>Delete <strong>{product.name}</strong>? This action cannot be undone.</p>
    {error && <div className="products-error" role="alert"><p>{productErrorMessage(error)}</p>{error.code && <small>Error: {error.code}</small>}</div>}
    <div className="products-form-actions"><button className="products-button secondary" disabled={busy} onClick={onCancel}>Cancel</button>
      <button className="products-button" disabled={busy || error?.outcomeUnknown} onClick={remove}>{busy ? 'Deleting…' : 'Delete product'}</button></div>
  </div>;
}

export default function ProductsManagementPage({ service }) {
  const products = useApiResource(useCallback(signal => service.getProducts({ signal }), [service]));
  const categories = useApiResource(useCallback(signal => service.getCategories({ signal }), [service]));
  const brands = useApiResource(useCallback(signal => service.getBrands({ signal }), [service]));
  const [filters, setFilters] = useState({ search: '', brand: '', stock: '' });
  const [dialog, setDialog] = useState(null), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [uncertainSnapshot, setUncertainSnapshot] = useState(null);
  const uncertain = Boolean(uncertainSnapshot && (products.loading || products.error || products.data === uncertainSnapshot.data));
  const filtered = filterManagedProducts(products.data || [], filters);
  const close = () => { if (!busy) setDialog(null); };
  const success = (text, productId) => { setDialog(productId ? { mode: 'details', id: productId } : null); setMessage(text); products.retry(); };
  const reload = () => { setMessage(''); products.retry(); };
  const updateFilter = event => { const { name, value } = event.target; setFilters(current => ({ ...current, [name]: value })); };
  const callbacks = { service, categories, brands, onCancel: close, onSuccess: success, onBusyChange: setBusy, onUncertain: () => setUncertainSnapshot({ data: products.data }) };
  const disabled = uncertain || products.loading || Boolean(products.error);
  return <div className="products-management">
    <div className="products-page-heading"><div><span className="dashboard-eyebrow">Catalog workspace</span><h1>Products Management</h1>
      <p>Manage product information, pricing, stock and images.</p></div>
      <div className="products-heading-actions"><button className="products-button secondary" onClick={reload} disabled={busy || products.loading}><RefreshCw size={16} />Reload catalog</button>
        <button className="products-button" disabled={uncertain} onClick={() => setDialog({ mode: 'create' })}><Plus size={17} />Add Product</button></div></div>
    {message && <p className="products-feedback" role="status">{message}</p>}
    {uncertain && <p className="products-error" role="alert">A request has an uncertain outcome. Reload the catalog before making further changes.</p>}
    <section className="products-panel" aria-label="Product catalog">
      <div className="products-filter-bar">
        <label htmlFor="managed-search">Product name<input id="managed-search" name="search" type="search" value={filters.search} onChange={updateFilter} placeholder="Search products" /></label>
        <label htmlFor="managed-brand">Brand<select id="managed-brand" name="brand" value={filters.brand} onChange={updateFilter}><option value="">All brands</option><option value="none">No brand</option>
          {(brands.data || []).map(brand => <option value={brand.id} key={brand.id}>{brand.name}</option>)}
          {[...new Set((products.data || []).map(product => product.brandId).filter(id => id !== null && !(brands.data || []).some(brand => brand.id === id)))].map(id => <option value={id} key={id}>Brand #{id}</option>)}</select></label>
        <label htmlFor="managed-stock">Stock<select id="managed-stock" name="stock" value={filters.stock} onChange={updateFilter}><option value="">All stock</option><option value="in">In Stock</option><option value="out">Out of Stock</option></select></label>
      </div>
      <p className="products-note">Client-side filtering over the complete catalog returned by the API. Category is not included in product responses.</p>
      {brands.error && <p className="products-note">Brand names are unavailable. Product IDs and stock remain usable. <button type="button" onClick={brands.retry}>Retry brand names</button></p>}
      {products.loading ? <div className="products-loading" role="status" aria-label="Loading products">{Array.from({ length: 5 }, (_, index) => <span key={index} />)}</div> : products.error ? <ResourceError resource={products} label="products" /> : <>
        <p className="products-count" role="status">{filtered.length} of {products.data.length} products</p>
        {!products.data.length ? <div className="products-empty"><h2>No products yet</h2><p>Add your first product to start building the catalog.</p><button className="products-button" disabled={uncertain} onClick={() => setDialog({ mode: 'create' })}>Add Product</button></div> : !filtered.length ? <p className="products-empty">No products match these filters.</p> :
          <div className="products-table-scroll" role="region" aria-label="Products table" tabIndex={0}><table className="products-table">
            <thead><tr>{['Image', 'Product', 'Category', 'Brand', 'Original price', 'Discount', 'Final price', 'Quantity', 'Availability', 'Actions'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{filtered.map(product => <tr key={product.id}>
              <td><ProductImage product={product} compact width={52} height={52} /></td><th scope="row">{product.name}<small>#{product.id}</small></th>
              <td><span className="products-note">Not provided by API</span></td><td>{brands.data?.find(brand => brand.id === product.brandId)?.name || (product.brandId === null ? 'No brand' : `Brand #${product.brandId}`)}</td>
              <td>{money(product.originalPrice)}</td><td>{product.discountPercent}%</td><td><strong>{money(product.price)}</strong></td><td>{product.stockQuantity}</td>
              <td><span className={`products-stock${product.stock ? '' : ' out'}`}>{product.stock ? 'In Stock' : 'Out of Stock'}</span></td>
              <td><div className="products-row-actions"><button className="products-icon-button" aria-label={`View ${product.name}`} onClick={() => setDialog({ mode: 'details', id: product.id })}><Eye size={17} /></button>
                <button className="products-icon-button" disabled={disabled} aria-label={`Edit ${product.name}`} onClick={() => setDialog({ mode: 'edit', id: product.id })}><Pencil size={17} /></button>
                <button className="products-icon-button" disabled={disabled} aria-label={`Add images to ${product.name}`} onClick={() => setDialog({ mode: 'images', id: product.id })}><Images size={17} /></button>
                <button className="products-icon-button" disabled={disabled} aria-label={`Delete ${product.name}`} onClick={() => setDialog({ mode: 'delete', product })}><Trash2 size={17} /></button></div></td>
            </tr>)}</tbody></table></div>}
      </>}
    </section>
    {dialog && <ProductManagementDialog busy={busy} onClose={close}
      title={{ create: 'Add Product', edit: 'Edit product', images: 'Add product images', details: 'Product details', delete: 'Delete product' }[dialog.mode]}
      description={dialog.mode === 'delete' ? 'Confirm product deletion.' : 'Product information from the ElectronicGames catalog.'}>
      {dialog.mode === 'create' ? <ProductManagementForm {...callbacks} /> : dialog.mode === 'delete' ? <DeleteProduct product={dialog.product} {...callbacks} /> :
        <LoadedProduct key={`${dialog.mode}-${dialog.id}`} id={dialog.id} mode={dialog.mode} {...callbacks} />}
    </ProductManagementDialog>}
  </div>;
}
