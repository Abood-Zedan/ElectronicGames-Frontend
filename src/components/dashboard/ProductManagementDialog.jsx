import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';

export default function ProductManagementDialog({ title, description, busy, onClose, children }) {
  return <Dialog.Root open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="products-dialog-overlay" />
      <Dialog.Content className="products-dialog" onEscapeKeyDown={event => { if (busy) event.preventDefault(); }} onPointerDownOutside={event => { if (busy) event.preventDefault(); }}>
        <div className="products-dialog-heading"><Dialog.Title>{title}</Dialog.Title>
          <button type="button" className="products-icon-button" aria-label="Close product dialog" disabled={busy} onClick={onClose}><X size={20} /></button></div>
        <Dialog.Description className="products-note">{description}</Dialog.Description>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
