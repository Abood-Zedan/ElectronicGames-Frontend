import { createElement, useCallback, useEffect, useRef, useState } from 'react';
import { Eye, Pencil, Plus, RefreshCw, Trash2, Power } from 'lucide-react';
import useApiResource from '../../hooks/useApiResource.js';
import Modal from '../../components/ui/Modal.jsx';
import BannerPreview, { BannerImage } from '../../components/dashboard/BannerPreview.jsx';
import BannerManagementForm from '../../components/dashboard/BannerManagementForm.jsx';
import { bannerErrorMessage, bannerNeedsReload, bannerPositions } from '../../utils/bannerManagement.js';
import '../../styles/dashboard/banner-management.css';

function ResourceError({ resource }) { return <div className="banner-management-error" role="alert"><p>{bannerErrorMessage(resource.error)}</p><button className="banner-management-button secondary" onClick={resource.retry}>Retry banners</button></div>; }
function Loading({ details = false }) { return <div className="banner-management-loading" role="status" aria-label={details ? 'Loading banner details' : 'Loading banners'}>{Array.from({ length: details ? 2 : 4 }, (_, index) => <span key={index} />)}</div>; }
function Confirmation({ banner, mode, service, onSuccess, onCancel, onBusyChange, onUncertain }) {
  const [busy, setBusy] = useState(false), [failure, setFailure] = useState(null), lock = useRef(false), controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  const action = mode === 'delete' ? 'Delete' : banner.isActive ? 'Disable' : 'Enable';
  async function confirm() {
    if (lock.current || bannerNeedsReload(failure)) return;
    lock.current = true; setBusy(true); onBusyChange(true); setFailure(null); controller.current = new AbortController(); const signal = controller.current.signal;
    try { if (mode === 'delete') await service.removeBanner(banner.id, { signal }); else await service.setBannerActive(banner.id, !banner.isActive, { signal }); if (!signal.aborted) onSuccess(null, `Banner ${action.toLowerCase()} operation completed.`); }
    catch (error) { if (!signal.aborted) { setFailure(error); if (bannerNeedsReload(error)) onUncertain(); } }
    finally { lock.current = false; if (!signal.aborted) { setBusy(false); onBusyChange(false); } }
  }
  return <div className="banner-management-confirmation"><h3>{action} banner #{banner.id}?</h3><p>{mode === 'delete' ? 'This permanently deletes the banner and removes it from the public Hero. The backend attempts cleanup of unreferenced desktop and mobile images after deletion. Products and orders are unaffected.' : banner.isActive ? 'Disabling removes this banner from the active public Hero feed. Other banners are unchanged.' : 'Enabling makes this banner available in the public Hero feed.'}</p>{failure && <p role="alert" className="banner-management-error">{bannerErrorMessage(failure)}</p>}<div className="banner-form-actions"><button className="banner-management-button secondary" disabled={busy} onClick={onCancel}>Cancel</button><button className="banner-management-button" disabled={busy || bannerNeedsReload(failure)} onClick={confirm}>{busy ? 'Saving…' : `${action} banner`}</button></div></div>;
}
function LoadedBanner({ id, mode, service, ...callbacks }) {
  const resource = useApiResource(useCallback(signal => service.getBanner(id, { signal }), [service, id]));
  if (resource.loading) return <Loading details />; if (resource.error) return <ResourceError resource={resource} />;
  const banner = resource.data;
  if (mode === 'edit') return <BannerManagementForm existing={banner} service={service} {...callbacks} />;
  if (mode !== 'details') return <Confirmation banner={banner} mode={mode} service={service} {...callbacks} />;
  return <div className="banner-management-details"><BannerPreview banner={banner} /><dl>{[['ID',banner.id],['Title',banner.title],['Subtitle',banner.subtitle],['CTA text',banner.buttonText],['CTA URL',banner.buttonLink],['Content position',banner.contentPosition],['Display order',banner.displayOrder],['Status',banner.isActive ? 'Active' : 'Inactive'],['Created (UTC)',banner.createdAt],['Updated (UTC)',banner.updatedAt]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value ?? 'Not provided'}</dd></div>)}</dl></div>;
}
export default function BannersManagementPage({ service }) {
  const resource = useApiResource(useCallback(signal => service.getBanners({ signal }), [service]));
  const [search, setSearch] = useState(''), [status, setStatus] = useState('all'), [position, setPosition] = useState('all'), [dialog, setDialog] = useState(null), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [uncertainSnapshot, setUncertainSnapshot] = useState(null);
  const uncertain = Boolean(uncertainSnapshot && (resource.loading || resource.error || resource.data === uncertainSnapshot.data));
  const filtered = (resource.data || []).filter(banner => (banner.title || '').toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()) && (status === 'all' || banner.isActive === (status === 'active')) && (position === 'all' || banner.contentPosition === position));
  const close = () => { if (!busy) setDialog(null); };
  const callbacks = { onSuccess: (_banner, text) => { setDialog(null); setMessage(text); resource.retry(); }, onCancel: close, onBusyChange: setBusy, onUncertain: () => setUncertainSnapshot({ data: resource.data }) };
  return <div className="banner-management"><div className="banner-management-heading"><div><span className="dashboard-eyebrow">Storefront workspace</span><h1>Hero Banners Management</h1><p>Manage Hero artwork, editable overlays and public visibility.</p></div><div className="banner-heading-actions"><button className="banner-management-button secondary" disabled={busy || resource.loading} onClick={resource.retry}><RefreshCw size={16} />Reload banners</button><button className="banner-management-button" disabled={uncertain || busy} onClick={() => setDialog({ mode: 'create' })}><Plus size={17} />Add Banner</button></div></div>
    {message && <p role="status" className="banner-management-feedback">{message}</p>}{uncertain && <p role="alert" className="banner-management-error">Reload banners successfully before making further changes.</p>}
    <section className="banner-management-panel" aria-label="Banner collection"><div className="banner-management-filters"><label htmlFor="banner-search">Title<input id="banner-search" type="search" value={search} onChange={event => setSearch(event.target.value)} /></label><label htmlFor="banner-status">Status<select id="banner-status" value={status} onChange={event => setStatus(event.target.value)}><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select></label><label htmlFor="banner-filter-position">Content position<select id="banner-filter-position" value={position} onChange={event => setPosition(event.target.value)}><option value="all">All positions</option>{bannerPositions.map(value => <option key={value}>{value}</option>)}</select></label></div>
      <p className="banner-management-note">Client-side filtering across the complete collection. Ordered by display order, then ID.</p>
      {resource.loading ? <Loading /> : resource.error ? <ResourceError resource={resource} /> : <><p className="banner-management-count" role="status">{filtered.length} matching of {resource.data.length} banners</p>{!resource.data.length ? <div className="banner-management-empty"><h2>No banners yet</h2><p>Add a banner to publish your Hero artwork.</p></div> : !filtered.length ? <p className="banner-management-empty">No banners match your filters.</p> : <div className="banner-management-cards">{filtered.map(banner => <article className="banner-management-card" key={banner.id}><div className="banner-card-images"><div><span>Desktop</span><BannerImage source={banner.image} label={`Desktop banner #${banner.id}`} /></div>{banner.mobileImage && <div><span>Mobile</span><BannerImage source={banner.mobileImage} label={`Mobile banner #${banner.id}`} /></div>}</div><h2>{banner.title || `Banner #${banner.id}`}</h2><p>{banner.subtitle}</p><dl>{[['CTA text',banner.buttonText],['CTA URL',banner.buttonLink],['Position',banner.contentPosition],['Order',banner.displayOrder],['Status',banner.isActive ? 'Active' : 'Inactive']].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value ?? 'Not provided'}</dd></div>)}</dl><div className="banner-row-actions">{[['details','View',Eye],['edit','Edit',Pencil],['status',banner.isActive ? 'Disable' : 'Enable',Power],['delete','Delete',Trash2]].map(([mode,label,Icon]) => <button key={mode} className="banner-management-button secondary" disabled={busy || mode !== 'details' && uncertain} aria-label={`${label} banner #${banner.id}`} onClick={() => setDialog({ mode, id: banner.id })}>{createElement(Icon, { size: 16 })}{label}</button>)}</div></article>)}</div>}</>}
    </section>
    <Modal open={Boolean(dialog)} onOpenChange={open => { if (!open) close(); }} title={dialog?.mode === 'create' ? 'Add Banner' : dialog?.mode === 'edit' ? 'Edit banner' : dialog?.mode === 'details' ? 'Banner details' : 'Confirm banner operation'} description="Manage saved Hero artwork and editable overlays.">{dialog && (dialog.mode === 'create' ? <BannerManagementForm service={service} {...callbacks} /> : <LoadedBanner key={`${dialog.mode}-${dialog.id}`} id={dialog.id} mode={dialog.mode} service={service} {...callbacks} />)}</Modal>
  </div>;
}
