import { useCallback, useState } from 'react';
import { Eye, Pencil, Plus, Power, RefreshCw, Trash2 } from 'lucide-react';
import useApiResource from '../../hooks/useApiResource.js';
import Modal from '../../components/ui/Modal.jsx';
import ManagedBrandLogo from '../../components/dashboard/ManagedBrandLogo.jsx';
import BrandManagementForm from '../../components/dashboard/BrandManagementForm.jsx';
import BrandActivationConfirmation from '../../components/dashboard/BrandActivationConfirmation.jsx';
import { brandErrorMessage, filterManagedBrands } from '../../utils/brandManagement.js';
import '../../styles/dashboard/brands.css';

function BrandResourceError({ resource,label = 'brands' }) {
  return <div className="brands-error" role="alert"><p>{brandErrorMessage(resource.error)}</p><button className="brands-button secondary" onClick={resource.retry}>Retry {label}</button></div>;
}
function LoadedBrand({ id,mode,service,categories,...callbacks }) {
  const resource = useApiResource(useCallback(signal => service.getBrand(id,{ signal }),[service,id]));
  if (resource.loading) return <div className="brands-loading" role="status" aria-label="Loading brand details"><span /><span /></div>;
  if (resource.error) return <BrandResourceError resource={resource} label="brand details" />;
  const brand = resource.data;
  return mode === 'edit' ? <BrandManagementForm existing={brand} {...{ service,categories,...callbacks }} /> :
    <div className="managed-brand-details"><ManagedBrandLogo brand={brand} size={120} /><h3>{brand.name}</h3><span className={`brands-status${brand.isActive ? '' : ' inactive'}`}>{brand.isActive ? 'Active' : 'Inactive'}</span>
      <h4>Associated categories</h4>{brand.categories.length ? <ul>{brand.categories.map(category => <li key={category.id}>{category.name}</li>)}</ul> : <p>No associated categories.</p>}</div>;
}

