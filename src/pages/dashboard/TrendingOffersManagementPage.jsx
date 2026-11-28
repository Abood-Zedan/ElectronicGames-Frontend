import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpDown, Plus, RefreshCw, Trash2 } from 'lucide-react';
import useApiResource from '../../hooks/useApiResource.js';
import Modal from '../../components/ui/Modal.jsx';
import ProductImage from '../../components/product/ProductImage.jsx';
import TrendingOfferForm, { AddTrendingOfferForm } from '../../components/dashboard/TrendingOfferForm.jsx';
import { money } from '../../utils/catalog.js';
import { trendingOfferErrorMessage, trendingOfferNeedsReload } from '../../utils/trendingOfferManagement.js';
import '../../styles/dashboard/trending-management.css';

function RemoveOfferConfirmation({ offer, service, onSuccess, onCancel, onBusyChange, onUncertain }) {
  const [busy, setBusy] = useState(false), [failure, setFailure] = useState(null), lock = useRef(false), controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function remove() {
    if (lock.current || trendingOfferNeedsReload(failure)) return;
    lock.current = true; setBusy(true); onBusyChange(true); setFailure(null); controller.current = new AbortController(); const signal = controller.current.signal;
    try { await service.removeOffer(offer.id, { signal }); if (!signal.aborted) onSuccess('Product removed from Trending Offers.'); }
    catch (error) { if (!signal.aborted) { setFailure(error); if (trendingOfferNeedsReload(error)) onUncertain(); } }
    finally { lock.current = false; if (!signal.aborted) { setBusy(false); onBusyChange(false); } }
  }
  return <div className="trending-management-confirmation"><h3>Remove {offer.name} from Trending Offers?</h3><p>This removes only the Trending Offer association. The product, its images, prices, stock, orders, categories and brands remain unchanged. Later offers move up to close the position gap; the public feed no longer includes this association.</p>{failure && <p className="trending-management-error" role="alert">{trendingOfferErrorMessage(failure)}</p>}<div className="trending-form-actions"><button className="trending-management-button secondary" disabled={busy} onClick={onCancel}>Cancel</button><button className="trending-management-button" disabled={busy || trendingOfferNeedsReload(failure)} onClick={remove}>{busy ? 'Removing offer…' : 'Remove offer'}</button></div></div>;
}

export default function TrendingOffersManagementPage({ service, productService }) {
  const resource = useApiResource(useCallback(signal => service.getOffers({ signal }), [service]));
  const [search, setSearch] = useState(''), [dialog, setDialog] = useState(null), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [uncertainSnapshot, setUncertainSnapshot] = useState(null);
  const uncertain = Boolean(uncertainSnapshot && (resource.loading || resource.error || resource.data === uncertainSnapshot.data));
  const canMutate = !busy && !resource.loading && !resource.error && !uncertain;
  const offers = resource.data || [], filtered = offers.filter(offer => offer.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()) || String(offer.id) === search.trim());
  const close = () => { if (!busy) setDialog(null); };
  const callbacks = { onSuccess: text => { setDialog(null); setMessage(text); resource.retry(); }, onCancel: close, onBusyChange: setBusy, onUncertain: () => setUncertainSnapshot({ data: resource.data }) };
  return <div className="trending-management">
    <div className="trending-management-heading"><div><span className="dashboard-eyebrow">Storefront workspace</span><h1>Trending Offers Management</h1><p>Choose featured offer products and manage their display positions.</p></div><div className="trending-heading-actions"><button className="trending-management-button secondary" disabled={busy || resource.loading} onClick={resource.retry}><RefreshCw size={16} />Reload offers</button><button className="trending-management-button" disabled={!canMutate || offers.length >= 1000000} onClick={() => setDialog({ mode: 'add' })}><Plus size={17} />Add Offer</button></div></div>
    {message && <p className="trending-management-feedback" role="status">{message}</p>}
    {uncertain && <p className="trending-management-error" role="alert">Reload offers successfully before making further changes.</p>}
    <section className="trending-management-panel" aria-label="Trending Offers collection">
      <label className="trending-management-search" htmlFor="trending-search">Product name or ID<input id="trending-search" type="search" value={search} onChange={event => setSearch(event.target.value)} /></label>
      <p className="trending-management-note">Client-side search across all configured offers. Positions are managed by the backend. Offer activation is not supported; the public feed filters by product and category activation, which this response does not expose. Stock quantity alone does not determine public visibility.</p>
      {resource.loading ? <div className="trending-management-loading" role="status" aria-label="Loading Trending Offers">{Array.from({ length: 4 }, (_, index) => <span key={index} />)}</div> : resource.error ? <div className="trending-management-error" role="alert"><p>{trendingOfferErrorMessage(resource.error)}</p><button className="trending-management-button secondary" onClick={resource.retry}>Retry offers</button></div> : <>
        <p className="trending-management-count" role="status">{filtered.length} matching of {offers.length} offers</p>
        {!offers.length ? <div className="trending-management-empty"><h2>No Trending Offers configured</h2><p>Add a product to configure the section.</p></div> : !filtered.length ? <p className="trending-management-empty">No offers match your search.</p> : <div className="trending-management-table-scroll" role="region" aria-label="Trending Offers table" tabIndex={0}><table className="trending-management-table"><thead><tr>{['Product','Original price','Discount','Current price','Stock quantity','Position','Actions'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{filtered.map(offer => <tr key={offer.id}>
          <th scope="row"><div className="trending-product-cell"><ProductImage product={offer} className="trending-product-image" width={72} height={72} compact /><div>{offer.name}<small>Product #{offer.id}</small></div></div></th><td>{money(offer.originalPrice)}</td><td>{offer.discountPercent}%</td><td>{money(offer.price)}</td><td>{offer.stockQuantity}</td><td>{offer.displayOrder}</td><td><div className="trending-row-actions"><button className="trending-management-button secondary" disabled={!canMutate || offers.length < 2} aria-label={`Change position of ${offer.name}`} onClick={() => setDialog({ mode: 'order', offer })}><ArrowUpDown size={16} />Position</button><button className="trending-management-button secondary" disabled={!canMutate} aria-label={`Remove ${offer.name} from Trending Offers`} onClick={() => setDialog({ mode: 'remove', offer })}><Trash2 size={16} />Remove</button></div></td>
        </tr>)}</tbody></table></div>}
      </>}
    </section>
    <Modal open={Boolean(dialog)} onOpenChange={open => { if (!open) close(); }} title={dialog?.mode === 'add' ? 'Add Trending Offer' : dialog?.mode === 'order' ? 'Change offer position' : 'Remove Trending Offer'} description="Manage product associations without changing products or shopping data.">
      {dialog && (dialog.mode === 'add' ? <AddTrendingOfferForm productService={productService} service={service} offers={offers} {...callbacks} /> : dialog.mode === 'order' ? <TrendingOfferForm existing={dialog.offer} offers={offers} service={service} {...callbacks} /> : <RemoveOfferConfirmation offer={dialog.offer} service={service} {...callbacks} />)}
    </Modal>
  </div>;
}
