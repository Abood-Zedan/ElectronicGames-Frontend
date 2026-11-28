import { useEffect, useRef, useState } from 'react';
import ProductImage from '../product/ProductImage.jsx';
import BundleComponentSelector from './BundleComponentSelector.jsx';
import { bundleDraft, bundleManagementError } from '../../utils/bundleManagement.js';

function Preview({ file }) {
  const image = useRef(null);
  useEffect(() => { if (!window.URL.createObjectURL) return; const url = window.URL.createObjectURL(file); image.current.src = url; return () => window.URL.revokeObjectURL(url); }, [file]);
  return <img ref={image} width="84" height="84" alt={`Selected image: ${file.name}`} />;
}
export default function BundleManagementForm({ existing, service, products, categories, onSuccess, onCancel, onBusyChange, onUncertain }) {
  const [values, setValues] = useState(() => bundleDraft(existing)), [image, setImage] = useState(null), [subImages, setSubImages] = useState([]), [removeImage, setRemoveImage] = useState(false);
  const [busy, setBusy] = useState(false), [failure, setFailure] = useState(null), [errors, setErrors] = useState({});
  const lock = useRef(false), controller = useRef(null);
  const imageInput = useRef(null), subImagesInput = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  const change = event => { const { name, value, checked, type } = event.target; setValues(current => ({ ...current, [name]: type === 'checkbox' ? checked : value })); };
  const fieldError = name => errors[name] && <span className="bundle-management-field-error" id={`bundle-${name}-error`}>{[].concat(errors[name]).join(' ')}</span>;
  const props = name => ({ name, value: values[name], onChange: change, 'aria-invalid': Boolean(errors[name]), 'aria-describedby': errors[name] ? `bundle-${name}-error` : undefined });
  async function submit(event) {
    event.preventDefault(); if (lock.current || failure?.outcomeUnknown || failure?.code === 'BUNDLE_CONFLICT') return;
    lock.current = true; setBusy(true); onBusyChange(true); setFailure(null); setErrors({}); controller.current = new AbortController(); const signal = controller.current.signal;
    try {
      const options = { image, subImages, removeImage, products: products.data, categories: categories.data };
      const result = existing ? await service.updateBundle(existing, values, options, { signal }) : await service.createBundle(values, options, { signal });
      if (!signal.aborted) onSuccess(result.message || (existing ? 'Bundle updated successfully.' : 'Bundle created successfully.'), result.bundle.id);
    } catch (error) {
      if (!signal.aborted) { setFailure(error); if (error.details && typeof error.details === 'object') setErrors(Object.fromEntries(Object.entries(error.details).map(([key, value]) => [key[0]?.toLowerCase() + key.slice(1), value]))); if (error.outcomeUnknown || error.code === 'BUNDLE_CONFLICT') onUncertain(); }
    } finally { lock.current = false; if (!signal.aborted) { setBusy(false); onBusyChange(false); } }
  }
  return <form className="bundle-management-form" noValidate onSubmit={submit}>
    {failure && <div className="bundle-management-error" role="alert"><p>{bundleManagementError(failure)}</p>{failure.code && <small>Error: {failure.code}</small>}{failure.details && typeof failure.details === 'object' && <ul>{Object.entries(failure.details).map(([key, value]) => <li key={key}>{key}: {[].concat(value).filter(item => typeof item === 'string').join(' ')}</li>)}</ul>}</div>}
    <fieldset disabled={busy}><legend className="sr-only">Bundle information</legend>
      <label>Bundle name<input {...props('name')} maxLength={200} required />{fieldError('name')}</label>
      <label>Description<textarea {...props('description')} maxLength={4000} rows={3} />{fieldError('description')}</label>
      <div className="bundle-management-form-grid"><label>Bundle price (ILS)<input {...props('price')} inputMode="decimal" required />{fieldError('price')}</label>
        <label>Category<select {...props('categoryId')} disabled={categories.loading || Boolean(categories.error)}><option value="">Select a category</option>{existing && !(categories.data || []).some(category => category.id === existing.categoryId) && <option value={existing.categoryId}>{existing.categoryName} (saved category)</option>}{(categories.data || []).map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select>{fieldError('categoryId')}</label>
        <label>Display order<input {...props('displayOrder')} type="number" min="0" max="2147483647" step="1" />{fieldError('displayOrder')}</label>
        <label>Expiry date (UTC, optional)<input {...props('expiryDate')} type="datetime-local" step="1" />{fieldError('expiryDate')}</label></div>
      <p className="bundle-management-note">Category activation is not returned by the Admin category API. The server validates category eligibility. Clear an existing expiry date to remove it. There is no independent bundle discount field; saved savings are calculated by the backend.</p>
      <label className="bundle-management-checkbox"><input name="showOnHome" type="checkbox" checked={values.showOnHome} onChange={change} />Show on homepage when publicly eligible</label>
      {!existing && <label className="bundle-management-checkbox"><input name="isActive" type="checkbox" checked={values.isActive} onChange={change} />Activate on creation (backend eligibility rules apply)</label>}
      <h3>Main image</h3>{existing?.hasMainImage && <ProductImage product={existing} compact width={84} height={84} className="managed-bundle-image" />}
      <label>Upload or replace main image<input ref={imageInput} name="image" type="file" accept="image/png,image/jpeg,image/webp" onChange={event => setImage(event.target.files?.[0] || null)} />{fieldError('image')}</label>
      {image && <div className="bundle-management-previews"><Preview file={image} /><button className="bundle-management-button secondary" type="button" onClick={() => { setImage(null); imageInput.current.value = ''; }}>Discard selected main image</button></div>}
      {existing?.hasMainImage && <label className="bundle-management-checkbox"><input name="removeImage" type="checkbox" checked={removeImage} onChange={event => setRemoveImage(event.target.checked)} />Remove saved main image</label>}
      <label>Append secondary images<input ref={subImagesInput} name="subImages" type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={event => setSubImages(Array.from(event.target.files || []))} />{fieldError('subImages')}</label>
      <div className="bundle-management-previews">{subImages.map((file, i) => <Preview key={i} file={file} />)}{!!subImages.length && <button className="bundle-management-button secondary" type="button" onClick={() => { setSubImages([]); subImagesInput.current.value = ''; }}>Discard selected secondary images</button>}</div>
      <p className="bundle-management-note">PNG, JPEG or WebP, 12 bytes–5 MiB per file. Saved gallery images remain unchanged when no new files are selected. Remove saved secondary images from bundle details.</p>
    </fieldset>
    {categories.loading && <p role="status">Loading category choices…</p>}{categories.error && <div className="bundle-management-error" role="alert">Category choices could not load. An unchanged saved category can still be preserved. <button type="button" onClick={categories.retry}>Retry category choices</button></div>}
    <BundleComponentSelector {...{ values, products, existing, busy }} onChange={setValues} error={errors.items} />
    <div className="bundle-management-actions"><button className="bundle-management-button secondary" type="button" disabled={busy} onClick={onCancel}>Cancel</button><button className="bundle-management-button" type="submit" disabled={busy || failure?.outcomeUnknown || failure?.code === 'BUNDLE_CONFLICT' || !existing && (products.loading || Boolean(products.error) || categories.loading || Boolean(categories.error))}>{busy ? 'Saving bundle…' : existing ? 'Save bundle' : 'Create bundle'}</button></div>
  </form>;
}
