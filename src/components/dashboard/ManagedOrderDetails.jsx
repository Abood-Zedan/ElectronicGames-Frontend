import { useCallback, useRef, useState } from 'react';
import useApiResource from '../../hooks/useApiResource.js';
import { availableOrderActions, orderDateLabel, orderErrorMessage, paymentMethodLabel } from '../../utils/orderManagement.js';
import { money } from '../../utils/catalog.js';
import OrderStatusBadge from './OrderStatusBadge.jsx';

function SavedImage({ src, name }) {
  const [failed, setFailed] = useState(false);
  return src && !failed ? <img className="orders-snapshot-image" src={src} alt={name} onError={() => setFailed(true)} /> : null;
}
function OrderConfirmation({ order, action, service, onCancel, onSuccess, onBusyChange, onUncertain }) {
  const [fields, setFields] = useState({ carrierName: '', trackingNumber: '', confirmCashCollected: false });
  const [busy, setBusy] = useState(false), [error, setError] = useState(null);
  const submitting = useRef(false);
  const submit = async event => {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true; setBusy(true); onBusyChange(true); setError(null);
    try { const result = await service.transition(order, action, fields); onSuccess(result.message || `${action} completed. Order reloading.`); }
    catch (failure) {
      setError(failure);
      if (failure.outcomeUnknown || failure.code === 'ORDER_CONFLICT') onUncertain();
    }
    finally { submitting.current = false; setBusy(false); onBusyChange(false); }
  };
  const change = event => { const { name, value, checked, type } = event.target; setFields(current => ({ ...current, [name]: type === 'checkbox' ? checked : value })); };
  return <form className="orders-confirmation" onSubmit={submit}>
    <h3>{action} order #{order.id}?</h3>
    <p>This updates the saved order. Review the information before confirming.</p>
    {action === 'Ship' && <><label>Carrier name<input name="carrierName" value={fields.carrierName} onChange={change} required maxLength={100} disabled={busy} /></label>
      <label>Tracking number<input name="trackingNumber" value={fields.trackingNumber} onChange={change} required maxLength={100} disabled={busy} /></label></>}
    {action === 'Deliver' && order.paymentMethod === 'Cash' && <label className="orders-checkbox"><input name="confirmCashCollected" type="checkbox" checked={fields.confirmCashCollected} onChange={change} required disabled={busy} />I confirm that {money(order.totalAmount)} cash has actually been collected. The backend will mark this payment Paid.</label>}
    {error && <p role="alert">{orderErrorMessage(error)}</p>}
    <div className="orders-actions"><button className="orders-button secondary" type="button" onClick={onCancel} disabled={busy}>Keep current status</button><button className="orders-button" type="submit" disabled={busy}>{busy ? 'Saving…' : `Confirm ${action.toLowerCase()}`}</button></div>
  </form>;
}