export default function BrandsManagementPage({ service,categoryService }) {
  const resource = useApiResource(useCallback(signal => service.getBrands({ signal }),[service]));
  const categories = useApiResource(useCallback(signal => categoryService.getCategories({ signal }),[categoryService]));
  const [filters,setFilters] = useState({ search:'',status:'',category:'' }), [dialog,setDialog] = useState(null);
  const [busy,setBusy] = useState(false), [message,setMessage] = useState(''), [uncertainSnapshot,setUncertainSnapshot] = useState(null);
  const uncertain = Boolean(uncertainSnapshot && (resource.loading || resource.error || resource.data === uncertainSnapshot.data));
  const filtered = filterManagedBrands(resource.data || [],filters);
  const categoryNames = new Map((categories.data || []).map(category => [category.id,category.name]));
  const categoryIds = [...new Set([...(categories.data || []).map(category => category.id),...(resource.data || []).flatMap(brand => brand.categoryIds)])];
  const updateFilter = event => { const { name,value } = event.target; setFilters(current => ({ ...current,[name]:value })); };
  const close = () => { if (!busy) setDialog(null); };
  const success = text => { setDialog(null); setMessage(text); resource.retry(); };
  const callbacks = { service,onSuccess:success,onCancel:close,onBusyChange:setBusy,onUncertain:() => setUncertainSnapshot({ data:resource.data }) };
  return <div className="brands-management">
    <div className="brands-page-heading"><div><span className="dashboard-eyebrow">Catalog workspace</span><h1>Brands Management</h1><p>Manage brand identities, visibility and category associations.</p></div>
      <div className="brands-heading-actions"><button className="brands-button secondary" disabled={busy || resource.loading} onClick={() => { setMessage(''); resource.retry(); }}><RefreshCw size={16} />Reload brands</button>
        <button className="brands-button" disabled={uncertain || resource.loading} onClick={() => setDialog({ mode:'create' })}><Plus size={17} />Add Brand</button></div></div>
    {message && <p className="brands-feedback" role="status">{message}</p>}
    {uncertain && <p className="brands-error" role="alert">A request has an uncertain outcome. Reload brands before making further changes.</p>}
    <section className="brands-panel" aria-label="Brand catalog">
      <div className="brands-filters"><label htmlFor="brand-search">Brand name<input id="brand-search" type="search" name="search" value={filters.search} onChange={updateFilter} placeholder="Search brands" /></label>
        <label htmlFor="brand-status">Status<select id="brand-status" name="status" value={filters.status} onChange={updateFilter}><option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
        <label htmlFor="brand-category-filter">Category<select id="brand-category-filter" name="category" value={filters.category} onChange={updateFilter}><option value="">All categories</option>{categoryIds.map(id => <option key={id} value={id}>{categoryNames.get(id) || `Category #${id}`}</option>)}</select></label></div>
      <p className="brands-note">Client-side filtering across the complete brand list.</p>
      {categories.error && <p className="brands-note">Category names could not load. Associations remain visible by ID. <button onClick={categories.retry}>Retry categories</button></p>}
      <p className="brands-policy" id="brand-delete-policy">Brand deletion is disabled because it would clear product brand IDs and remove category associations.</p>
      {resource.loading ? <div className="brands-loading" role="status" aria-label="Loading brands">{Array.from({ length:4 },(_,index) => <span key={index} />)}</div> : resource.error ? <BrandResourceError resource={resource} /> : <>
        <p className="brands-count" role="status">{filtered.length} of {resource.data.length} brands</p>
        {!resource.data.length ? <div className="brands-empty"><h2>No brands yet</h2><p>Add a brand to begin organizing your catalog.</p><button className="brands-button" disabled={uncertain} onClick={() => setDialog({ mode:'create' })}>Add Brand</button></div> : !filtered.length ? <p className="brands-empty">No brands match these filters.</p> :
          <div className="brands-table-scroll" role="region" aria-label="Brands table" tabIndex={0}><table className="brands-table"><thead><tr>{['Logo','Brand','Status','Categories','Actions'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{filtered.map(brand => <tr key={brand.id}><td><ManagedBrandLogo brand={brand} /></td><th scope="row">{brand.name}<small>#{brand.id}</small></th><td><span className={`brands-status${brand.isActive ? '' : ' inactive'}`}>{brand.isActive ? 'Active' : 'Inactive'}</span></td>
              <td>{brand.categoryIds.length ? brand.categoryIds.map(id => categoryNames.get(id) || `Category #${id}`).join(', ') : 'No associated categories'}</td>
              <td><div className="brands-row-actions"><button className="brands-icon-button" aria-label={`View ${brand.name}`} onClick={() => setDialog({ mode:'details',id:brand.id })}><Eye size={17} /></button>
                <button className="brands-icon-button" disabled={uncertain} aria-label={`Edit ${brand.name}`} onClick={() => setDialog({ mode:'edit',id:brand.id })}><Pencil size={17} /></button>
                <button className="brands-icon-button" disabled={uncertain} aria-label={`${brand.isActive ? 'Disable' : 'Enable'} ${brand.name}`} onClick={() => setDialog({ mode:'activation',brand,active:!brand.isActive })}><Power size={17} /></button>
                <button className="brands-icon-button" disabled aria-label={`Delete ${brand.name} unavailable`} aria-describedby="brand-delete-policy"><Trash2 size={17} /></button></div></td></tr>)}</tbody></table></div>}
      </>}
    </section>
    <Modal open={Boolean(dialog)} onOpenChange={open => { if (!open) close(); }} title={dialog?.mode === 'create' ? 'Add Brand' : dialog?.mode === 'edit' ? 'Edit brand' : dialog?.mode === 'activation' ? `${dialog.active ? 'Enable' : 'Disable'} brand` : 'Brand details'} description="View or manage brand information and visibility.">
      {dialog && (dialog.mode === 'create' ? <BrandManagementForm {...callbacks} categories={categories} /> : dialog.mode === 'activation' ? <BrandActivationConfirmation {...callbacks} brand={dialog.brand} active={dialog.active} /> :
        <LoadedBrand id={dialog.id} mode={dialog.mode} categories={categories} {...callbacks} />)}
    </Modal>
  </div>;
}
