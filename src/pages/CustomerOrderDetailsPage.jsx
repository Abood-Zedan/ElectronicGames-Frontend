import { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router';
import useApiResource from '../hooks/useApiResource.js';
import OrderStatusBadge from '../components/dashboard/OrderStatusBadge.jsx';
import { OrderLoading, OrderError } from './MyOrdersPage.jsx';
import { money } from '../utils/catalog.js';
import { orderDateLabel, paymentMethodLabel } from '../utils/orderManagement.js';
import '../styles/dashboard/orders.css';
import '../styles/customer-orders.css';

function SnapshotImage({ src, name }) {
  const [failed, setFailed] = useState(false);
  return src && !failed ? <img className="customer-orders-image" src={src} alt={name} loading="lazy" onError={() => setFailed(true)} /> : null;
}

function Prices({ item, product = false }) {
  return <dl className="customer-orders-summary">
    {product && <><div><dt>Original price</dt><dd>{item.originalPrice == null ? 'Not recorded' : money(item.originalPrice)}</dd></div>
      <div><dt>Discount</dt><dd>{item.discount == null ? 'Not recorded' : `${item.discount}%`}</dd></div></>}
    <div><dt>Unit price</dt><dd>{money(item.unitPrice)}</dd></div>
    <div><dt>Quantity</dt><dd>{item.quantity}</dd></div>
    <div><dt>Line total</dt><dd><strong>{money(item.lineTotal)}</strong></dd></div>
  </dl>;
}

export default function CustomerOrderDetailsPage({ service }) {
  const { id } = useParams();
  const load = useCallback(signal => service.getOrder(id, { signal }), [id, service]);
  const resource = useApiResource(load);
  const order = resource.data;
  return <section className="container customer-orders" aria-labelledby="order-details-heading">
    <Link className="customer-orders-back" to="/account/orders">← Back to My Orders</Link>
    <h1 id="order-details-heading">{order ? `Order #${order.id}` : 'Order details'}</h1>
    {resource.loading ? <OrderLoading /> : resource.error ? <OrderError error={resource.error} retry={resource.retry} /> : <>
      <div className="customer-orders-card">
        <time dateTime={order.date}>{orderDateLabel(order.date)}</time>
        <dl className="customer-orders-summary">
          <div><dt>Order status</dt><dd><OrderStatusBadge value={order.status} /></dd></div>
          <div><dt>Payment status</dt><dd><OrderStatusBadge value={order.paymentStatus} /></dd></div>
          <div><dt>Payment method</dt><dd>{paymentMethodLabel(order.paymentMethod)}</dd></div>
          <div><dt>Delivery city</dt><dd>{order.city || 'Not recorded'}</dd></div>
          <div><dt>Delivery street</dt><dd>{order.street || 'Not recorded'}</dd></div>
        </dl>
      </div>
      <h2>Products</h2>
      {!order.items.length && <p>No regular product lines recorded.</p>}
      {order.items.map((item, index) => <article className="customer-orders-card" key={`${item.productId}-${index}`}>
        <h3>{item.name || 'Product name not recorded'}</h3><Prices item={item} product />
      </article>)}
      <h2>Bundles</h2>
      {!order.bundleItems.length && <p>No bundle lines recorded.</p>}
      {order.bundleItems.map((item, index) => <article className="customer-orders-card" key={`${item.bundleId}-${index}`}>
        <div className="customer-orders-snapshot"><SnapshotImage src={item.image} name={item.name} /><div><h3>{item.name || 'Bundle name not recorded'}</h3>{item.description && <p>{item.description}</p>}<p>Saved version: {item.version}</p></div></div>
        <Prices item={item} />
        <h4>Saved bundle components</h4>
        {!item.components.length ? <p>No component snapshots recorded.</p> : <ul className="customer-orders-components">{item.components.map((component, componentIndex) => <li key={`${component.productId}-${componentIndex}`}>
          <SnapshotImage src={component.image} name={component.name} /><span>{component.name || 'Product name not recorded'}<small>{component.quantityPerBundle} per bundle</small></span>
        </li>)}</ul>}
      </article>)}
      <div className="customer-orders-total"><span>Final order total</span><strong>{money(order.totalAmount)}</strong></div>
    </>}
  </section>;
}
