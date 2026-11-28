import { useCallback, useState } from 'react';
import { Eye, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import useApiResource from '../../hooks/useApiResource.js';
import Modal from '../../components/ui/Modal.jsx';
import ManagedCategoryIcon from '../../components/dashboard/ManagedCategoryIcon.jsx';
import CategoryManagementForm from '../../components/dashboard/CategoryManagementForm.jsx';
import { categoryErrorMessage } from '../../utils/categoryManagement.js';
import '../../styles/dashboard/categories.css';

function CategoryResourceError({ resource }) {
  return <div className="categories-error" role="alert"><p>{categoryErrorMessage(resource.error)}</p><button className="categories-button secondary" onClick={resource.retry}>Retry categories</button></div>;
}

function LoadedCategory({ id, mode, service, ...callbacks }) {
  const resource = useApiResource(useCallback(signal => service.getCategory(id,{ signal }),[service,id]));
  if (resource.loading) return <div className="categories-loading" role="status" aria-label="Loading category details"><span /><span /></div>;
  if (resource.error) return <CategoryResourceError resource={resource} />;
  if (mode === 'edit') return <CategoryManagementForm existing={resource.data} service={service} {...callbacks} />;
  return <div className="managed-category-details"><ManagedCategoryIcon category={resource.data} size={100} /><h3>{resource.data.name}</h3><p>Category #{resource.data.id}</p></div>;
}

export default function CategoriesManagementPage({ service }) {
  const resource = useApiResource(useCallback(signal => service.getCategories({ signal }),[service]));
  const [search,setSearch] = useState(''), [dialog,setDialog] = useState(null), [busy,setBusy] = useState(false), [message,setMessage] = useState(''), [uncertainSnapshot,setUncertainSnapshot] = useState(null);
  const uncertain = Boolean(uncertainSnapshot && (resource.loading || resource.error || resource.data === uncertainSnapshot.data));
  const filtered = (resource.data || []).filter(category => category.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const close = () => { if (!busy) setDialog(null); };
  const success = text => { setDialog(null); setMessage(text); resource.retry(); };
  const callbacks = { onSuccess:success,onCancel:close,onBusyChange:setBusy,onUncertain:() => setUncertainSnapshot({ data:resource.data }) };
  return <div className="categories-management">
    <div className="categories-page-heading"><div><span className="dashboard-eyebrow">Catalog workspace</span><h1>Categories Management</h1><p>Organize your catalog with category names and icons.</p></div>
      <div className="categories-heading-actions"><button className="categories-button secondary" disabled={busy || resource.loading} onClick={() => { setMessage(''); resource.retry(); }}><RefreshCw size={16} />Reload categories</button>
        <button className="categories-button" disabled={uncertain} onClick={() => setDialog({ mode:'create' })}><Plus size={17} />Add Category</button></div></div>
    {message && <p className="categories-feedback" role="status">{message}</p>}
    {uncertain && <p className="categories-error" role="alert">A request has an uncertain outcome. Reload categories before making further changes.</p>}
    <section className="categories-panel" aria-label="Category catalog">
      <label className="categories-search" htmlFor="category-search">Category name<input id="category-search" type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search categories" /></label>
      <p className="categories-note">Client-side search across the complete category list.</p>
      <p className="categories-policy" id="category-delete-policy">Category deletion is disabled: the existing delete operation can also delete associated products and remove brand-category links.</p>
      {resource.loading ? <div className="categories-loading" role="status" aria-label="Loading categories">{Array.from({ length:4 },(_,index) => <span key={index} />)}</div> : resource.error ? <CategoryResourceError resource={resource} /> : <>
        <p className="categories-count" role="status">{filtered.length} of {resource.data.length} categories</p>
        {!resource.data.length ? <div className="categories-empty"><h2>No categories yet</h2><p>Add a category to begin organizing your catalog.</p><button className="categories-button" disabled={uncertain} onClick={() => setDialog({ mode:'create' })}>Add Category</button></div> : !filtered.length ? <p className="categories-empty">No categories match your search.</p> :
          <div className="categories-table-scroll" role="region" aria-label="Categories table" tabIndex={0}><table className="categories-table"><thead><tr><th scope="col">Icon</th><th scope="col">Category</th><th scope="col">Actions</th></tr></thead>
            <tbody>{filtered.map(category => <tr key={category.id}><td><ManagedCategoryIcon category={category} /></td><th scope="row">{category.name}<small>#{category.id}</small></th><td><div className="categories-row-actions">
              <button className="categories-icon-button" aria-label={`View ${category.name}`} onClick={() => setDialog({ mode:'details',id:category.id })}><Eye size={17} /></button>
              <button className="categories-icon-button" disabled={uncertain} aria-label={`Edit ${category.name}`} onClick={() => setDialog({ mode:'edit',id:category.id })}><Pencil size={17} /></button>
              <button className="categories-icon-button" disabled aria-label={`Delete ${category.name} unavailable`} aria-describedby="category-delete-policy"><Trash2 size={17} /></button>
            </div></td></tr>)}</tbody></table></div>}
      </>}
    </section>
    <Modal open={Boolean(dialog)} onOpenChange={open => { if (!open) close(); }} title={dialog?.mode === 'create' ? 'Add Category' : dialog?.mode === 'edit' ? 'Edit category' : 'Category details'} description="View or manage category names and icons.">
      {dialog && (dialog.mode === 'create' ? <CategoryManagementForm service={service} {...callbacks} /> : <LoadedCategory id={dialog.id} mode={dialog.mode} service={service} {...callbacks} />)}
    </Modal>
  </div>;
}
