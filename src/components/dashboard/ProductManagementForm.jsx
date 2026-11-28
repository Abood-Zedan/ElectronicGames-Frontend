import { useEffect, useRef, useState } from 'react';
import ProductImage from '../product/ProductImage.jsx';
import ProductSubImagePicker from './ProductSubImagePicker.jsx';
import { sellingPrice } from '../../adapters/productAdapter.js';
import { money } from '../../utils/catalog.js';
import { productDraft, productErrorMessage, validateProductDraft } from '../../utils/productManagement.js';

function FilePreview({ file }) {
  const image = useRef(null);
  useEffect(() => {
    if (!window.URL.createObjectURL) return;
    const url = window.URL.createObjectURL(file);
    image.current.src = url;
    return () => window.URL.revokeObjectURL(url);
  }, [file]);
  return <img ref={image} alt={`Selected image: ${file.name}`} width="80" height="80" />;
}

export default function ProductManagementForm({ existing, service, categories, brands, onSuccess, onCancel, onBusyChange, onUncertain }) {
  const [values, setValues] = useState(() => productDraft(existing));
  const [files, setFiles] = useState({ mainImage: null, subImages: [] });
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false), controller = useRef(null), alert = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  const setValue = event => { const { name, value } = event.target; setValues(current => ({ ...current, [name]: value })); };
  const fieldError = name => errors[name] ? <span className="products-field-error" id={`error-${name}`}>{[].concat(errors[name]).join(' ')}</span> : null;
  const fieldProps = name => ({ id: `product-${name}`, name, value: values[name], onChange: setValue, 'aria-invalid': Boolean(errors[name]), 'aria-describedby': errors[name] ? `error-${name}` : undefined });
  async function chooseFiles(event) {
    const { name } = event.target;
    const selected = Array.from(event.target.files || []);
    const next = { ...files, [name]: selected[0] || null };
    setFiles(next);
    const validation = await validateProductDraft(values, { ...next, existing });
    setErrors(current => ({ ...current, [name]: validation[name] }));
  }
  async function submit(event) {
    event.preventDefault();
    if (lock.current || failure?.outcomeUnknown) return;
    lock.current = true; setBusy(true); onBusyChange(true); setFailure(null);
    controller.current = new AbortController();
    const signal = controller.current.signal;
    try {
      const validation = await validateProductDraft(values, { ...files, existing });
      if (signal.aborted) return;
      setErrors(validation);
      if (Object.keys(validation).length) { requestAnimationFrame(() => alert.current?.focus()); return; }
      if (existing) await service.updateProduct(existing, values, files, { signal });
      else await service.createProduct(values, files, { signal });
      if (!signal.aborted) onSuccess(existing ? 'Product updated successfully.' : 'Product created successfully.');
    } catch (error) {
      if (signal.aborted) return;
      setFailure(error);
      if (error.details && typeof error.details === 'object') {
        setErrors(Object.fromEntries(Object.entries(error.details).filter(([key]) => key).map(([key, value]) => [key[0].toLowerCase() + key.slice(1), value])));
      }
      if (error.outcomeUnknown) onUncertain();
      requestAnimationFrame(() => alert.current?.focus());
    } finally {
      lock.current = false;
      if (!signal.aborted) { setBusy(false); onBusyChange(false); }
    }
  }
  let preview = null;
  try { if (values.price !== '' && values.discount !== '') preview = money(sellingPrice(Number(values.price), Number(values.discount))); } catch { /* Invalid inputs have field errors on submission. */ }
  const categoryOptions = categories.data || [], brandOptions = brands.data || [];
  const currentBrand = existing?.brandId != null && !brandOptions.some(item => item.id === existing.brandId);
  return <form className="products-form" onSubmit={submit} noValidate aria-busy={busy}>
    {(failure || Object.values(errors).some(Boolean)) && <div className="products-error" role="alert" ref={alert} tabIndex={-1}>
      <p>{failure ? productErrorMessage(failure) : 'Please correct the highlighted fields.'}</p>
      {failure?.details && typeof failure.details === 'object' && <ul>{Object.entries(failure.details).map(([key, value]) =>
        <li key={key}>{key ? `${key}: ` : ''}{[].concat(value).filter(item => typeof item === 'string').join(' ')}</li>)}</ul>}
      {failure?.code && <small>Error: {failure.code}</small>}
    </div>}
    <fieldset disabled={busy || failure?.outcomeUnknown}>
      <legend className="sr-only">Product information</legend>
      <div className="products-form-grid">
        <label className="products-full" htmlFor="product-name">Product name<input {...fieldProps('name')} autoComplete="off" required />{fieldError('name')}</label>
        <label className="products-full" htmlFor="product-description">Description<textarea {...fieldProps('description')} rows="3" required />{fieldError('description')}</label>
        <label htmlFor="product-price">Original price (ILS)<input {...fieldProps('price')} inputMode="decimal" required />{fieldError('price')}</label>
        <label htmlFor="product-discount">Discount (%)<input {...fieldProps('discount')} inputMode="decimal" required />{fieldError('discount')}</label>
        <label htmlFor="product-quantity">Quantity<input {...fieldProps('quantity')} inputMode="numeric" required />{fieldError('quantity')}</label>
        <label htmlFor="product-condition">Condition<select {...fieldProps('condition')}>
          {existing && values.condition === '' && <option value="">Keep current condition</option>}
          <option value="1">New</option><option value="2">Used</option></select>{fieldError('condition')}</label>
        <label htmlFor="product-categoryId">Category<select {...fieldProps('categoryId')} disabled={categories.loading || Boolean(categories.error)} required={!existing}>
          <option value="">{existing ? 'Keep current category (not returned by API)' : 'Select a category'}</option>
          {categoryOptions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>{fieldError('categoryId')}
          {categories.loading ? <small>Loading categories…</small> : categories.error ? <span className="products-field-error">Categories could not load. <button type="button" onClick={categories.retry}>Retry categories</button></span> : !categoryOptions.length && <small>No categories are available.</small>}</label>
        <label htmlFor="product-brandId">Brand (optional)<select {...fieldProps('brandId')} disabled={brands.loading || Boolean(brands.error)}>
          <option value="">No brand</option>
          {currentBrand && <option value={existing.brandId}>Keep brand #{existing.brandId}</option>}
          {brandOptions.filter(item => item.isActive || item.id === existing?.brandId).map(item => <option key={item.id} value={item.id} disabled={!item.isActive}>{item.name}{item.isActive ? '' : ' (inactive; unchanged)'}</option>)}</select>{fieldError('brandId')}
          {brands.loading ? <small>Loading brands…</small> : brands.error && <span className="products-field-error">Brands could not load. <button type="button" onClick={brands.retry}>Retry brands</button></span>}</label>
        <p className="products-note products-full">{preview ? `Final price: ${preview}` : 'Enter a valid price and discount to preview the final price.'}</p>
        <label className="products-full" htmlFor="product-mainImage">{existing ? 'Replace main image (optional)' : 'Main image'}<input id="product-mainImage" name="mainImage" type="file" accept=".png,.jpg,.jpeg,.webp" onChange={chooseFiles} aria-invalid={Boolean(errors.mainImage)} aria-describedby="product-image-help" />{fieldError('mainImage')}</label>
        {!existing && <ProductSubImagePicker files={files.subImages} error={errors.subImages} onChange={update => { setFiles(current => ({ ...current, subImages: update(current.subImages) })); setErrors(current => ({ ...current, subImages: null })); }} />}
        <p id="product-image-help" className="products-note products-full">PNG, JPEG or WebP, up to 5 MiB per image. {existing ? 'Use the separate Add images action to upload additional images. Saved images are preserved.' : 'Initial gallery images are saved with the new product.'}</p>
        <div className="products-image-gallery products-full">
          {existing && <ProductImage product={existing} width={80} height={80} compact />}
          {files.mainImage && !errors.mainImage && <FilePreview file={files.mainImage} />}
        </div>
      </div>
    </fieldset>
    <div className="products-form-actions"><button type="button" className="products-button secondary" disabled={busy} onClick={onCancel}>Cancel</button>
      <button type="submit" className="products-button" disabled={busy || failure?.outcomeUnknown || (!existing && (categories.loading || Boolean(categories.error) || !categoryOptions.length))}>
        {busy ? 'Saving product…' : existing ? 'Save changes' : 'Create product'}</button></div>
  </form>;
}
