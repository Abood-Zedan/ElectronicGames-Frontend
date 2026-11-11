import { getMaximumCartQuantity } from "./bundles.js";
export const initialStore = { cart: {}, wishlist: [] };

export function sanitizeStore(value, products, bundles = []) {
  const ids = new Set(products.map((product) => product.id));
  const cart = {};
  for (const [key, quantity] of Object.entries(value?.cart || {})) {
    if (!Number.isInteger(quantity) || quantity <= 0) continue;
    const maximum = getMaximumCartQuantity(key, cart, products, bundles);
    if (maximum > 0) cart[key] = Math.min(quantity, maximum);
  }
  return {
    cart,
    wishlist: [
      ...new Set(Array.isArray(value?.wishlist) ? value.wishlist : []),
    ].filter((id) => ids.has(id)),
  };
}

export function createStoreReducer(products, bundles = []) {
  return function storeReducer(state, action) {
    const { id } = action;
    if (action.type === "wish") {
      if (!products.some((product) => product.id === id)) return state;
      return {
        ...state,
        wishlist: state.wishlist.includes(id)
          ? state.wishlist.filter((item) => item !== id)
          : [...state.wishlist, id],
      };
    }
    if (action.type === "add" || action.type === "quantity") {
      const requested =
        action.type === "add" ? (state.cart[id] || 0) + 1 : action.quantity;
      if (!Number.isInteger(requested) || requested < 0) return state;
      const maximum = getMaximumCartQuantity(id, state.cart, products, bundles);
      if (action.type === "add" && requested > maximum) return state;
      const cart = { ...state.cart };
      const quantity = Math.min(requested, maximum);
      if (quantity <= 0) delete cart[id];
      else cart[id] = quantity;
      return { ...state, cart };
    }
    return state;
  };
}
