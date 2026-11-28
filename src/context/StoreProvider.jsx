import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { usePublicCatalog } from "./PublicCatalogContext";
import {
  initialStore,
  createStoreReducer,
} from "../utils/store";
import {
  bundleCartKey,
  getMaximumCartQuantity,
  createOrderItems,
} from "../utils/bundles";
import { StoreContext } from "./StoreContext";
import { useAuth } from "./AuthContext";
import CustomerStoreProvider from "./CustomerStoreProvider";
const key = "electronicgames.store.v1";

function readStore() {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    // An asynchronous catalog must never prune persisted snapshots while loading or offline.
    return { cart: Object.fromEntries(Object.entries(value?.cart || {}).filter(([, count]) => Number.isInteger(count) && count > 0)),
      wishlist: [...new Set(Array.isArray(value?.wishlist) ? value.wishlist.filter(id => typeof id === 'string' || Number.isSafeInteger(id)) : [])],
      ...(value?.bundleVersions ? { bundleVersions: value.bundleVersions } : {}) };
  } catch {
    return initialStore;
  }
}
function GuestStoreProvider({ children }) {
  const { lookup: { products, bundles } } = usePublicCatalog();
  const reducer = createStoreReducer(products, bundles);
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
    dispatch({ type: "add", id: itemKey(item), version: item.type === "bundle" ? item.version : undefined });
    notify(item.name + " added to your cart");
  }
  function toggleWish(item) {
    const id = itemKey(item);
    dispatch({ type: "wish", id });
    notify(
      state.wishlist.includes(id)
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

export default function StoreProvider({ children, shoppingService }) {
  const auth = useAuth();
  if (auth?.user?.roles.includes('Customer')) return <CustomerStoreProvider key={auth.session.token} service={shoppingService}>{children}</CustomerStoreProvider>;
  return <GuestStoreProvider key={auth?.user?.id || 'guest'}>{children}</GuestStoreProvider>;
}
