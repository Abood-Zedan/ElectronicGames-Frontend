import {
  bundleCartKey,
  getMaximumCartQuantity,
  resolveBundle,
} from "./bundles.js";
export const initialStore = { cart: {}, wishlist: [] };

function wishlistKeys(products, bundles) {
  return new Set([
    ...products.map((product) => product.id),
    ...bundles.map((bundle) => bundleCartKey(bundle.id)),
  ]);
}

export function getWishlistItems(wishlist, products, bundles = []) {
  const items = new Map([
    ...products.map((product) => [
      product.id,
      { ...product, type: "product", key: product.id },
    ]),
    ...bundles.map((bundle) => {
      const key = bundleCartKey(bundle.id);
      return [key, { ...resolveBundle(bundle, products), key }];
    }),
  ]);
  return [...new Set(wishlist)].flatMap((key) =>
    items.has(key) ? [items.get(key)] : [],
  );
}

export function sanitizeStore(value, products, bundles = []) {
  const ids = wishlistKeys(products, bundles);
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
  const ids = wishlistKeys(products, bundles);
  return function storeReducer(state, action) {
    const { id } = action;
    if (action.type === "wish") {
      if (!ids.has(id)) return state;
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
      const version = action.version;
      return { ...state, cart, ...(String(id).startsWith('bundle:') && Number.isSafeInteger(version) && version > 0
        ? { bundleVersions: { ...state.bundleVersions, [id]: version } } : {}) };
    }
    return state;
  };
}
