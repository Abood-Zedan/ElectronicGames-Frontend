import test from "node:test";
import assert from "node:assert/strict";
import { products } from "../src/mocks/catalog.js";
import { filterProducts, discount, money } from "../src/utils/catalog.js";
import {
  initialStore,
  sanitizeStore,
  createStoreReducer,
} from "../src/utils/store.js";

const storeReducer = createStoreReducer(products);

test("platform and brand filters distinguish PlayStation and Xbox", () => {
  assert.deepEqual(
    filterProducts(products, { brand: "Xbox" }).map((p) => p.id),
    ["xbox"],
  );
  assert.equal(filterProducts(products, { brand: "PlayStation" }).length, 2);
});
test("search combines words, budget, category and stable sorting without mutating source", () => {
  const original = products.map((p) => p.id);
  const result = filterProducts(products, {
    query: "logitech gaming",
    maxPrice: 400,
    sort: "price-asc",
  });
  assert.deepEqual(
    result.map((p) => p.id),
    ["mouse", "headset"],
  );
  assert.equal(filterProducts(products, { category: "Microphones" }).length, 0);
  assert.deepEqual(
    products.map((p) => p.id),
    original,
  );
});
test("discount and currency reflect actual sample prices", () => {
  assert.equal(discount(products[0]), 14);
  assert.equal(discount({ price: 10, originalPrice: 8 }), 0);
  assert.match(money(2100), /2,100/);
});
test("cart quantity, removal, wishlist toggling and maximum survive serialization", () => {
  let state = storeReducer(initialStore, { type: "add", id: "ps5" });
  state = storeReducer(state, { type: "add", id: "ps5" });
  assert.equal(state.cart.ps5, 2);
  state = storeReducer(state, { type: "quantity", id: "ps5", quantity: 500 });
  assert.equal(state.cart.ps5, 10);
  state = storeReducer(state, { type: "wish", id: "mouse" });
  assert.deepEqual(
    sanitizeStore(JSON.parse(JSON.stringify(state)), products),
    state,
  );
  state = storeReducer(state, { type: "quantity", id: "ps5", quantity: 0 });
  state = storeReducer(state, { type: "wish", id: "mouse" });
  assert.deepEqual(state, initialStore);
});
test("corrupt or stale local storage cannot create phantom cart items", () => {
  assert.deepEqual(
    sanitizeStore(
      {
        cart: { unknown: 2, ps5: -2, mouse: 100, headset: "3" },
        wishlist: ["unknown", "mouse", "mouse"],
      },
      products,
    ),
    { cart: { mouse: 10 }, wishlist: ["mouse"] },
  );
  assert.deepEqual(sanitizeStore(null, products), initialStore);
});
