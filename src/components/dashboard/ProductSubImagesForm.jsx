import { useEffect, useRef, useState } from 'react';
import ProductImage from '../product/ProductImage.jsx';
import ProductSubImagePicker from './ProductSubImagePicker.jsx';
import { productErrorMessage } from '../../utils/productManagement.js';

export default function ProductSubImagesForm({ existing, service, onSuccess, onCancel, onBusyChange, onUncertain }) {
  const [files, setFiles] = useState([]), [busy, setBusy] = useState(false), [failure, setFailure] = useState(null);
  const lock = useRef(false), controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function submit(event) {
    event.preventDefault(); if (lock.current || failure?.outcomeUnknown) return;
    lock.current = true; setBusy(true); onBusyChange(true); setFailure(null); controller.current = new AbortController(); const signal = controller.current.signal;
    try {
      await service.addSubImages(existing.id, files, { signal });
      if (!signal.aborted) onSuccess('Additional images uploaded successfully.', existing.id);
    } catch (error) { if (!signal.aborted) { setFailure(error); if (error.outcomeUnknown) onUncertain(); } }
    finally { lock.current = false; if (!signal.aborted) { setBusy(false); onBusyChange(false); } }
  }
  return <form className="products-form products-sub-images-form" onSubmit={submit} noValidate aria-busy={busy}>
    <p>Additional images for <strong>{existing.name}</strong>. Product fields and the main image are unchanged.</p>
    <p className="products-note">Saved images can be viewed here. Deletion is unavailable because the product API does not expose image IDs.</p>
    <div className="products-image-gallery">{existing.subImages.map((image, index) => <ProductImage key={image} product={{ name: `${existing.name} saved image ${index + 1}`, image }} width={80} height={80} compact />)}</div>
    {failure && <div className="products-error" role="alert"><p>{productErrorMessage(failure)}</p>{failure.code && <small>{failure.code}</small>}</div>}
    <fieldset disabled={busy || failure?.outcomeUnknown}><legend className="sr-only">Additional product images</legend><ProductSubImagePicker files={files} onChange={setFiles} /></fieldset>
    <div className="products-form-actions"><button className="products-button secondary" type="button" disabled={busy} onClick={onCancel}>Cancel</button><button className="products-button" type="submit" disabled={busy || failure?.outcomeUnknown}>{busy ? 'Uploading images…' : 'Upload additional images'}</button></div>
  </form>;
}
