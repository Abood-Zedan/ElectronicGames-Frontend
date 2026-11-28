import test from "node:test";
import assert from "node:assert/strict";
import { products } from "../src/mocks/catalog.js";
import { bundles } from "../src/mocks/bundles.js";
import {
  resolveBundle,
  getMaximumCartQuantity,
  getCartLines,
  createOrderItems,
  bundleCartKey,
} from "../src/utils/bundles.js";
import {
  createStoreReducer,
  initialStore,
  sanitizeStore,
  getWishlistItems,
} from "../src/utils/store.js";
const reduce = createStoreReducer(products, bundles);
const starterKey = bundleCartKey("playstation-starter");
const deskKey = bundleCartKey("desk-essentials");

test("bundle wishlist toggles share product state without changing cart or duplicating entries", () => {
  let state = reduce(initialStore, { type: "add", id: "ps5" });
  state = reduce(state, { type: "wish", id: "ps5" });
  state = reduce(state, { type: "wish", id: starterKey });
  assert.deepEqual(state.wishlist, ["ps5", starterKey]);
  const cart = state.cart;
  for (let i = 0; i < 4; i++) {
    state = reduce(state, { type: "wish", id: starterKey });
    assert.equal(new Set(state.wishlist).size, state.wishlist.length);
    assert.equal(state.cart, cart);
  }
  assert.deepEqual(state.wishlist, ["ps5", starterKey]);
  state = reduce(state, { type: "wish", id: starterKey });
  assert.deepEqual(state.wishlist, ["ps5"]);
  assert.equal(reduce(state, { type: "wish", id: "bundle:missing" }), state);
});

test("mixed wishlist persistence preserves bundles, removes duplicates and rejects stale keys", () => {
  const unavailableKey = bundleCartKey("dual-display");
  const state = sanitizeStore(
    JSON.parse(
      JSON.stringify({
        cart: { ps5: 2 },
        wishlist: [
          "mouse",
          starterKey,
          starterKey,
          unavailableKey,
          "missing",
          "bundle:missing",
        ],
      }),
    ),
    products,
    bundles,
  );
  assert.deepEqual(state.wishlist, ["mouse", starterKey, unavailableKey]);
  assert.deepEqual(state.cart, { ps5: 2 });
  assert.deepEqual(
    sanitizeStore(JSON.parse(JSON.stringify(state)), products, bundles),
    state,
  );
  const items = getWishlistItems(state.wishlist, products, bundles);
  assert.equal(items[0].type, "product");
  assert.equal(items[1].type, "bundle");
  assert.equal(items[1].key, starterKey);
  assert.equal(items[1].price, bundles[0].price);
  assert.equal(items[1].description, bundles[0].description);
  assert.deepEqual(
    items[1].components,
    resolveBundle(bundles[0], products).components,
  );
  assert.equal(items[2].available, false);
});

test("namespaced wishlist keys distinguish bundles from products with the same id", () => {
  const catalog = [{ ...products[0], id: bundles[0].id }];
  const reducer = createStoreReducer(catalog, bundles);
  let state = reducer(initialStore, { type: "wish", id: bundles[0].id });
  state = reducer(state, { type: "wish", id: starterKey });
  assert.deepEqual(state.wishlist, [bundles[0].id, starterKey]);
  const items = getWishlistItems(state.wishlist, catalog, bundles);
  assert.deepEqual(
    items.map((item) => item.type),
    ["product", "bundle"],
  );
  state = reducer(state, { type: "wish", id: starterKey });
  assert.deepEqual(state.wishlist, [bundles[0].id]);
});

