import { useEffect, useRef, useState } from 'react';
import BannerPreview from './BannerPreview.jsx';
import { bannerDraft, bannerPositions, bannerErrorMessage, bannerNeedsReload, validateBannerImage } from '../../utils/bannerManagement.js';

export default function BannerManagementForm({ existing, service, onSuccess, onCancel, onBusyChange, onUncertain }) {
  const [values, setValues] = useState(() => bannerDraft(existing)), [files, setFiles] = useState({ image: null, mobileImage: null }), [checking, setChecking] = useState({}), [errors, setErrors] = useState({});
  const [removeMobileImage, setRemoveMobileImage] = useState(false), [busy, setBusy] = useState(false), [failure, setFailure] = useState(null);
  const lock = useRef(false), controller = useRef(null), inputs = useRef({}), versions = useRef({}), alert = useRef(null);
  useEffect(() => () => { controller.current?.abort(); versions.current = {}; }, []);
  const change = (field, value) => setValues(current => ({ ...current, [field]: value }));
  function discard(field) { versions.current[field] = (versions.current[field] || 0) + 1; setFiles(current => ({ ...current, [field]: null })); setChecking(current => ({ ...current, [field]: false })); setErrors(current => ({ ...current, [field]: null })); if (inputs.current[field]) inputs.current[field].value = ''; }
  async function choose(field, file) {
    const version = (versions.current[field] || 0) + 1; versions.current[field] = version;
    setFiles(current => ({ ...current, [field]: null })); setChecking(current => ({ ...current, [field]: true }));
    const error = await validateBannerImage(file); if (versions.current[field] !== version) return;
    setErrors(current => ({ ...current, [field]: error })); setChecking(current => ({ ...current, [field]: false }));
    if (!error) setFiles(current => ({ ...current, [field]: file }));
  }
  const blocked = bannerNeedsReload(failure), validating = Object.values(checking).some(Boolean);
  async function submit(event) {
    event.preventDefault(); if (lock.current || blocked || validating || errors.image || errors.mobileImage) return;
    lock.current = true; setBusy(true); onBusyChange(true); setFailure(null); controller.current = new AbortController(); const signal = controller.current.signal;
    try {
      const options = { ...files, removeMobileImage };
      const saved = existing ? await service.updateBanner(existing, values, options, { signal }) : await service.createBanner(values, options, { signal });
      if (!signal.aborted) onSuccess(saved, existing ? 'Banner updated successfully.' : 'Banner created successfully.');
    } catch (error) {
      if (signal.aborted) return; setFailure(error); setErrors(error.details && typeof error.details === 'object' ? Object.fromEntries(Object.entries(error.details).map(([key, value]) => [key[0]?.toLowerCase() + key.slice(1), value])) : {});
      if (bannerNeedsReload(error)) onUncertain(); requestAnimationFrame(() => alert.current?.focus());
    } finally { lock.current = false; if (!signal.aborted) { setBusy(false); onBusyChange(false); } }
  }
  return <form className="banner-management-form" onSubmit={submit} noValidate aria-busy={busy}>
    {(failure || Object.values(errors).some(Boolean)) && <div className="banner-management-error" ref={alert} role="alert" tabIndex={-1}><p>{failure ? bannerErrorMessage(failure) : 'Please correct the highlighted fields.'}</p>{failure?.details && <ul>{Object.entries(failure.details).map(([key, value]) => <li key={key}>{key}: {[].concat(value).filter(item => typeof item === 'string').join(' ')}</li>)}</ul>}{failure?.code && <small>{failure.code}</small>}</div>}
    <fieldset disabled={busy || blocked}><legend className="sr-only">Banner information</legend>
      {['title','subtitle','buttonText','buttonLink'].map((field, index) => <label key={field} htmlFor={`banner-${field}`}>{['Title (optional)','Subtitle (optional)','CTA text (optional)','CTA URL (optional)'][index]}{field === 'subtitle' ? <textarea id={`banner-${field}`} name={field} value={values[field]} onChange={event => change(field, event.target.value)} maxLength={500} /> : <input id={`banner-${field}`} name={field} value={values[field]} onChange={event => change(field, event.target.value)} maxLength={[150,500,80,2048][index]} aria-invalid={Boolean(errors[field])} />}{errors[field] && <span className="banner-field-error">{[].concat(errors[field]).join(' ')}</span>}</label>)}
      <p className="banner-management-note">CTA links accept a local /path or HTTPS hostname approved by the backend. A CTA appears only when both text and link are provided.</p>
      <div className="banner-form-row"><label htmlFor="banner-position">Content position<select id="banner-position" name="contentPosition" value={values.contentPosition} onChange={event => change('contentPosition', event.target.value)}>{bannerPositions.map(position => <option key={position}>{position}</option>)}</select></label>
        <label htmlFor="banner-order">Display order<input id="banner-order" name="displayOrder" type="number" min="0" max="1000000" step="1" value={values.displayOrder} onChange={event => change('displayOrder', event.target.value)} aria-invalid={Boolean(errors.displayOrder)} />{errors.displayOrder && <span className="banner-field-error">{[].concat(errors.displayOrder).join(' ')}</span>}</label></div>
      <p className="banner-management-note">Ascending order, then banner ID. Equal order values are allowed; saving does not reorder other banners.</p>
      {existing ? <p className="banner-management-note">Saved status: {existing.isActive ? 'Active' : 'Inactive'}. Use the confirmed Enable/Disable action in the banner list to change public visibility.</p> : <label className="banner-checkbox"><input type="checkbox" name="isActive" checked={values.isActive} onChange={event => change('isActive', event.target.checked)} />Active — visible in the public Hero</label>}
      {['image','mobileImage'].map((field, index) => <div key={field}><label htmlFor={`banner-${field}`}>{index ? 'Mobile image (optional)' : existing ? 'Replace desktop image (optional)' : 'Desktop image (required)'}<input id={`banner-${field}`} ref={node => { inputs.current[field] = node; }} name={field} type="file" accept=".png,.jpg,.jpeg,.webp" disabled={field === 'mobileImage' && removeMobileImage} onChange={event => choose(field, event.target.files?.[0] || null)} aria-invalid={Boolean(errors[field])} />{errors[field] && <span className="banner-field-error">{[].concat(errors[field]).join(' ')}</span>}</label>{checking[field] && <p role="status">Checking image…</p>}{(files[field] || errors[field]) && <p className="banner-management-note">{files[field]?.name} <button type="button" className="banner-management-button secondary" onClick={() => discard(field)}>Discard selected {index ? 'mobile' : 'desktop'} image</button></p>}</div>)}
      <p className="banner-management-note">PNG, JPG/JPEG or WebP, up to 5 MiB per file (backend default). The server enforces its configured limit. Unchanged images are preserved. Keep editable text and buttons separate from the artwork.</p>
      {existing?.mobileImage && <label className="banner-checkbox"><input type="checkbox" name="removeMobileImage" checked={removeMobileImage} onChange={event => { setRemoveMobileImage(event.target.checked); if (event.target.checked) discard('mobileImage'); }} />Remove saved mobile image when changes are saved</label>}
    </fieldset>
    <BannerPreview banner={{ ...existing, ...values }} image={files.image} mobileImage={files.mobileImage} removeMobileImage={removeMobileImage} draft />
    <div className="banner-form-actions"><button type="button" className="banner-management-button secondary" disabled={busy} onClick={onCancel}>Cancel</button><button type="submit" className="banner-management-button" disabled={busy || validating || blocked || Boolean(errors.image || errors.mobileImage)}>{busy ? 'Saving banner…' : existing ? 'Save changes' : 'Create banner'}</button></div>
  </form>;
}
