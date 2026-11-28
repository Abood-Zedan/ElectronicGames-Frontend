import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useRef } from "react";
export default function Modal({
  open,
  onOpenChange,
  title,
  description,
  drawer = false,
  preventClose = false,
  children,
}) {
  const returnFocus = useRef(null);
  return (
    <Dialog.Root open={open} onOpenChange={value => { if (!preventClose) onOpenChange(value); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="modal-overlay" />
        <Dialog.Content
          className={drawer ? "modal-content drawer" : "modal-content"}
          onEscapeKeyDown={event => { if (preventClose) event.preventDefault(); }}
          onInteractOutside={event => { if (preventClose) event.preventDefault(); }}
          onOpenAutoFocus={() => {
            returnFocus.current = document.activeElement;
          }}
          onCloseAutoFocus={(event) => {
            if (returnFocus.current?.isConnected) {
              event.preventDefault();
              returnFocus.current.focus();
            }
          }}
        >
          <div className="modal-heading">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close className="icon-button" aria-label="Close dialog" disabled={preventClose}>
              <X size={22} />
            </Dialog.Close>
          </div>
          <Dialog.Description className="modal-description">
            {description}
          </Dialog.Description>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
