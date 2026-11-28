import { useCallback, useState } from 'react';
import useApiResource from '../../hooks/useApiResource.js';
import OrderStatusBadge from './OrderStatusBadge.jsx';
import { orderDateLabel, paymentMethodLabel } from '../../utils/orderManagement.js';
import { customerErrorMessage } from '../../utils/customerManagement.js';
import { money } from '../../utils/catalog.js';

function ReadOnlyOrder({ role, customerId, id, service, close }) {
  const resource = useApiResource(useCallback(signal => service.getCustomerOrder(role, customerId, id, { signal }), [role, customerId, id, service]));
  if (resource.loading) return <div className="customers-loading" role="status" aria-label="Loading saved order"><span /><span /></div>;
  if (resource.error) return <div className="customers-error" role="alert"><p>{customerErrorMessage(resource.error)}</p><button className="customers-button secondary" onClick={resource.retry}>Retry saved order</button><button className="customers-button secondary" onClick={close}>Close saved order</button></div>;
  const order = resource.data;
  return <section className="customer-saved-order" aria-label={`Saved order ${order.id}`}><div className="customers-section-heading"><h4>Order #{order.id}</h4><button className="customers-button secondary" onClick={close}>Close saved order</button></div>
    <p>{orderDateLabel(order.date)} UTC · {paymentMethodLabel(order.paymentMethod)}</p><p><OrderStatusBadge value={order.status} /> <OrderStatusBadge value={order.paymentStatus} /></p>
    <p className="customers-note">Read-only saved order values. Current catalog prices are never used.</p>
    {!!order.items.length && <div className="customers-table-scroll" role="region" aria-label="Customer saved product items" tabIndex={0}><table className="customers-table"><thead><tr>{['Product', 'Quantity', 'Original price', 'Discount', 'Unit price', 'Line total'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{order.items.map(item => <tr key={item.productId}><th scope="row">{item.name}</th><td>{item.quantity}</td><td>{item.originalPrice == null ? 'Not provided' : money(item.originalPrice)}</td><td>{item.discount == null ? 'Not provided' : `${item.discount}%`}</td><td>{money(item.unitPrice)}</td><td>{money(item.lineTotal)}</td></tr>)}</tbody></table></div>}
    {order.bundleItems.map(bundle => <article className="customers-saved-bundle" key={bundle.bundleId}><h5>{bundle.name}</h5><p>Bundle #{bundle.bundleId} · Version {bundle.version} · Quantity {bundle.quantity}</p><p>Unit price: {money(bundle.unitPrice)} · Line total: {money(bundle.lineTotal)}</p><ul>{bundle.components.map(component => <li key={component.productId}>{component.name} · {component.quantityPerBundle} per bundle</li>)}</ul></article>)}
    <p className="customers-order-total">Saved final total: <strong>{money(order.totalAmount)}</strong></p>
  </section>;
}
export default function CustomerOrderHistory({ role, customerId, service }) {
  const history = useApiResource(useCallback(signal => service.getCustomerOrders(role, customerId, { signal }), [service, role, customerId]));
  const [page, setPage] = useState(1), [selected, setSelected] = useState(null);
  const reload = () => { setPage(1); setSelected(null); history.retry(); };
  return <section className="customer-order-history"><div className="customers-section-heading"><h3>Order history</h3><button className="customers-button secondary" disabled={history.loading} onClick={reload}>Reload order history</button></div>
    <p className="customers-note">All backend order pages are loaded before filtering by this customer's ID. Pages below show only this customer's matching orders.</p>
    {history.loading ? <div className="customers-loading" role="status" aria-label="Loading customer order history"><span /><span /></div> : history.error ? <div className="customers-error" role="alert"><p>{customerErrorMessage(history.error)}</p><button className="customers-button secondary" onClick={reload}>Retry order history</button></div> : <>
      <p className="customers-history-count" role="status">{history.data.length} orders for this customer</p>
      {!history.data.length ? <p className="customers-empty">This customer has no orders.</p> : <><div className="customers-table-scroll" role="region" aria-label="Customer orders" tabIndex={0}><table className="customers-table"><thead><tr>{['Order ID', 'Date (UTC)', 'Status', 'Payment method', 'Payment status', 'Total', 'Details'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{history.data.slice((page - 1) * 20, page * 20).map(order => <tr key={order.id}><th scope="row">#{order.id}</th><td>{orderDateLabel(order.date)}</td><td><OrderStatusBadge value={order.status} /></td><td>{paymentMethodLabel(order.paymentMethod)}</td><td><OrderStatusBadge value={order.paymentStatus} /></td><td>{money(order.totalAmount)}</td><td><button className="customers-button secondary" aria-label={`View saved order ${order.id}`} onClick={() => setSelected(order.id)}>View</button></td></tr>)}</tbody></table></div>
        <nav className="customers-pagination" aria-label="Customer order pages"><button className="customers-button secondary" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous orders</button><span>Page {page} of {Math.ceil(history.data.length / 20)}</span><button className="customers-button secondary" disabled={page * 20 >= history.data.length} onClick={() => setPage(value => value + 1)}>Next orders</button></nav></>}
      {selected !== null && <ReadOnlyOrder key={selected} role={role} customerId={customerId} id={selected} service={service} close={() => setSelected(null)} />}
    </>}
  </section>;
}
