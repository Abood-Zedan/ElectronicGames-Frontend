import { useEffect, useRef, useState } from 'react';
import ManagedCategoryIcon from './ManagedCategoryIcon.jsx';
import { categoryErrorMessage, validateCategoryDraft, validateCategoryIcon } from '../../utils/categoryManagement.js';

function SelectedIconPreview({ file }) {
  const image = useRef(null);
  useEffect(() => {
    if (!window.URL.createObjectURL) return;
    const url = window.URL.createObjectURL(file); image.current.src = url;
    return () => window.URL.revokeObjectURL(url);
  }, [file]);
  return <img ref={image} className="managed-category-icon" alt={`Selected icon: ${file.name}`} width="88" height="88" />;
}

export default function CategoryManagementForm({ existing, service, onSuccess, onCancel, onBusyChange, onUncertain }) {
  const [name, setName] = useState(existing?.name || '');
  const [icon, setIcon] = useState(null), [removeIcon, setRemoveIcon] = useState(false);
  const [errors, setErrors] = useState({}), [failure, setFailure] = useState(null);
  const [busy, setBusy] = useState(false), [validatingIcon, setValidatingIcon] = useState(false);
  const lock = useRef(false), controller = useRef(null), fileInput = useRef(null), alert = useRef(null), choice = useRef(0);
  useEffect(() => () => { controller.current?.abort(); choice.current++; }, []);
  const clearFile = () => { choice.current++; setIcon(null); setValidatingIcon(false); setErrors(current => ({ ...current,icon:null })); if (fileInput.current) fileInput.current.value = ''; };
  async function chooseIcon(event) {
    const file = event.target.files?.[0] || null, version = ++choice.current;
    setIcon(file); setValidatingIcon(true);
    const error = await validateCategoryIcon(file);
    if (version !== choice.current) return;
    setErrors(current => ({ ...current,icon:error })); setValidatingIcon(false);
  }
  async function submit(event) {
    event.preventDefault();
    if (lock.current || validatingIcon || failure?.outcomeUnknown) return;
    lock.current = true; setBusy(true); onBusyChange(true); setFailure(null);
    controller.current = new AbortController(); const signal = controller.current.signal;
    try {
      const validation = await validateCategoryDraft(name,{ icon,removeIcon });
      if (signal.aborted) return;
      setErrors(validation);
      if (Object.keys(validation).length) { requestAnimationFrame(() => alert.current?.focus()); return; }
      if (existing) await service.updateCategory(existing,name,{ icon,removeIcon,signal });
      else await service.createCategory(name,{ icon,signal });
      if (!signal.aborted) onSuccess(existing ? 'Category updated successfully.' : 'Category created successfully.');
    } catch (error) {
      if (signal.aborted) return;
      setFailure(error);
      if (error.details && typeof error.details === 'object') setErrors(Object.fromEntries(Object.entries(error.details).filter(([key]) => key).map(([key,value]) => [key[0].toLowerCase()+key.slice(1),value])));
      if (error.outcomeUnknown) onUncertain();
      requestAnimationFrame(() => alert.current?.focus());
    } finally {
      lock.current = false;
      if (!signal.aborted) { setBusy(false); onBusyChange(false); }
    }
  }
  return <form className="categories-form" onSubmit={submit} noValidate aria-busy={busy}>
    {(failure || Object.values(errors).some(Boolean)) && <div className="categories-error" ref={alert} role="alert" tabIndex={-1}>
      <p>{failure ? categoryErrorMessage(failure) : 'Please correct the highlighted fields.'}</p>
      {failure?.details && typeof failure.details === 'object' && <ul>{Object.entries(failure.details).map(([key,value]) => <li key={key}>{key ? `${key}: ` : ''}{[].concat(value).filter(item => typeof item === 'string').join(' ')}</li>)}</ul>}
      {failure?.code && <small>Error: {failure.code}</small>}
    </div>}
    <fieldset disabled={busy || failure?.outcomeUnknown}>
      <legend className="sr-only">Category information</legend>
      <label htmlFor="category-name">Category name<input id="category-name" name="name" value={name} onChange={event => setName(event.target.value)} required aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'category-name-error' : undefined} />
        {errors.name && <span id="category-name-error" className="categories-field-error">{[].concat(errors.name).join(' ')}</span>}</label>
      {existing && <div className="category-current-icon"><span>Current icon</span><ManagedCategoryIcon category={existing} size={72} /></div>}
      {existing && <label className="category-remove-option"><input type="checkbox" name="removeIcon" checked={removeIcon} onChange={event => { setRemoveIcon(event.target.checked); if (event.target.checked) clearFile(); }} />Remove saved icon</label>}
      <label htmlFor="category-icon">{existing ? 'Replace icon (optional)' : 'Icon (optional)'}<input ref={fileInput} id="category-icon" name="icon" type="file" accept=".png,.jpg,.jpeg,.webp,.svg" disabled={removeIcon} onChange={chooseIcon} aria-invalid={Boolean(errors.icon)} aria-describedby={`category-icon-help${errors.icon ? ' category-icon-error' : ''}`} />
        {errors.icon && <span id="category-icon-error" className="categories-field-error">{[].concat(errors.icon).join(' ')}</span>}</label>
      <p id="category-icon-help" className="categories-note">PNG, JPG/JPEG, WebP or a safe static SVG, up to 2 MiB. SVGs must use static shapes without CSS, scripts or external resources.</p>
      {validatingIcon && <p role="status">Checking selected icon…</p>}
      {icon && <div className="category-selected-icon">{!validatingIcon && !errors.icon && <SelectedIconPreview file={icon} />}<span>{icon.name}</span><button type="button" className="categories-button secondary" onClick={clearFile}>Discard selected icon</button></div>}
      {removeIcon && <p className="categories-note">The saved icon will be removed only after you save these changes.</p>}
    </fieldset>
    <div className="categories-form-actions"><button type="button" className="categories-button secondary" disabled={busy} onClick={onCancel}>Cancel</button>
      <button type="submit" className="categories-button" disabled={busy || validatingIcon || failure?.outcomeUnknown}>{busy ? 'Saving category…' : existing ? 'Save changes' : 'Create category'}</button></div>
  </form>;
}
