import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ShoppingBag, Truck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.js';
import { useStore } from '../context/StoreContext.js';
import { money } from '../utils/catalog.js';
import { readCheckoutAttempt, submitCheckout, unresolvedCheckout, validateCheckout } from '../utils/checkout.js';
import ProductImage from '../components/product/ProductImage.jsx';
import BundleImage from '../components/product/BundleImage.jsx';
import Modal from '../components/ui/Modal.jsx';
import '../styles/auth.css';
import '../styles/checkout.css';

export default function CheckoutPage({ service }) {
  const { user, signal } = useAuth();
  const store = useStore();
  const [saved, setSaved] = useState(() => {
    try { return { attempt: readCheckoutAttempt(localStorage, user.id), error: '' }; }
    catch (error) { return { attempt: null, error: error.message }; }
  });
  const [values, setValues] = useState(() => ({ city: saved.attempt?.request.city || '', street: saved.attempt?.request.street || '' }));
  const [fields, setFields] = useState({});
  const [message, setMessage] = useState('');
  const [refreshError, setRefreshError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  // A stored success is completed history, not the result of this checkout visit.
  const [confirmedRequestId, setConfirmedRequestId] = useState(null);
  const [reviewedMerge, setReviewedMerge] = useState(false);
  const locked = useRef(false);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const attempt = saved.attempt;
  const unresolved = unresolvedCheckout(attempt);
  const receipt = attempt?.status === 'succeeded' && attempt.request.requestId === confirmedRequestId ? attempt.receipt : null;
  const lines = store.cartLines || [];
  const mergeIssues = store.cartMergeIssues || [];
  const bundleConflict = lines.some(item => item.type === 'bundle' && (item.requiresAcknowledgement || item.stockConflict || item.canCheckout === false));
  const ready = !store.cartLoading && !store.cartError && !store.shoppingBusy && lines.length > 0 && !bundleConflict;

  async function refreshCart() {
    try { await store.refreshCart(); if (mounted.current) setRefreshError(''); }
    catch (error) { if (mounted.current) setRefreshError(error.message); }
  }
  async function place(resume = false) {
    if (locked.current || saved.error || saved.persistenceError) return;
    if (!resume) {
      const errors = validateCheckout(values);
      setFields(errors);
      if (Object.keys(errors).length || !ready || (mergeIssues.length && !reviewedMerge)) return;
    }
    locked.current = true;
    setBusy(true);
    setMessage('');
    try {
      const result = await submitCheckout({ storage: localStorage, locks: window.navigator.locks, userId: user.id,
        service, signal, values, resume, expectedRequestId: attempt?.request.requestId ?? null });
      if (!mounted.current) return;
      setSaved({ ...result, error: '' });
      if (result.attempt.status === 'succeeded') {
        setConfirmedRequestId(result.attempt.request.requestId);
        // Receipt persistence and confirmation happen before this independent GET.
        await refreshCart();
      } else {
        const details = result.attempt.details || {};
        const errors = {};
        for (const [name, messages] of Object.entries(details)) {
          const field = name.split('.').at(-1).toLowerCase();
          if (['city', 'street'].includes(field)) errors[field] = Array.isArray(messages) ? messages.join(' ') : String(messages);
        }
        setFields(errors);
        if (result.attempt.httpStatus === 409 || result.attempt.code === 'EMPTY_CART') await refreshCart();
      }
    } catch (error) { if (mounted.current) setMessage(error.message); }
    finally { locked.current = false; if (mounted.current) { setBusy(false); setConfirmationOpen(false); } }
  }
  function requestConfirmation() {
    if (locked.current || unresolved || saved.error || saved.persistenceError) return;
    const errors = validateCheckout(values);
    setFields(errors);
    if (Object.keys(errors).length || !ready || (mergeIssues.length && !reviewedMerge)) return;
    setConfirmationOpen(true);
  }
  async function acknowledge(item) {
    if (locked.current) return;
    locked.current = true; setBusy(true); setMessage('');
    try { await store.acknowledgeBundle(item); }
    catch (error) { if (mounted.current) setMessage(error.outcomeUnknown ? 'Bundle acknowledgement could not be confirmed. Reload the cart before reviewing it again.' : error.message); }
    finally { locked.current = false; if (mounted.current) setBusy(false); }
  }
  const errors = <>
    {(saved.error || saved.persistenceError || message) && <div className="auth-error" role="alert">{saved.error || saved.persistenceError || message}</div>}
    {attempt?.error && !receipt && <div className="auth-error" role="alert"><p>{attempt.error}</p>
      {attempt.code && <p>{attempt.code}{attempt.httpStatus ? ` (HTTP ${attempt.httpStatus})` : ''}</p>}
      {attempt.details && <ul>{Object.entries(attempt.details).map(([name, value]) => <li key={name}>{name}: {Array.isArray(value) ? value.join(' ') : String(value)}</li>)}</ul>}
    </div>}
    {refreshError && <div className="auth-error" role="alert"><p>{receipt ? 'Your order is confirmed. The cart refresh failed; do not place the order again.' : 'The cart could not be refreshed.'} {refreshError}</p>
      <button type="button" className="auth-text-link" disabled={busy} onClick={refreshCart}>Reload cart</button></div>}
  </>;

  if (receipt) return <section className="checkout-page container">
    <div className="checkout-confirmation auth-card" role="status">
      <span className="auth-eyebrow"><ShoppingBag size={18} /> ELECTRONICGAMES</span><h1>Order confirmed</h1>
      <p className="auth-intro">Thank you. Your order number is <strong>#{receipt.orderId}</strong>.</p>
      <p>Cash on Delivery · Payment: {receipt.paymentStatus} · Order: {receipt.orderStatus}</p>
      <p>{receipt.city}, {receipt.street}</p>
      <ul className="checkout-receipt-lines">{receipt.items.map(item => <li key={item.type + item.id}>{item.name} × {item.quantity}<strong>{money(item.lineTotal)}</strong></li>)}</ul>
      <p className="checkout-total">Total <strong>{money(receipt.totalAmount)}</strong></p>
      {errors}
      <div className="auth-account-actions"><Link to="/shop" className="button button-navy">Continue shopping</Link>
        {!saved.persistenceError && <button type="button" className="auth-text-link" disabled={busy || Boolean(store.cartError)} onClick={() => {
          setConfirmedRequestId(null); setMessage(''); setFields({}); setReviewedMerge(false);
        }}>Start another order</button>}
      </div>
    </div>
  </section>;

  return <section className="checkout-page container">
    <span className="auth-eyebrow">ELECTRONICGAMES CHECKOUT</span><h1>Checkout</h1>
    <p className="auth-intro">Review your account cart and delivery details. Pay when your order arrives.</p>
    {errors}
    {unresolved && <div className="auth-error" role="alert"><h2>Saved checkout needs confirmation</h2>
      <p>An earlier request may already have created an order. No request has been retried automatically. Keep your cart unchanged until this is resolved.</p>
      <p>Resume sends the exact saved request and RequestId. If no order exists, the Backend will check out the current server cart.</p>
      <p>Delivery: {attempt.request.city}, {attempt.request.street}</p>
      <button type="button" className="button button-navy" disabled={busy || Boolean(saved.error || saved.persistenceError) || attempt.code === 'CHECKOUT_REQUEST_CONFLICT'} onClick={() => place(true)}>Resume saved checkout</button>
    </div>}
    <div className="checkout-layout">
      <form className="auth-card" noValidate onSubmit={event => { event.preventDefault(); requestConfirmation(); }}>
        <h2>Delivery details</h2>
        <fieldset disabled={busy || unresolved || Boolean(saved.error)}>
          {['city', 'street'].map(field => <div className="auth-field" key={field}>
            <label htmlFor={`checkout-${field}`}>{field === 'city' ? 'City' : 'Street'}</label>
            <div className="auth-input-wrap"><input id={`checkout-${field}`} name={field} required autoComplete={field === 'city' ? 'address-level2' : 'street-address'}
              value={values[field]} maxLength={field === 'city' ? 200 : 300} aria-invalid={Boolean(fields[field])} aria-describedby={fields[field] ? `checkout-${field}-error` : undefined}
              onChange={event => setValues(previous => ({ ...previous, [field]: event.target.value }))} /></div>
            {fields[field] && <p id={`checkout-${field}-error`} className="auth-field-error">{fields[field]}</p>}
          </div>)}
          <div className="checkout-payment"><Truck size={22} aria-hidden="true" /><div><strong>Cash on Delivery</strong><p>Pay upon delivery. No online payment is collected.</p></div></div>
          {mergeIssues.length > 0 && <div className="auth-error"><strong>Saved cart items need attention</strong>
            <ul>{mergeIssues.map((issue, index) => <li key={index}>{issue}</li>)}</ul>
            <label className="checkout-review"><input type="checkbox" checked={reviewedMerge} onChange={event => setReviewedMerge(event.target.checked)} />
              I reviewed the server cart below. Unmerged guest items are not included and remain saved.</label>
          </div>}
          <button type="submit" className="button button-navy auth-submit" disabled={!ready || Boolean(saved.persistenceError) || (mergeIssues.length > 0 && !reviewedMerge)} aria-busy={busy}>
            {busy ? 'Placing order…' : 'Place order — Cash on Delivery'}
          </button>
        </fieldset>
      </form>
      <aside className="checkout-summary" aria-label="Order summary">
        <h2>Your order</h2>
        {store.cartLoading && <p role="status">Loading your server cart…</p>}
        {store.cartError && <div role="alert"><p>{store.cartError}</p><button type="button" className="auth-text-link" disabled={busy} onClick={refreshCart}>Reload cart</button></div>}
        {!store.cartLoading && !store.cartError && !lines.length && <p>Your account cart is empty. <Link to="/shop">Continue shopping</Link></p>}
        <ul className="checkout-lines">{lines.map(item => <li key={item.key}>
          <div className="checkout-image">{item.type === 'bundle' ? <BundleImage bundle={item} /> : <ProductImage product={item} />}</div>
          <div className="checkout-line-copy"><Link to={item.type === 'bundle' ? `/bundles/${item.id}` : `/product/${item.id}`}>{item.name}</Link>
            <p>{item.type === 'bundle' ? 'Bundle' : 'Product'} · Quantity: {item.quantity}</p><p>{money(item.price)} each</p>
            {item.type === 'bundle' && <ul>{item.components.map(component => <li key={component.productId}>{component.product.name} × {component.quantity} per set</li>)}</ul>}
            {(item.stockConflict || item.canCheckout === false) && <p className="auth-field-error">This bundle needs review or has a stock conflict.</p>}
            {item.requiresAcknowledgement && <><p className="auth-field-error">Review the current contents and price before accepting version {item.version}.</p>
              <button type="button" className="auth-text-link" disabled={busy || unresolved || Boolean(store.cartError)} onClick={() => acknowledge(item)}>Accept updated bundle</button></>}
          </div>
        </li>)}</ul>
        {!store.cartLoading && !store.cartError && <p className="checkout-total">Server cart total <strong>{money(store.cartTotal)}</strong></p>}
        <Link to="/shop" className="auth-text-link">Continue shopping</Link>
      </aside>
    </div>
    <Modal open={confirmationOpen} onOpenChange={open => { if (!locked.current) setConfirmationOpen(open); }} preventClose={busy}
      title="Confirm your order" description="Are you sure you want to place this order?">
      <div className="checkout-order-dialog" aria-busy={busy}>
        <dl><div><dt>Payment method</dt><dd>Cash on Delivery</dd></div><div><dt>Server cart total</dt><dd>{money(store.cartTotal)}</dd></div></dl>
        <div className="checkout-dialog-actions">
          <button type="button" className="button checkout-dialog-cancel" disabled={busy} onClick={() => { if (!locked.current) setConfirmationOpen(false); }}>Cancel</button>
          <button type="button" className="button button-navy checkout-dialog-confirm" disabled={busy || !ready || unresolved} onClick={() => place()}>
            {busy ? 'Placing order…' : 'Confirm order'}
          </button>
        </div>
        {busy && <p role="status">Submitting your order. Please wait.</p>}
      </div>
    </Modal>
  </section>;
}
