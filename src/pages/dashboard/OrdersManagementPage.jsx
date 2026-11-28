import { useCallback, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import useApiResource from '../../hooks/useApiResource.js';
import Modal from '../../components/ui/Modal.jsx';
import ManagedOrderDetails from '../../components/dashboard/ManagedOrderDetails.jsx';
import OrderStatusBadge from '../../components/dashboard/OrderStatusBadge.jsx';
import { orderStatuses } from '../../adapters/dashboardOverviewAdapter.js';
import { paymentMethods, paymentStatuses } from '../../adapters/adminOrderAdapter.js';
import { emptyOrderFilters, orderDateLabel, orderErrorMessage, orderQuery, paymentMethodLabel } from '../../utils/orderManagement.js';
import { money } from '../../utils/catalog.js';
import '../../styles/dashboard/orders.css';

function ResourceError({ resource, label }) {
  return <div className="orders-error" role="alert"><p>{orderErrorMessage(resource.error)}</p><button className="orders-button secondary" onClick={resource.retry}>Retry {label}</button></div>;
}
function Loading({ label }) {
  return <div className="orders-loading" role="status" aria-label={`Loading ${label}`}>{Array.from({ length: 4 }, (_, index) => <span key={index} />)}</div>;
}
export default function OrdersManagementPage({ service }) {
  const [filters, setFilters] = useState(emptyOrderFilters), [draft, setDraft] = useState(emptyOrderFilters), [page, setPage] = useState(1);
  const [filterError, setFilterError] = useState(''), [selectedId, setSelectedId] = useState(null), [busy, setBusy] = useState(false);
  const orders = useApiResource(useCallback(signal => service.getOrders(filters, page, { signal }), [service, filters, page]));
  const statistics = useApiResource(useCallback(signal => service.getStatistics({ signal }), [service]));
  const refresh = () => { orders.retry(); statistics.retry(); };
  const reset = () => { setDraft(emptyOrderFilters); setFilters(emptyOrderFilters); setPage(1); setFilterError(''); };
  const submit = event => { event.preventDefault(); try { orderQuery(draft); setFilters({ ...draft }); setPage(1); setFilterError(''); } catch (error) { setFilterError(error.message); } };
  const change = event => { const { name, value } = event.target; setDraft(current => ({ ...current, [name]: value })); };
  const select = (label, name, values) => <label>{label}<select name={name} value={draft[name]} onChange={change}><option value="">All</option>{values.map(value => <option key={value} value={value}>{name === 'paymentMethod' ? paymentMethodLabel(value) : value}</option>)}</select></label>;
  return <div className="orders-management">
    <div className="orders-page-heading"><div><span className="dashboard-eyebrow">Order workspace</span><h1>Orders Management</h1><p>Review orders, saved purchase information and supported fulfillment actions.</p></div><button className="orders-button secondary" onClick={refresh} disabled={busy || orders.loading}><RefreshCw size={16} />Refresh orders</button></div>
    <section className="orders-panel" aria-label="All-time order statistics"><h2>All-time order statistics</h2><p className="orders-note">These backend totals include all orders and are independent of table filters.</p>
      {statistics.loading ? <Loading label="order statistics" /> : statistics.error ? <ResourceError resource={statistics} label="statistics" /> : <dl className="orders-statistics">{[['totalOrders', 'Total orders'], ...orderStatuses.map(value => [value.toLowerCase() + 'Orders', value]), ['totalRevenue', 'Paid revenue']].map(([field, label]) => <div key={field}><dt>{label}</dt><dd>{field === 'totalRevenue' ? money(statistics.data[field]) : statistics.data[field]}</dd></div>)}</dl>}
    </section>
    <section className="orders-panel" aria-label="Orders list">
      <form className="orders-filters" onSubmit={submit}>{select('Order status', 'status', orderStatuses)}{select('Payment method', 'paymentMethod', paymentMethods)}{select('Payment status', 'paymentStatus', paymentStatuses)}<label>From<input name="from" type="date" value={draft.from} onChange={change} /></label><label>To<input name="to" type="date" value={draft.to} onChange={change} /></label><div className="orders-actions"><button className="orders-button" type="submit">Apply filters</button><button className="orders-button secondary" type="button" onClick={reset}>Reset filters</button></div></form>
      {filterError && <p className="orders-error" role="alert">{filterError}</p>}<p className="orders-note">Server-side filtering across all orders. Date ranges include both days (UTC). Customer and order-ID search are not supported by the list endpoint.</p>
      {orders.loading ? <Loading label="orders" /> : orders.error ? <ResourceError resource={orders} label="orders" /> : <>
        <p className="orders-count" role="status">{orders.data.totalCount} matching orders · Page {orders.data.page} of {Math.max(1, Math.ceil(orders.data.totalCount / orders.data.pageSize))}</p>
        {!orders.data.items.length ? <div className="orders-empty"><h2>No orders to display</h2><p>No orders were returned for this page and these filters.</p><button className="orders-button secondary" onClick={reset}>Reset filters</button></div> : <div className="orders-table-scroll" role="region" aria-label="Orders table" tabIndex={0}><table className="orders-table"><caption className="sr-only">Orders, newest first. Dates are shown in UTC.</caption><thead><tr>{['Order ID', 'Customer', 'Order date (UTC)', 'Total amount', 'Payment method', 'Payment status', 'Order status', 'Actions'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{orders.data.items.map(order => <tr key={order.id}><th scope="row">#{order.id}</th><td>{order.customerName?.trim() || 'Not provided'}</td><td><time dateTime={order.date}>{orderDateLabel(order.date)}</time></td><td>{money(order.totalAmount)}</td><td>{paymentMethodLabel(order.paymentMethod)}</td><td><OrderStatusBadge value={order.paymentStatus} /></td><td><OrderStatusBadge value={order.status} /></td><td><button className="orders-button secondary" aria-label={`View order ${order.id}`} onClick={() => setSelectedId(order.id)}>View details</button></td></tr>)}</tbody></table></div>}
        <nav className="orders-pagination" aria-label="Order pages"><button className="orders-button secondary" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous page</button><button className="orders-button secondary" disabled={page * orders.data.pageSize >= orders.data.totalCount} onClick={() => setPage(value => value + 1)}>Next page</button></nav>
      </>}
    </section>
    <Modal open={selectedId !== null} onOpenChange={open => { if (!open && !busy) setSelectedId(null); }} title="Order details" description="Review saved order information and fulfillment status.">{selectedId !== null && <ManagedOrderDetails key={selectedId} id={selectedId} service={service} onUpdated={refresh} onBusyChange={setBusy} />}</Modal>
  </div>;
}
