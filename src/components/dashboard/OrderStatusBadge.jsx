const tones = {
  Pending: 'amber', Approved: 'blue', Shipped: 'purple', Delivered: 'green', Canceled: 'red',
  Paid: 'green', Failed: 'red', Refunded: 'purple',
};

export default function OrderStatusBadge({ value }) {
  return <span className={`orders-status orders-status--${tones[value] || 'neutral'}`}>{value}</span>;
}
