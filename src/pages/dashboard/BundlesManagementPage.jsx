import { useCallback, useState } from 'react';
import { Eye, Pencil, Plus, Power, RefreshCw, Trash2 } from 'lucide-react';
import useApiResource from '../../hooks/useApiResource.js';
import Modal from '../../components/ui/Modal.jsx';
import ProductImage from '../../components/product/ProductImage.jsx';
import BundleManagementForm from '../../components/dashboard/BundleManagementForm.jsx';
import ManagedBundleDetails from '../../components/dashboard/ManagedBundleDetails.jsx';
import BundleManagementConfirmation from '../../components/dashboard/BundleManagementConfirmation.jsx';
import { bundleManagementError, filterManagedBundles } from '../../utils/bundleManagement.js';
import { money } from '../../utils/catalog.js';
import '../../styles/dashboard/bundle-management.css';

function BundleWorkspace({ dialog, service, productService, disabled, onRemoveImage, ...callbacks }) {
  const products = useApiResource(useCallback(signal => productService.getProducts({ signal }), [productService]));
  const categories = useApiResource(useCallback(signal => productService.getCategories({ signal }), [productService]));
  const resource = useApiResource(useCallback(signal => dialog.mode === 'create' ? Promise.resolve(null) : service.getBundle(dialog.id, { signal }), [service, dialog.id, dialog.mode]));
  if (resource.loading) return <div className="bundle-management-loading" role="status" aria-label="Loading bundle details"><span /><span /></div>;
  if (resource.error) return <div className="bundle-management-error" role="alert"><p>{bundleManagementError(resource.error)}</p><button className="bundle-management-button secondary" onClick={resource.retry}>Retry bundle details</button></div>;
  if (dialog.mode === 'details') return <ManagedBundleDetails bundle={resource.data} products={products} disabled={disabled} onRemoveImage={image => onRemoveImage(resource.data, image)} />;
  return <BundleManagementForm existing={resource.data} {...{ service, products, categories, ...callbacks }} />;
}
export default function BundlesManagementPage({ service, productService }) {
  const resource = useApiResource(useCallback(signal => service.getBundles({ signal }), [service]));
  const [filters, setFilters] = useState({ search: '', status: '', availability: '', category: '' }), [page, setPage] = useState(1), [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [uncertainSnapshot, setUncertainSnapshot] = useState(null);
  const uncertain = Boolean(uncertainSnapshot && (resource.loading || resource.error || resource.data === uncertainSnapshot.data));
  const filtered = filterManagedBundles(resource.data || [], filters), visible = filtered.slice((page - 1) * 20, page * 20);
  const categories = [...new Map((resource.data || []).map(bundle => [bundle.categoryId, bundle.categoryName])).entries()];
  const change = event => { const { name, value } = event.target; setFilters(current => ({ ...current, [name]: value })); setPage(1); };
  const close = () => { if (!busy) setDialog(null); };
  const success = (text, id) => { setMessage(text); setDialog(id ? { mode: 'details', id } : null); setPage(1); resource.retry(); };
  const callbacks = { onSuccess: success, onCancel: close, onBusyChange: setBusy, onUncertain: () => setUncertainSnapshot({ data: resource.data }) };
  return <div className="bundle-management">
    <div className="bundle-management-heading"><div><span className="dashboard-eyebrow">Bundle workspace</span><h1>Bundles Management</h1><p>Manage bundle pricing, component quantities, media and storefront eligibility.</p></div><div className="bundle-management-actions"><button className="bundle-management-button secondary" disabled={busy || resource.loading} onClick={() => { setPage(1); resource.retry(); }}><RefreshCw size={16} />Reload bundles</button><button className="bundle-management-button" disabled={uncertain || resource.loading} onClick={() => setDialog({ mode: 'create' })}><Plus size={17} />Add Bundle</button></div></div>
    {message && <p className="bundle-management-feedback" role="status">{message}</p>}{uncertain && <p className="bundle-management-error" role="alert">A bundle request has an uncertain or conflicting outcome. Successfully reload bundles before making further changes.</p>}
    <section className="bundle-management-panel" aria-label="Bundle catalog"><div className="bundle-management-filters"><label>Bundle name<input type="search" name="search" value={filters.search} onChange={change} /></label><label>Effective activation<select name="status" value={filters.status} onChange={change}><option value="">All</option><option value="active">Active</option><option value="inactive">Inactive</option></select></label><label>Availability<select name="availability" value={filters.availability} onChange={change}><option value="">All</option>{['Available','ComingSoon','Unavailable'].map(value => <option key={value}>{value}</option>)}</select></label><label>Category<select name="category" value={filters.category} onChange={change}><option value="">All</option>{categories.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label></div>
      <p className="bundle-management-note">Client-side filtering after every backend bundle page has loaded. Availability and available quantity come directly from the backend.</p>
      {resource.loading ? <div className="bundle-management-loading" role="status" aria-label="Loading bundles">{Array.from({ length: 4 }, (_, i) => <span key={i} />)}</div> : resource.error ? <div className="bundle-management-error" role="alert"><p>{bundleManagementError(resource.error)}</p><button className="bundle-management-button secondary" onClick={resource.retry}>Retry bundles</button></div> : <>
        <p className="bundle-management-count" role="status">{filtered.length} matching of {resource.data.length} bundles · Page {page} of {Math.max(1, Math.ceil(filtered.length / 20))}</p>
        {!visible.length ? <div className="bundle-management-empty"><h2>{resource.data.length ? 'No matching bundles' : 'No bundles yet'}</h2><button className="bundle-management-button secondary" onClick={() => { setFilters({ search: '', status: '', availability: '', category: '' }); setPage(1); }}>Reset filters</button></div> : <div className="bundle-management-table-scroll" role="region" aria-label="Bundles table" tabIndex={0}><table className="bundle-management-table"><thead><tr>{['Image','Bundle','Individual value','Price','Savings','Availability','Activation','Actions'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{visible.map(bundle => <tr key={bundle.id}><td><ProductImage product={bundle} compact width={60} height={60} className="managed-bundle-image" /></td><th scope="row">{bundle.name}<small>#{bundle.id} · {bundle.categoryName}</small><p>{bundle.description}</p></th><td>{bundle.combinedPrice == null ? 'Not provided' : money(bundle.combinedPrice)}</td><td>{money(bundle.price)}</td><td>{bundle.savings == null ? 'Not provided' : money(bundle.savings)}</td><td><span className="bundle-management-status">{bundle.availability}</span><small>Available quantity: {bundle.availableQuantity}</small></td><td><span className={`bundle-management-status${bundle.isActive ? '' : ' inactive'}`}>{bundle.isActive ? 'Active' : 'Inactive'}</span>{bundle.deactivationReason && <small>{bundle.deactivationReason}</small>}</td><td><div className="bundle-management-actions"><button className="bundle-management-icon" aria-label={`View ${bundle.name}`} onClick={() => setDialog({ mode: 'details', id: bundle.id })}><Eye size={17} /></button><button className="bundle-management-icon" aria-label={`Edit ${bundle.name}`} disabled={uncertain} onClick={() => setDialog({ mode: 'edit', id: bundle.id })}><Pencil size={17} /></button><button className="bundle-management-icon" aria-label={`${bundle.isActive ? 'Disable' : 'Enable'} ${bundle.name}`} disabled={uncertain} onClick={() => setDialog({ mode: 'activation', bundle })}><Power size={17} /></button><button className="bundle-management-icon" aria-label={`Delete ${bundle.name}`} disabled={uncertain} onClick={() => setDialog({ mode: 'delete', bundle })}><Trash2 size={17} /></button></div></td></tr>)}</tbody></table></div>}
        <nav className="bundle-management-pagination" aria-label="Bundle pages"><button className="bundle-management-button secondary" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous page</button><button className="bundle-management-button secondary" disabled={page * 20 >= filtered.length} onClick={() => setPage(value => value + 1)}>Next page</button></nav>
      </>}
    </section>
    <Modal open={Boolean(dialog)} onOpenChange={open => { if (!open) close(); }} title={dialog?.mode === 'create' ? 'Add Bundle' : dialog?.mode === 'edit' ? 'Edit bundle' : ['activation','delete','imageDelete'].includes(dialog?.mode) ? 'Confirm bundle action' : 'Bundle details'} description="Manage bundle information using verified backend operations.">
      {dialog && (['activation','delete','imageDelete'].includes(dialog.mode) ? <BundleManagementConfirmation {...dialog} service={service} {...callbacks} /> : <BundleWorkspace key={`${dialog.mode}-${dialog.id || 'new'}`} {...{ dialog, service, productService }} {...callbacks} disabled={uncertain} onRemoveImage={(bundle, image) => setDialog({ mode: 'imageDelete', bundle, image })} />)}
    </Modal>
  </div>;
}
