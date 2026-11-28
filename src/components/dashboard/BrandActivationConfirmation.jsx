import { useEffect, useRef, useState } from 'react';
import { brandErrorMessage } from '../../utils/brandManagement.js';

export default function BrandActivationConfirmation({ brand,active,service,onSuccess,onCancel,onBusyChange,onUncertain }) {
  const [busy,setBusy] = useState(false), [error,setError] = useState(null);
  const lock = useRef(false), controller = useRef(null);
  useEffect(() => () => controller.current?.abort(),[]);
  async function confirm() {
    if (lock.current || error?.outcomeUnknown) return;
    lock.current = true; setBusy(true); onBusyChange(true); setError(null);
    controller.current = new AbortController(); const signal = controller.current.signal;
    try {
      await service.setBrandActive(brand.id,active,{ signal });
      if (!signal.aborted) onSuccess(active ? 'Brand enabled successfully.' : 'Brand disabled successfully.');
    } catch (failure) {
      if (!signal.aborted) { setError(failure); if (failure.outcomeUnknown) onUncertain(); }
    } finally {
      lock.current = false;
      if (!signal.aborted) { setBusy(false); onBusyChange(false); }
    }
  }
  return <div className="brand-activation-confirmation" aria-busy={busy}>
    <p>{active ? 'Enable' : 'Disable'} <strong>{brand.name}</strong>?</p>
    <p className="brands-note">{active ? 'The brand will be available in public brand listings and brand-specific routes.' : 'The brand will be hidden from public brand listings and its public details/products routes will be unavailable. This does not guarantee hiding products from general product listings.'}</p>
    <p className="brands-note">Products, product brand IDs and category associations will be preserved.</p>
    {error && <div className="brands-error" role="alert"><p>{brandErrorMessage(error)}</p>{error.code && <small>Error: {error.code}</small>}</div>}
    <div className="brands-form-actions"><button className="brands-button secondary" disabled={busy} onClick={onCancel}>Cancel</button>
      <button className="brands-button" disabled={busy || error?.outcomeUnknown} onClick={confirm}>{busy ? 'Updating status…' : active ? 'Enable brand' : 'Disable brand'}</button></div>
  </div>;
}