export default function ManagedOrderDetails({ id, service, onUpdated, onBusyChange }) {
  const resource = useApiResource(useCallback(signal => service.getOrder(id, { signal }), [service, id]));
  const [action, setAction] = useState(null), [message, setMessage] = useState(''), [uncertainData, setUncertainData] = useState(null);
  const [busy, setBusy] = useState(false);
  const busyChange = value => { setBusy(value); onBusyChange(value); };
  const uncertain = Boolean(uncertainData && (resource.loading || resource.error || resource.data === uncertainData));
  if (resource.loading) return <div className="orders-loading" role="status" aria-label="Loading order details"><span /><span /><span /></div>;
  if (resource.error) return <div className="orders-error" role="alert"><p>{orderErrorMessage(resource.error)}</p><button className="orders-button secondary" onClick={resource.retry}>Retry order details</button></div>;
  const order = resource.data, actions = availableOrderActions(order);
  const field = (label, value) => <div><dt>{label}</dt><dd>{value?.trim() || 'Not provided'}</dd></div>;
  const reload = () => { setAction(null); resource.retry(); };
  return <div className="orders-details">
    {message && <p role="status">{message}</p>}
    {uncertain && <p className="orders-error" role="alert">The order may have changed. Reload order details before another action.</p>}
    <section><h3>Order #{order.id}</h3><dl className="orders-fields">
      {field('Order date (UTC)', orderDateLabel(order.date))}<div><dt>Order status</dt><dd><OrderStatusBadge value={order.status} /></dd></div>
      {field('Payment method', paymentMethodLabel(order.paymentMethod))}<div><dt>Payment status</dt><dd><OrderStatusBadge value={order.paymentStatus} /></dd></div>
      {order.shippedDate && field('Shipped (UTC)', orderDateLabel(order.shippedDate))}{order.deliveredDate && field('Delivered (UTC)', orderDateLabel(order.deliveredDate))}
      {order.carrierName && field('Carrier', order.carrierName)}{order.trackingNumber && field('Tracking number', order.trackingNumber)}
    </dl></section>
    <section><h3>Customer information</h3><dl className="orders-fields">{field('Name', order.customerName)}{field('Phone', order.customerPhoneNumber)}{field('Email', order.customerEmail)}</dl></section>
    <section><h3>Delivery information</h3><dl className="orders-fields">{field('City', order.city)}{field('Street', order.street)}</dl></section>
    <section><h3>Order items</h3><p className="orders-note">Saved order values. Regular product images are not supplied by this endpoint.</p>
      {!!order.items.length && <div className="orders-table-scroll" role="region" aria-label="Saved product items" tabIndex={0}><table className="orders-table"><thead><tr>{['Product', 'Quantity', 'Original price', 'Discount', 'Unit price', 'Line total'].map(value => <th scope="col" key={value}>{value}</th>)}</tr></thead><tbody>{order.items.map(item => <tr key={item.productId}><th scope="row">{item.name}<small>#{item.productId}</small></th><td>{item.quantity}</td><td>{item.originalPrice == null ? 'Not provided' : money(item.originalPrice)}</td><td>{item.discount == null ? 'Not provided' : `${item.discount}%`}</td><td>{money(item.unitPrice)}</td><td>{money(item.lineTotal)}</td></tr>)}</tbody></table></div>}
      {order.bundleItems.map(bundle => <article className="orders-bundle" key={bundle.bundleId}><SavedImage key={bundle.image} src={bundle.image} name={bundle.name} /><h4>{bundle.name}</h4><p>Bundle #{bundle.bundleId} · Version {bundle.version}</p><p>Quantity: {bundle.quantity} · Unit price: {money(bundle.unitPrice)} · Line total: {money(bundle.lineTotal)}</p><ul>{bundle.components.map(component => <li key={component.productId}><SavedImage key={component.image} src={component.image} name={component.name} />{component.name} — {component.quantityPerBundle} per bundle</li>)}</ul></article>)}
      {!order.items.length && !order.bundleItems.length && <p>No saved items were returned.</p>}
    </section>
    <section className="orders-financial"><h3>Financial summary</h3><p>Final order total <strong>{money(order.totalAmount)}</strong></p><p className="orders-note">The saved final total is authoritative. No historical prices are recalculated from the current catalog.</p></section>
    <section><h3>Order actions</h3><p className="orders-policy">{order.status === 'Pending' ? 'Cancellation is disabled: the Admin API does not safely enforce Pending-only cancellation for product-only orders.' : `Cancellation is unavailable because this order is ${order.status}.`} No stock or payment changes are made by this page directly.</p>
      {order.status === 'Pending' && order.paymentMethod === 'Visa' && order.paymentStatus !== 'Paid' && <p>Visa payment must be Paid before approval.</p>}
      {order.status === 'Shipped' && order.paymentMethod === 'Cash' && order.paymentStatus !== 'Pending' && <p>Delivery requires a Pending cash payment.</p>}
      <div className="orders-actions"><button className="orders-button secondary" disabled={busy} onClick={reload}>Reload order details</button>{!action && actions.map(value => <button key={value} className="orders-button" disabled={uncertain} onClick={() => setAction(value)}>{value} order</button>)}</div>
      {action && !uncertain && <OrderConfirmation order={order} action={action} service={service} onBusyChange={busyChange} onCancel={() => setAction(null)} onUncertain={() => { setUncertainData(order); setAction(null); }} onSuccess={text => { setMessage(text); reload(); onUpdated(); }} />}
    </section>
  </div>;
}
