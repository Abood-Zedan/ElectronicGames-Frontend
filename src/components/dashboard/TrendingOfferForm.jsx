import { useCallback, useEffect, useRef, useState } from 'react';
import useApiResource from '../../hooks/useApiResource.js';
import TrendingProductSelector from './TrendingProductSelector.jsx';
import { trendingFormError, trendingOfferErrorMessage, trendingOfferNeedsReload, validateTrendingPosition } from '../../utils/trendingOfferManagement.js';

export function AddTrendingOfferForm({ productService, ...props }) {
  const products = useApiResource(useCallback(signal => productService.getProducts({ signal }), [productService]));
  return <TrendingOfferForm products={products} {...props} />;
}

export default function TrendingOfferForm({ existing, offers, products, service, onSuccess, onCancel, onBusyChange, onUncertain }) {
  const [productId, setProductId] = useState(''), [displayOrder, setDisplayOrder] = useState(String(existing?.displayOrder ?? offers.length + 1));
  const [busy, setBusy] = useState(false), [failure, setFailure] = useState(null), [errors, setErrors] = useState({});
  const lock = useRef(false), controller = useRef(null), alert = useRef(null), maximum = Math.min(1000000, offers.length + (existing ? 0 : 1));
  useEffect(() => () => controller.current?.abort(), []);
  const blocked = trendingOfferNeedsReload(failure), choicesUnavailable = !existing && (products.loading || Boolean(products.error));
  async function submit(event) {
    event.preventDefault(); if (lock.current || blocked || choicesUnavailable) return;
    lock.current = true; setBusy(true); onBusyChange(true); setFailure(null); controller.current = new AbortController(); const signal = controller.current.signal;
    try {
      const validation = {};
      if (!validateTrendingPosition(displayOrder, maximum)) validation.displayOrder = `Choose a whole-number position from 1 to ${maximum}.`;
      if (!existing && (!/^\d+$/.test(productId) || !products.data.some(product => product.id === Number(productId)))) validation.productId = 'Select a product from the loaded Admin catalog.';
      else if (!existing && offers.some(offer => offer.id === Number(productId))) validation.productId = 'This product is already in Trending Offers.';
      if (existing && Number(displayOrder) === existing.displayOrder) validation.displayOrder = 'Choose a different position to save a change.';
      if (Object.keys(validation).length) throw trendingFormError(validation);
      if (existing) await service.updateOrder(existing.id, displayOrder, { signal });
      else await service.addOffer(productId, displayOrder, { signal });
      if (!signal.aborted) onSuccess(existing ? 'Offer position updated successfully.' : 'Product added to Trending Offers.');
    } catch (error) {
      if (signal.aborted) return;
      setFailure(error); setErrors(error.details && typeof error.details === 'object' ? Object.fromEntries(Object.entries(error.details).map(([key, value]) => [key[0]?.toLowerCase() + key.slice(1), value])) : {});
      if (trendingOfferNeedsReload(error)) onUncertain(); requestAnimationFrame(() => alert.current?.focus());
    } finally { lock.current = false; if (!signal.aborted) { setBusy(false); onBusyChange(false); } }
  }
  return <form className="trending-management-form" onSubmit={submit} noValidate aria-busy={busy}>
    {failure && <div className="trending-management-error" role="alert" tabIndex={-1} ref={alert}><p>{trendingOfferErrorMessage(failure)}</p>{failure.details && <ul>{Object.entries(failure.details).map(([key, value]) => <li key={key}>{key}: {[].concat(value).filter(item => typeof item === 'string').join(' ')}</li>)}</ul>}{failure.code && <small>{failure.code}</small>}</div>}
    <fieldset disabled={busy || blocked}><legend className="sr-only">Trending Offer information</legend>
      {existing ? <p>Change the position of <strong>{existing.name}</strong> (product #{existing.id}).</p> : <TrendingProductSelector resource={products} offers={offers} value={productId} onChange={setProductId} disabled={busy || blocked} error={errors.productId} />}
      <label htmlFor="trending-position">Display position<input id="trending-position" name="displayOrder" type="number" min="1" max={maximum} step="1" value={displayOrder} onChange={event => setDisplayOrder(event.target.value)} aria-invalid={Boolean(errors.displayOrder)} aria-describedby={errors.displayOrder ? 'trending-position-error' : 'trending-position-help'} />{errors.displayOrder && <span className="trending-field-error" id="trending-position-error">{[].concat(errors.displayOrder).join(' ')}</span>}</label>
      <p className="trending-management-note" id="trending-position-help">Positions run from 1 to {maximum}. The backend shifts other offers to maintain consecutive ordering. Product prices, stock and orders are unchanged. The homepage shows up to six publicly visible offers.</p>
    </fieldset>
    <div className="trending-form-actions"><button type="button" className="trending-management-button secondary" disabled={busy} onClick={onCancel}>Cancel</button><button type="submit" className="trending-management-button" disabled={busy || blocked || choicesUnavailable}>{busy ? 'Saving offer…' : existing ? 'Save position' : 'Add offer'}</button></div>
  </form>;
}
