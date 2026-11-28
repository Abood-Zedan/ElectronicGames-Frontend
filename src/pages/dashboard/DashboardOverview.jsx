import { useCallback } from 'react';
import { ArrowUpRight, Boxes, FolderTree, Package, ShieldCheck, Tags, Users } from 'lucide-react';
import { Link } from 'react-router';
import { useAuth } from '../../context/AuthContext.js';
import useApiResource from '../../hooks/useApiResource.js';
import { dashboardNavigation } from '../../config/dashboardNavigation.js';
import { money } from '../../utils/catalog.js';
import OverviewResource from '../../components/dashboard/OverviewResource.jsx';
import { OverviewOrderSummary, OverviewRecentOrders } from '../../components/dashboard/OverviewOrders.jsx';
import '../../styles/dashboard/overview.css';

const number = value => new Intl.NumberFormat('en-GB').format(value);
function CatalogStat({ label, resource, icon, description, select = value => value }) {
  const Icon = icon;
  return <section className="overview-stat" aria-label={label}>
    <div className="overview-stat-heading"><h2>{label}</h2><Icon size={20} aria-hidden="true" /></div>
    <OverviewResource resource={resource} label={label.toLowerCase()}>{data => <>
      <strong className="overview-stat-value">{number(select(data))}</strong>
      <p>{description || (select(data) === 0 ? 'No records yet.' : 'Across the store')}</p>
    </>}</OverviewResource>
  </section>;
}

export default function DashboardOverview({ role, service }) {
  const { user } = useAuth();
  const name = typeof user.name === 'string' ? user.name.trim() : '';
  const statistics = useApiResource(useCallback(signal => service.getStatistics({ signal }), [service]));
  const recentOrders = useApiResource(useCallback(signal => service.getRecentOrders({ signal }), [service]));
  const inventory = useApiResource(useCallback(signal => service.getInventory({ signal }), [service]));
  const categories = useApiResource(useCallback(signal => service.getCategoryCount({ signal }), [service]));
  const brands = useApiResource(useCallback(signal => service.getBrandCount({ signal }), [service]));
  const bundles = useApiResource(useCallback(signal => service.getBundleCount({ signal }), [service]));
  const customers = useApiResource(useCallback(signal => service.getCustomerCount(role, { signal }), [service, role]));
  const navigation = dashboardNavigation[role];
  const shortcuts = navigation.sections.filter(section => ['products', 'orders', 'categories', 'brands', 'bundles', 'admin-management'].includes(section.path));
  return <div className="dashboard-overview">
    <section className="dashboard-welcome" aria-labelledby="dashboard-welcome-title">
    <span className="dashboard-eyebrow"><ShieldCheck size={16} aria-hidden="true" />{role} workspace</span>
    <h1 id="dashboard-welcome-title">{name ? `Welcome, ${name}.` : 'Welcome to your dashboard.'}</h1>
    <p>Here’s an overview of your store performance.</p>
    </section>
    <div className="overview-stat-grid">
      <CatalogStat label="Total Products" resource={inventory} icon={Package} select={data => data.totalProducts} />
      <CatalogStat label="Total Categories" resource={categories} icon={FolderTree} />
      <CatalogStat label="Total Brands" resource={brands} icon={Tags} />
      <CatalogStat label="Total Bundles" resource={bundles} icon={Boxes} />
      <CatalogStat label={role === 'SuperAdmin' ? 'Total Customers' : 'Customers with orders'} resource={customers} icon={Users}
        description={role === 'SuperAdmin' ? 'Customer accounts, including those without orders. Administrative accounts excluded.' : 'Only customer accounts associated with orders.'} />
    </div>
    <section className="overview-panel" aria-labelledby="overview-orders-title">
      <div className="overview-panel-heading"><h2 id="overview-orders-title">Orders & revenue</h2><span>All time</span></div>
      <OverviewResource resource={statistics} label="order statistics">{data => <>
        <div className="overview-order-metrics">
          {[['Total Orders', data.totalOrders], ['Pending Orders', data.pendingOrders], ['Delivered Orders', data.deliveredOrders], ['Canceled Orders', data.canceledOrders], ['Total Revenue', money(data.totalRevenue)]].map(([label, value]) =>
            <div className="overview-order-metric" key={label}><h3>{label}</h3><strong>{typeof value === 'number' ? number(value) : value}</strong></div>)}
        </div>
        <p className="overview-note">Revenue includes paid orders only.</p>
        <OverviewOrderSummary statistics={data} />
      </>}</OverviewResource>
    </section>
    <div className="overview-detail-grid">
      <section className="overview-panel" aria-labelledby="overview-inventory-title">
        <div className="overview-panel-heading"><h2 id="overview-inventory-title">Inventory summary</h2><Package size={20} aria-hidden="true" /></div>
        <OverviewResource resource={inventory} label="inventory">{data => data.totalProducts === 0 ? <p className="overview-empty">No products in the catalog yet.</p> : <>
          <p className="overview-note">Product counts by recorded stock quantity.</p>
          <div className="overview-stock-metrics"><div><span>Products with stock</span><strong>{number(data.withStock)}</strong></div><div><span>Zero-stock products</span><strong>{number(data.zeroStock)}</strong></div></div>
          <div className="overview-bar overview-stock-bar" role="img" aria-label={`${number(data.withStock)} products with stock and ${number(data.zeroStock)} zero-stock products`}>
            <span style={{ width: `${data.withStock / data.totalProducts * 100}%` }} /><span className="is-coral" style={{ width: `${data.zeroStock / data.totalProducts * 100}%` }} />
          </div>
        </>}</OverviewResource>
      </section>
      <section className="overview-panel" aria-labelledby="overview-shortcuts-title">
        <div className="overview-panel-heading"><h2 id="overview-shortcuts-title">Quick navigation</h2></div>
        <nav className="overview-shortcuts" aria-label="Overview shortcuts">
          {shortcuts.map(section => <Link key={section.path} to={`${navigation.base}/${section.path}`}><section.icon size={17} aria-hidden="true" /><span>{section.label}</span><ArrowUpRight size={16} aria-hidden="true" /></Link>)}
        </nav>
      </section>
    </div>
    <section className="overview-panel" aria-labelledby="overview-recent-title">
      <div className="overview-panel-heading"><h2 id="overview-recent-title">Recent orders</h2><span>Latest 5</span></div>
      <OverviewResource resource={recentOrders} label="recent orders">{data => <OverviewRecentOrders orders={data} />}</OverviewResource>
    </section>
  </div>;
}
