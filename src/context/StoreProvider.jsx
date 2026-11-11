import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { products } from "../mocks/catalog";
import { bundles } from "../mocks/bundles";
import {
  initialStore,
  sanitizeStore,
  createStoreReducer,
} from "../utils/store";
import {
  bundleCartKey,
  getMaximumCartQuantity,
  createOrderItems,
} from "../utils/bundles";
import { StoreContext } from "./StoreContext";
const key = "electronicgames.store.v1";
const reducer = createStoreReducer(products, bundles);
function readStore() {
  try {
    return sanitizeStore(
      JSON.parse(localStorage.getItem(key)),
      products,
      bundles,
    );
  } catch {
    return initialStore;
  }
}
export default function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, undefined, readStore);
  const [notice, setNotice] = useState("");
  const timer = useRef();
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      /* Preserve memory state if storage is unavailable. */
    }
  }, [state]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const notify = useCallback((message) => {
    setNotice(message);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(""), 3000);
  }, []);
  function itemKey(item) {
    return item.type === "bundle" ? bundleCartKey(item.id) : item.id;
  }
  function getMaximumQuantity(item) {
    return getMaximumCartQuantity(itemKey(item), state.cart, products, bundles);
  }
  function getAvailableQuantity(item) {
    return Math.max(
      0,
      getMaximumQuantity(item) - (state.cart[itemKey(item)] || 0),
    );
  }
  function addToCart(item) {
    if (getAvailableQuantity(item) <= 0) {
      notify("No more available stock for this selection.");
      return;
    }
    dispatch({ type: "add", id: itemKey(item) });
    notify(item.name + " added to your cart");
  }
  function toggleWish(product) {
    dispatch({ type: "wish", id: product.id });
    notify(
      state.wishlist.includes(product.id)
        ? "Removed from wishlist"
        : "Saved to your wishlist",
    );
  }
  const orderItems = createOrderItems(state.cart, products, bundles);
  return (
    <StoreContext.Provider
      value={{
        ...state,
        dispatch,
        notify,
        addToCart,
        toggleWish,
        getAvailableQuantity,
        getMaximumQuantity,
        orderItems,
      }}
    >
      {children}
      <div
        className={`toast ${notice ? "visible" : ""}`}
        role="status"
        aria-live="polite"
      >
        {notice}
      </div>
    </StoreContext.Provider>
  );
}
