import { useCallback, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import useApiResource from '../../hooks/useApiResource.js';
import { useAuth } from '../../context/AuthContext.js';
import Modal from '../../components/ui/Modal.jsx';
import ManagedCustomerDetails from '../../components/dashboard/ManagedCustomerDetails.jsx';
import CustomerAccountStatus from '../../components/dashboard/CustomerAccountStatus.jsx';
import { customerErrorMessage, customerQuery, emptyCustomerFilters, filterCustomers } from '../../utils/customerManagement.js';
import { orderDateLabel } from '../../utils/orderManagement.js';
import '../../styles/dashboard/customers.css';

export default function CustomersManagementPage({ role, service }) {
  const { user } = useAuth();
  const [filters, setFilters] = useState(emptyCustomerFilters), [draft, setDraft] = useState(emptyCustomerFilters), [page, setPage] = useState(1);
  const [filterError, setFilterError] = useState(''), [selectedId, setSelectedId] = useState(null), [busy, setBusy] = useState(false);
  const managed = role === 'SuperAdmin', requestPage = managed ? 1 : page, requestSearch = managed ? '' : filters.search;
  const resource = useApiResource(useCallback(signal => service.getCustomers(role, { page: requestPage, search: requestSearch, signal }), [role, service, requestPage, requestSearch]));
  const filtered = managed && resource.data ? filterCustomers(resource.data.items, filters) : resource.data?.items || [];
  const visible = managed ? filtered.slice((page - 1) * 20, page * 20) : filtered;
  const count = managed ? filtered.length : resource.data?.totalCount;
  const pages = Math.max(1, Math.ceil((count || 0) / 20));
  const change = event => { const { name, value } = event.target; setDraft(current => ({ ...current, [name]: value })); };
  const apply = event => { event.preventDefault(); try { customerQuery(1, draft.search); setFilters({ ...draft }); setPage(1); setFilterError(''); } catch (error) { setFilterError(error.message); } };
  const reset = () => { setDraft(emptyCustomerFilters); setFilters(emptyCustomerFilters); setPage(1); setFilterError(''); };
  const refresh = () => { setPage(1); resource.retry(); };
  return <div className="customers-management">
    <div className="customers-page-heading"><div><span className="dashboard-eyebrow">Customer workspace</span><h1>Customers Management</h1><p>{managed ? 'Customer accounts, including customers without orders. Administrative and mixed administrative accounts are excluded.' : 'Customer contacts associated with orders. Customers without orders are not available to Admin.'}</p></div><button className="customers-button secondary" onClick={refresh} disabled={busy || resource.loading}><RefreshCw size={16} />Refresh customers</button></div>
    <section className="customers-panel" aria-label="Customer accounts"><form className="customers-filters" onSubmit={apply}><label>Name, phone or email<input name="search" type="search" maxLength={100} value={draft.search} onChange={change} placeholder="Search customers" /></label>
      {managed && <><label>Account status<select name="active" value={draft.active} onChange={change}><option value="">All statuses</option><option value="active">Active</option><option value="disabled">Disabled</option></select></label><label>City<input name="city" value={draft.city} onChange={change} placeholder="Filter by city" /></label></>}
      <div className="customers-actions"><button className="customers-button" type="submit">Apply filters</button><button className="customers-button secondary" type="button" onClick={reset}>Reset filters</button></div></form>
      {filterError && <p className="customers-error" role="alert">{filterError}</p>}<p className="customers-note">{managed ? 'Client-side search, status and city filtering after the complete account collection has loaded. Customer totals never use a partial page.' : 'Server-side name, phone and email search across customers with orders. Status and city filters are unavailable in this API.'}</p>
      {resource.loading ? <div className="customers-loading" role="status" aria-label="Loading customers">{Array.from({ length: 4 }, (_, index) => <span key={index} />)}</div> : resource.error ? <div className="customers-error" role="alert"><p>{customerErrorMessage(resource.error)}</p><button className="customers-button secondary" onClick={resource.retry}>Retry customers</button></div> : <>
        <p className="customers-count" role="status">{managed ? `${count} matching of ${resource.data.totalCount} customer accounts` : `${count} matching customers with orders`} · Page {page} of {pages}</p>
        {!visible.length ? <div className="customers-empty"><h2>{managed && resource.data.totalCount > 0 || filters.search || filters.active || filters.city ? 'No matching customers' : 'No customers found'}</h2><p>{managed ? 'No customer accounts were returned for this view.' : 'No customer contacts with orders were returned for this page and search.'}</p><button className="customers-button secondary" onClick={reset}>Reset filters</button></div> : <div className="customers-table-scroll" role="region" aria-label="Customers table" tabIndex={0}><table className="customers-table"><thead><tr>{['Customer', 'Phone', 'Email', ...(managed ? ['City', 'Registered (UTC)', 'Status'] : []), 'Actions'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{visible.map(customer => <tr key={customer.id}><th scope="row">{customer.fullName.trim() || 'Not provided'}</th><td>{customer.phoneNumber?.trim() || 'Not provided'}</td><td>{customer.email?.trim() || 'Not provided'}</td>{managed && <><td>{customer.city?.trim() || 'Not provided'}</td><td><time dateTime={customer.createdAt}>{orderDateLabel(customer.createdAt)}</time></td><td><CustomerAccountStatus active={customer.isActive} /></td></>}<td><button className="customers-button secondary" aria-label={`View customer ${customer.fullName || customer.id}`} onClick={() => setSelectedId(customer.id)}>View details</button></td></tr>)}</tbody></table></div>}
        <nav className="customers-pagination" aria-label="Customer pages"><button className="customers-button secondary" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous page</button><button className="customers-button secondary" disabled={page >= pages} onClick={() => setPage(value => value + 1)}>Next page</button></nav>
      </>}
    </section>
    <Modal open={selectedId !== null} onOpenChange={open => { if (!open && !busy) setSelectedId(null); }} title="Customer details" description="Customer contact information and read-only order history.">{selectedId !== null && <ManagedCustomerDetails key={selectedId} id={selectedId} role={role} callerId={user.id} service={service} onUpdated={refresh} onBusyChange={setBusy} />}</Modal>
  </div>;
}
