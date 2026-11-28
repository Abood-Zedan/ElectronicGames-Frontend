import { money } from '../../utils/catalog.js';
import { orderStatuses } from '../../adapters/dashboardOverviewAdapter.js';

const number = value => new Intl.NumberFormat('en-GB').format(value);
export function OverviewOrderSummary({ statistics }) {
  if (statistics.totalOrders === 0) return <p className="overview-empty">No orders have been placed yet.</p>;
  return <div className="overview-status-chart" aria-label="Orders by status">
    {orderStatuses.map(status => {
      const count = statistics[status.toLowerCase() + 'Orders'];
      return <div className="overview-status-row" key={status}>
        <div><span>{status}</span><strong>{number(count)}</strong></div>
        <div className="overview-bar" role="img" aria-label={`${status}: ${number(count)} of ${number(statistics.totalOrders)} orders`}>
          <span className={status === 'Canceled' ? 'is-coral' : ''} style={{ width: `${count / statistics.totalOrders * 100}%` }} />
        </div>
      </div>;
    })}
  </div>;
}

function StatusBadge({ value }) {
  return <span className={`overview-badge${['Canceled', 'Failed', 'Refunded'].includes(value) ? ' is-attention' : ''}`}>{value}</span>;
}

export function OverviewRecentOrders({ orders }) {
  if (!orders.length) return <p className="overview-empty">No recent orders to display.</p>;
  const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
  return <div className="overview-table-scroll" role="region" aria-label="Recent orders table" tabIndex={0}>
    <table className="overview-orders-table">
      <caption className="sr-only">Latest orders, newest first. Dates are shown in UTC.</caption>
      <thead><tr>{['Order ID', 'Customer', 'Order date (UTC)', 'Total amount', 'Payment method', 'Payment status', 'Order status'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
      <tbody>{orders.map(order => <tr key={order.id}>
        <th scope="row">#{order.id}</th><td>{order.customerName?.trim() || '—'}</td>
        <td><time dateTime={order.date}>{date.format(new Date(order.date))}</time></td><td>{money(order.total)}</td>
        <td>{order.paymentMethod}</td><td><StatusBadge value={order.paymentStatus} /></td><td><StatusBadge value={order.status} /></td>
      </tr>)}</tbody>
    </table>
  </div>;
}