test("bundle price and savings use actual separate-product prices", () => {
  const starter = resolveBundle(bundles[0], products);
  assert.equal(starter.combinedPrice, 2768);
  assert.equal(starter.price, 2499);
  assert.equal(starter.savings, 269);
  assert.equal(starter.savingPercent, 10);
  assert.equal(starter.availableQuantity, 10);
  assert.equal(Object.hasOwn(bundles[0], "stock"), false);
  assert.equal(Object.hasOwn(bundles[0], "stockQuantity"), false);
});
test("component quantities determine stock and unavailable bundles cannot be added", () => {
  const dual = resolveBundle(bundles[2], products);
  assert.equal(dual.components[0].quantity, 2);
  assert.equal(dual.availableQuantity, 0);
  assert.equal(dual.available, false);
  assert.deepEqual(
    reduce(initialStore, { type: "add", id: bundleCartKey(dual.id) }),
    initialStore,
  );
});
test("overlapping bundles and individual products reserve shared component inventory", () => {
  let state = initialStore;
  for (let i = 0; i < 6; i++)
    state = reduce(state, { type: "add", id: starterKey });
  for (let i = 0; i < 4; i++)
    state = reduce(state, { type: "add", id: deskKey });
  assert.equal(state.cart[starterKey], 6);
  assert.equal(state.cart[deskKey], 4);
  assert.equal(
    getMaximumCartQuantity("headset", state.cart, products, bundles),
    0,
  );
  assert.deepEqual(reduce(state, { type: "add", id: "headset" }), state);
  assert.deepEqual(reduce(state, { type: "add", id: deskKey }), state);
  state = reduce(state, { type: "quantity", id: starterKey, quantity: 5 });
  state = reduce(state, { type: "add", id: "headset" });
  assert.equal(state.cart.headset, 1);
  assert.equal(
    getMaximumCartQuantity(deskKey, state.cart, products, bundles),
    4,
  );
});
test("each bundle remains one cart/order line with all component quantities", () => {
  let state = reduce(initialStore, { type: "add", id: starterKey });
  state = reduce(state, { type: "add", id: starterKey });
  const lines = getCartLines(state.cart, products, bundles);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].type, "bundle");
  assert.equal(lines[0].quantity, 2);
  const order = createOrderItems(state.cart, products, bundles);
  assert.equal(order.length, 1);
  assert.equal(order[0].unitPrice * order[0].quantity, 4998);
  assert.equal(order[0].components.length, 3);
  assert.deepEqual(
    order[0].components.find((item) => item.productId === "headset"),
    { productId: "headset", quantityPerBundle: 1, totalQuantity: 2 },
  );
  assert.deepEqual(
    sanitizeStore(JSON.parse(JSON.stringify(state)), products, bundles),
    state,
  );
});
test("restoring stale carts clamps overlapping reservations and preserves valid old product carts", () => {
  const restored = sanitizeStore(
    {
      cart: {
        headset: 8,
        [starterKey]: 10,
        [deskKey]: 10,
        "bundle:missing": 3,
      },
      wishlist: ["mouse"],
    },
    products,
    bundles,
  );
  assert.deepEqual(restored.cart, { headset: 8, [starterKey]: 2 });
  assert.deepEqual(restored.wishlist, ["mouse"]);
});
test("stock flooring, duplicate component references, missing components, and invalid quantities", () => {
  const catalog = [
    { id: "a", price: 10, stock: true, stockQuantity: 5 },
    { id: "b", price: 20, stock: true, stockQuantity: 10 },
  ];
  const definition = {
    id: "pair",
    price: 25,
    components: [
      { productId: "a", quantity: 1 },
      { productId: "a", quantity: 1 },
      { productId: "b", quantity: 1 },
    ],
  };
  const resolved = resolveBundle(definition, catalog);
  assert.equal(resolved.availableQuantity, 2);
  assert.equal(resolved.combinedPrice, 40);
  assert.equal(resolved.components.length, 2);
  assert.equal(
    resolveBundle(
      { ...definition, components: [{ productId: "missing", quantity: 1 }] },
      catalog,
    ).available,
    false,
  );
  assert.equal(
    resolveBundle(
      { ...definition, components: [{ productId: "a", quantity: 0 }] },
      catalog,
    ).available,
    false,
  );
  assert.equal(
    resolveBundle({ ...definition, price: NaN }, catalog).available,
    false,
  );
  assert.equal(
    resolveBundle({ ...definition, components: [] }, catalog).available,
    false,
  );
});
test("repeated adds cannot exceed component stock; removing a bundle releases stock", () => {
  let state = initialStore;
  for (let i = 0; i < 25; i++)
    state = reduce(state, { type: "add", id: starterKey });
  assert.equal(state.cart[starterKey], 10);
  state = reduce(state, { type: "quantity", id: starterKey, quantity: 0 });
  assert.equal(
    getMaximumCartQuantity(deskKey, state.cart, products, bundles),
    10,
  );
  assert.deepEqual(state, initialStore);
});
