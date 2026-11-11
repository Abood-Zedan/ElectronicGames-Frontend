import { useEffect, useRef, useState } from "react";
import { Check, ShoppingCart } from "lucide-react";
import { useStore } from "../../context/StoreContext";

export default function PurchaseButton({
  item,
  disabled = false,
  className = "button button-navy",
  label = "Add to cart",
}) {
  const { addToCart, getAvailableQuantity, notify } = useStore();
  const [status, setStatus] = useState("idle");
  const locked = useRef(false);
  const timer = useRef();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(timer.current);
    };
  }, []);

  async function purchase() {
    if (locked.current || disabled || getAvailableQuantity(item) <= 0) return;
    locked.current = true;
    setStatus("pending");
    try {
      await addToCart(item);
      if (!mounted.current) return;
      setStatus("added");
      timer.current = setTimeout(() => {
        locked.current = false;
        setStatus("idle");
      }, 1200);
    } catch {
      if (!mounted.current) return;
      locked.current = false;
      setStatus("idle");
      notify("Could not add this selection. Please try again.");
    }
  }

  const Icon = status === "added" ? Check : ShoppingCart;
  const text =
    status === "added" ? "Added" : status === "pending" ? "Adding…" : label;
  return (
    <button
      type="button"
      className={`${className} purchase-button`}
      data-purchase-state={status}
      disabled={
        disabled || getAvailableQuantity(item) <= 0 || status !== "idle"
      }
      aria-busy={status === "pending"}
      aria-label={
        status === "added"
          ? `${item.name} added to cart`
          : `Add ${item.name}${item.type === "bundle" ? " bundle" : ""} to cart`
      }
      onClick={purchase}
    >
      <Icon size={18} aria-hidden="true" />
      <span>{text}</span>
    </button>
  );
}
