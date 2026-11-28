import { useEffect, useRef, useState } from 'react';
import { bundleManagementError } from '../../utils/bundleManagement.js';

export default function BundleManagementConfirmation({ bundle, mode, image, service, onSuccess, onCancel, onBusyChange, onUncertain }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(null), [acknowledged, setAcknowledged] = useState(false);
  const lock = useRef(false), controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  const label = mode === 'delete' ? 'Delete bundle' : mode === 'imageDelete' ? 'Remove secondary image' : bundle.isActive ? 'Disable bundle' : 'Enable bundle';
  async function confirm() {
    if (lock.current || error?.outcomeUnknown || error?.code === 'BUNDLE_CONFLICT' || mode === 'delete' && !acknowledged) return;
    lock.current = true; setBusy(true); onBusyChange(true); setError(null); controller.current = new AbortController(); const signal = controller.current.signal;
    try {
      const result = mode === 'delete' ? await service.removeBundle(bundle.id, { signal }) : mode === 'imageDelete' ? await service.removeImage(bundle.id, image.id, { signal }) : await service.setBundleActive(bundle.id, !bundle.isActive, { signal });
      if (!signal.aborted) onSuccess(result.message || (typeof result.data === 'string' ? result.data : `${label} completed.`), mode === 'delete' ? null : bundle.id);
    } catch (failure) { if (!signal.aborted) { setError(failure); if (failure.outcomeUnknown || failure.code === 'BUNDLE_CONFLICT') onUncertain(); } }
    finally { lock.current = false; if (!signal.aborted) { setBusy(false); onBusyChange(false); } }
  }
  return <div className="bundle-management-confirmation" aria-busy={busy}><p>{label}: <strong>{bundle.name}</strong>?</p>
    {mode === 'delete' ? <><p>Deletion is irreversible. The bundle, component links, secondary-image records and account cart/wishlist bundle entries are removed. Products, product stock and saved order snapshots remain intact. Historical image references are preserved by the backend.</p><label className="bundle-management-checkbox"><input name="acknowledgeDelete" type="checkbox" checked={acknowledged} disabled={busy} onChange={event => setAcknowledged(event.target.checked)} />I understand that saved account cart and wishlist bundle entries will be removed.</label></> : mode === 'imageDelete' ? <p>Remove saved secondary image #{image.id}. The main image, components, products and orders are unchanged.</p> : <p>{bundle.isActive ? 'Disabling removes the bundle from public listings, home and public details. Existing orders remain unchanged; account cart/wishlist entries remain but cannot be purchased while unavailable.' : 'Enabling requires an active category, valid active components and a future or cleared expiry date. Stock is not required: zero stock produces ComingSoon.'} No product stock is modified.</p>}
    {error && <div className="bundle-management-error" role="alert"><p>{bundleManagementError(error)}</p>{error.code && <small>Error: {error.code}</small>}</div>}
    <div className="bundle-management-actions"><button className="bundle-management-button secondary" disabled={busy} onClick={onCancel}>Cancel</button><button className="bundle-management-button" disabled={busy || error?.outcomeUnknown || error?.code === 'BUNDLE_CONFLICT' || mode === 'delete' && !acknowledged} onClick={confirm}>{busy ? 'Updating bundle…' : label}</button></div>
  </div>;
}
