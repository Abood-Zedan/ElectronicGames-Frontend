import { useCallback, useEffect, useRef, useState } from 'react';
import useApiResource from '../../hooks/useApiResource.js';
import CustomerOrderHistory from './CustomerOrderHistory.jsx';
import CustomerAccountStatus from './CustomerAccountStatus.jsx';
import { customerErrorMessage } from '../../utils/customerManagement.js';
import { orderDateLabel } from '../../utils/orderManagement.js';

function CustomerActivationConfirmation({ customer, role, callerId, service, onCancel, onSuccess, onBusyChange, onUncertain }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(null);
  const lock = useRef(false), controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  const confirm = async () => {
    if (lock.current) return;
    lock.current = true; setBusy(true); onBusyChange(true); setError(null);
    controller.current = new AbortController(); const signal = controller.current.signal;
    try {
      const result = await service.setCustomerActive(role, customer, !customer.isActive, { callerId, signal });
      if (!signal.aborted) onSuccess(result.message || (result.isActive ? 'Account enabled successfully.' : 'Account disabled successfully.'));
    } catch (failure) {
      if (!signal.aborted) {
        setError(failure);
        if (failure.outcomeUnknown || ['USER_CONFLICT', 'NOT_CUSTOMER', 'SUPERADMIN_PROTECTED'].includes(failure.code)) onUncertain();
      }
    } finally { lock.current = false; if (!signal.aborted) { setBusy(false); onBusyChange(false); } }
  };
  return <div className="customers-confirmation" aria-busy={busy}><h4>{customer.isActive ? 'Disable' : 'Enable'} {customer.fullName || 'this customer'}?</h4>
    <p>{customer.isActive ? 'Disabling prevents new logins and causes existing tokens to be rejected on their next authenticated request.' : 'Enabling allows the customer to sign in again, subject to normal account validation.'}</p><p>Existing orders and historical data remain unchanged.</p>
    {error && <div className="customers-error" role="alert"><p>{customerErrorMessage(error)}</p>{error.code && <small>Error: {error.code}</small>}</div>}
    <div className="customers-actions"><button className="customers-button secondary" disabled={busy} onClick={onCancel}>Keep account unchanged</button><button className="customers-button" disabled={busy} onClick={confirm}>{busy ? 'Updating account…' : `Confirm ${customer.isActive ? 'disable' : 'enable'}`}</button></div>
  </div>;
}
export default function ManagedCustomerDetails({ role, callerId, id, service, onUpdated, onBusyChange }) {
  const resource = useApiResource(useCallback(signal => service.getCustomer(role, id, { signal }), [role, id, service]));
  const [confirming, setConfirming] = useState(false), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [uncertainData, setUncertainData] = useState(null);
  const uncertain = Boolean(uncertainData && (resource.loading || resource.error || resource.data === uncertainData));
  const busyChange = value => { setBusy(value); onBusyChange(value); };
  const reload = () => { setConfirming(false); resource.retry(); };
  if (resource.loading) return <div className="customers-loading" role="status" aria-label="Loading customer details"><span /><span /><span /></div>;
  if (resource.error) return <div className="customers-error" role="alert"><p>{customerErrorMessage(resource.error)}</p><button className="customers-button secondary" onClick={resource.retry}>Retry customer details</button></div>;
  const customer = resource.data, managed = role === 'SuperAdmin';
  const field = (label, value) => <div><dt>{label}</dt><dd>{value?.trim() || 'Not provided'}</dd></div>;
  return <div className="customers-details">
    {message && <p className="customers-feedback" role="status">{message}</p>}{uncertain && <p className="customers-error" role="alert">The account may have changed. Reload customer details before another update.</p>}
    <section><h3>Personal information</h3><dl className="customers-fields">{field('Full name', customer.fullName)}{field('Phone', customer.phoneNumber)}{field('Email', customer.email)}{managed && field('Registered (UTC)', orderDateLabel(customer.createdAt))}</dl></section>
    {managed && <section><h3>Address information</h3><dl className="customers-fields">{field('City', customer.city)}{field('Street', customer.street)}</dl></section>}
    <section><h3>Account information</h3><dl className="customers-fields">{field('User ID', customer.id)}{managed && <>{field('Roles', customer.roles.join(', '))}<div><dt>Account status</dt><dd><CustomerAccountStatus active={customer.isActive} /></dd></div></>}</dl>
      {!managed && <p className="customers-note">The Admin API supplies customer contacts with orders. It does not return address, registration date, role fields or activation status. Account activation is restricted to SuperAdmin.</p>}
      <div className="customers-actions"><button className="customers-button secondary" disabled={busy} onClick={reload}>Reload customer details</button>{managed && customer.id !== callerId && !confirming && <button className="customers-button" disabled={uncertain} onClick={() => setConfirming(true)}>{customer.isActive ? 'Disable customer' : 'Enable customer'}</button>}</div>
      {confirming && !uncertain && <CustomerActivationConfirmation {...{ customer, role, callerId, service }} onBusyChange={busyChange} onCancel={() => setConfirming(false)} onUncertain={() => { setUncertainData(customer); setConfirming(false); }} onSuccess={text => { setMessage(text); reload(); onUpdated(); }} />}
    </section>
    <CustomerOrderHistory role={role} customerId={id} service={service} />
  </div>;
}
