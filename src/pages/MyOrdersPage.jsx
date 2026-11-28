import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import useApiResource from '../hooks/useApiResource.js';
import OrderStatusBadge from '../components/dashboard/OrderStatusBadge.jsx';
import { money } from '../utils/catalog.js';
import { orderDateLabel, paymentMethodLabel } from '../utils/orderManagement.js';
import '../styles/dashboard/orders.css';
import '../styles/customer-orders.css';

function ItemCount({ id, service }) {
  const load = useCallback(signal => service.getOrder(id, { signal }), [id, service]);
  const resource = useApiResource(load);
  if (resource.loading) return <span aria-label="Loading item count">…</span>;
  if (resource.error) return <span>Unavailable <button type="button" className="customer-orders-text-button" onClick={resource.retry} aria-label={`Retry item count for order ${id}`}>Retry</button></span>;
  return resource.data.itemCount;
}

export function OrderLoading() {
  return <div className="customer-orders-loading" role="status" aria-label="Loading orders">
    {[0, 1, 2].map(index => <div key={index} className="customer-orders-skeleton" />)}
  </div>;
}

export function OrderError({ error, retry }) {
  const missing = error.status === 404;
  return <div className="customer-orders-state" role="alert">
    <h2>{missing ? 'Order not found' : 'Orders could not load'}</h2>
    <p>{missing ? 'This order is unavailable or does not belong to your account.' : error.status === 403 ? 'You do not have permission to view these orders.' : 'Please try again. Your saved orders have not been changed.'}</p>
    <button type="button" className="button button-navy" onClick={retry}>Retry</button>
  </div>;
}

export default function MyOrdersPage({ service }) {
  const load = useCallback(signal => service.getOrders({ signal }), [service]);
  const resource = useApiResource(load);
  const [page, setPage] = useState(1);
  const orders = resource.data || [];
  const totalPages = Math.max(1, Math.ceil(orders.length / 10));
  const currentPage = Math.min(page, totalPages);
  const visible = orders.slice((currentPage - 1) * 10, currentPage * 10);
  return <section className="container customer-orders" aria-labelledby="my-orders-heading">
    <h1 id="my-orders-heading">My Orders</h1><p>Your purchases and saved order details.</p>
    {resource.loading ? <OrderLoading /> : resource.error ? <OrderError error={resource.error} retry={resource.retry} /> : !orders.length ?
      <div className="customer-orders-state"><h2>No orders yet</h2><p>Your orders will appear here after checkout.</p><Link to="/shop" className="button button-navy">Continue Shopping</Link></div> : <>
        <p className="customer-orders-note">Item counts include purchased product quantities and bundle quantities.</p>
        <div className="customer-orders-list">
          {visible.map(order => <article className="customer-orders-card" key={order.id} aria-label={`Order ${order.id}`}>
            <div className="customer-orders-card-heading"><h2>Order #{order.id}</h2><time dateTime={order.date}>{orderDateLabel(order.date)}</time></div>
            <dl className="customer-orders-summary">
              <div><dt>Order status</dt><dd><OrderStatusBadge value={order.status} /></dd></div>
              <div><dt>Payment method</dt><dd>{paymentMethodLabel(order.paymentMethod)}</dd></div>
              <div><dt>Payment status</dt><dd><OrderStatusBadge value={order.paymentStatus} /></dd></div>
              <div><dt>Items</dt><dd><ItemCount id={order.id} service={service} /></dd></div>
              <div><dt>Total amount</dt><dd><strong>{money(order.totalAmount)}</strong></dd></div>
            </dl>
            <Link className="button button-navy" to={`/account/orders/${order.id}`} aria-label={`View details for order ${order.id}`}>View Details</Link>
          </article>)}
        </div>
        {totalPages > 1 && <nav className="customer-orders-pagination" aria-label="Order history pages">
          <button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
          <span aria-live="polite">Page {currentPage} of {totalPages}</span>
          <button type="button" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>Next</button>
        </nav>}
      </>}
  </section>;
}
