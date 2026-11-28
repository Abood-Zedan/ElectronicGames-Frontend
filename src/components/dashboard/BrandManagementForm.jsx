import { useEffect, useRef, useState } from 'react';
import ManagedBrandLogo from './ManagedBrandLogo.jsx';
import { brandDraft, brandErrorMessage, validateBrandDraft, validateBrandLogo } from '../../utils/brandManagement.js';

function LogoPreview({ file }) {
  const image = useRef(null);
  useEffect(() => {
    if (!window.URL.createObjectURL) return;
    const url = window.URL.createObjectURL(file); image.current.src = url;
    return () => window.URL.revokeObjectURL(url);
  },[file]);
  return <img ref={image} className="managed-brand-logo" width="96" height="96" alt={`Selected logo: ${file.name}`} />;
}

export default function BrandManagementForm({ existing,service,categories,onSuccess,onCancel,onBusyChange,onUncertain }) {
  const [values,setValues] = useState(() => brandDraft(existing));
  const [logo,setLogo] = useState(null), [errors,setErrors] = useState({}), [failure,setFailure] = useState(null);
  const [busy,setBusy] = useState(false), [checking,setChecking] = useState(false), [clearConfirmed,setClearConfirmed] = useState(false);
  const lock = useRef(false), controller = useRef(null), fileInput = useRef(null), alert = useRef(null), choice = useRef(0);
  useEffect(() => () => { controller.current?.abort(); choice.current++; },[]);
  const choices = [...new Map([...(existing?.categories || []),...(categories.data || [])].map(category => [category.id,category])).values()];
  const clearing = Boolean(existing?.categoryIds.length && !values.categoryIds.length);
  async function chooseLogo(event) {
    const file = event.target.files?.[0] || null, version = ++choice.current;
    setLogo(file); setChecking(true);
    const error = await validateBrandLogo(file);
    if (version !== choice.current) return;
    setErrors(current => ({ ...current,logo:error })); setChecking(false);
  }
  function discardLogo() {
    choice.current++; setLogo(null); setChecking(false); setErrors(current => ({ ...current,logo:null }));
    if (fileInput.current) fileInput.current.value = '';
  }
  function toggleCategory(id) {
    setValues(current => ({ ...current,categoryIds:current.categoryIds.includes(id) ? current.categoryIds.filter(value => value !== id) : [...current.categoryIds,id] }));
    setClearConfirmed(false);
  }
  async function submit(event) {
    event.preventDefault(); if (lock.current || checking || failure?.outcomeUnknown) return;
    lock.current = true; setBusy(true); onBusyChange(true); setFailure(null);
    controller.current = new AbortController(); const signal = controller.current.signal;
    try {
      const validation = await validateBrandDraft(values,{ logo,existing });
      if (clearing && !clearConfirmed) validation.categoryIds = 'Confirm removal of all category associations.';
      if (signal.aborted) return;
      setErrors(validation);
      if (Object.keys(validation).length) { requestAnimationFrame(() => alert.current?.focus()); return; }
      if (existing) await service.updateBrand(existing,values,{ logo,signal }); else await service.createBrand(values,{ logo,signal });
      if (!signal.aborted) onSuccess(existing ? 'Brand updated successfully.' : 'Brand created successfully.');
    } catch (error) {
      if (signal.aborted) return;
      setFailure(error);
      if (error.code === 'BRAND_NAME_EXISTS') setErrors({ name:error.message });
      else if (error.details && typeof error.details === 'object') setErrors(Object.fromEntries(Object.entries(error.details).filter(([key]) => key).map(([key,value]) => [key[0].toLowerCase()+key.slice(1),value])));
      if (error.outcomeUnknown) onUncertain();
      requestAnimationFrame(() => alert.current?.focus());
    } finally {
      lock.current = false;
      if (!signal.aborted) { setBusy(false); onBusyChange(false); }
    }
  }
  const fieldError = key => errors[key] && <span id={`brand-${key}-error`} className="brands-field-error">{[].concat(errors[key]).join(' ')}</span>;
  return <form className="brands-form" onSubmit={submit} noValidate aria-busy={busy}>
    {(failure || Object.values(errors).some(Boolean)) && <div className="brands-error" role="alert" ref={alert} tabIndex={-1}>
      <p>{failure ? brandErrorMessage(failure) : 'Please correct the highlighted fields.'}</p>
      {failure?.details && typeof failure.details === 'object' && <ul>{Object.entries(failure.details).map(([key,value]) => <li key={key}>{key ? `${key}: ` : ''}{[].concat(value).filter(item => typeof item === 'string').join(' ')}</li>)}</ul>}
      {failure?.code && <small>Error: {failure.code}</small>}
    </div>}
    <fieldset disabled={busy || failure?.outcomeUnknown}><legend className="sr-only">Brand information</legend>
      <label htmlFor="brand-name">Brand name<input id="brand-name" name="name" value={values.name} onChange={event => setValues(current => ({ ...current,name:event.target.value }))} maxLength={100} required aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'brand-name-error' : undefined} />{fieldError('name')}</label>
      {existing ? <p className="brands-note">Current status: {existing.isActive ? 'Active' : 'Inactive'}. Use Enable or Disable on the brand list to change visibility.</p> :
        <label className="brand-checkbox"><input type="checkbox" name="isActive" checked={values.isActive} onChange={event => setValues(current => ({ ...current,isActive:event.target.checked }))} />Active on creation</label>}
      <fieldset className="brand-category-choices" disabled={categories.loading || Boolean(categories.error)} aria-describedby="brand-category-help"><legend>Associated categories (optional)</legend>
        {choices.map(category => <label className="brand-checkbox" key={category.id}><input name="categoryIds" type="checkbox" value={category.id} checked={values.categoryIds.includes(category.id)} onChange={() => toggleCategory(category.id)} />{category.name}</label>)}
      </fieldset>
      <p id="brand-category-help" className="brands-note">Category selections replace associations only when changed. Category records and products are preserved.</p>
      {categories.loading ? <p role="status">Loading categories…</p> : categories.error ? <div className="brands-note">Categories could not load. Existing associations will be preserved. <button type="button" onClick={categories.retry}>Retry categories</button></div> : !choices.length && <p className="brands-note">No categories are available.</p>}
      {fieldError('categoryIds')}
      {clearing && <label className="brand-checkbox"><input type="checkbox" name="confirmClearCategories" checked={clearConfirmed} onChange={event => setClearConfirmed(event.target.checked)} />Confirm clearing all category associations</label>}
      {existing && <div className="brand-current-logo"><span>Current logo</span><ManagedBrandLogo brand={existing} size={80} /></div>}
      <label htmlFor="brand-logo">{existing ? 'Replace logo (optional)' : 'Logo (optional)'}<input ref={fileInput} id="brand-logo" name="logo" type="file" accept=".png,.jpg,.jpeg,.gif,.webp" onChange={chooseLogo} aria-invalid={Boolean(errors.logo)} aria-describedby={`brand-logo-help${errors.logo ? ' brand-logo-error' : ''}`} />{fieldError('logo')}</label>
      <p id="brand-logo-help" className="brands-note">PNG, JPEG, GIF or WebP, up to 2 MiB. SVG and removal of a saved logo are not supported; existing logos can be replaced.</p>
      {checking && <p role="status">Checking selected logo…</p>}
      {logo && <div className="brand-selected-logo">{!checking && !errors.logo && <LogoPreview file={logo} />}<span>{logo.name}</span><button type="button" className="brands-button secondary" onClick={discardLogo}>Discard selected logo</button></div>}
    </fieldset>
    <div className="brands-form-actions"><button type="button" className="brands-button secondary" disabled={busy} onClick={onCancel}>Cancel</button>
      <button type="submit" className="brands-button" disabled={busy || checking || failure?.outcomeUnknown}>{busy ? 'Saving brand…' : existing ? 'Save changes' : 'Create brand'}</button></div>
  </form>;
}
