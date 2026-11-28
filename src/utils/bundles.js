export const MAX_CART_QUANTITY = 10;
export const bundleCartKey = (id) => "bundle:" + id;

export function productStock(product) {
  return product?.stock !== false && Number.isInteger(product?.stockQuantity)
    ? Math.max(0, product.stockQuantity)
    : 0;
}

// Normalize repeated component references so stock is never counted twice.
export function resolveBundle(definition, products) {
  if (definition.source === "api") return definition;
  const quantities = new Map();
  let valid =
    Array.isArray(definition.components) && definition.components.length > 0;
  for (const component of definition.components || []) {
    if (!Number.isInteger(component.quantity) || component.quantity <= 0) {
      valid = false;
      continue;
    }
    quantities.set(
      component.productId,
      (quantities.get(component.productId) || 0) + component.quantity,
    );
  }
  const components = [...quantities].map(([productId, quantity]) => ({
    productId,
    quantity,
    product: products.find((product) => product.id === productId),
  }));
  if (components.some((component) => !component.product)) valid = false;
  const availableQuantity = valid
    ? Math.min(
        ...components.map(({ product, quantity }) =>
          Math.floor(productStock(product) / quantity),
        ),
      )
    : 0;
  const combinedPrice =
    valid && components.every(({ product }) => Number.isFinite(product.price))
      ? Math.round(
          components.reduce(
            (sum, { product, quantity }) => sum + product.price * quantity,
            0,
          ) * 100,
        ) / 100
      : null;
  const validPrice = Number.isFinite(definition.price) && definition.price >= 0;
  const savings =
    combinedPrice === null || !validPrice
      ? 0
      : Math.max(0, Math.round((combinedPrice - definition.price) * 100) / 100);
  return {
    ...definition,
    type: "bundle",
    components,
    combinedPrice,
    savings,
    valid: valid && validPrice,
    savingPercent:
      combinedPrice > 0 ? Math.round((savings / combinedPrice) * 100) : 0,
    availableQuantity: validPrice ? availableQuantity : 0,
    available: validPrice && availableQuantity > 0,
  };
}

function itemRequirements(key, products, bundles) {
  key = String(key);
  if (key.startsWith("bundle:")) {
    const definition = bundles.find(
      (bundle) => bundleCartKey(bundle.id) === key,
    );
    if (!definition) return null;
    const bundle = resolveBundle(definition, products);
    return bundle.valid
      ? bundle.components.map(({ productId, quantity }) => ({
          productId,
          quantity,
        }))
      : null;
  }
  return products.some((product) => String(product.id) === String(key))
    ? [{ productId: products.find(product => String(product.id) === key).id, quantity: 1 }]
    : null;
}

// Counts regular products and every bundle against the same component inventory.
export function getMaximumCartQuantity(key, cart, products, bundles) {
  const requirements = itemRequirements(key, products, bundles);
  if (!requirements) return 0;
  const reserved = new Map();
  for (const [otherKey, count] of Object.entries(cart)) {
    if (otherKey === String(key) || !Number.isInteger(count) || count <= 0) continue;
    for (const component of itemRequirements(otherKey, products, bundles) ||
      []) {
      reserved.set(
        component.productId,
        (reserved.get(component.productId) || 0) + component.quantity * count,
      );
    }
  }
  return Math.max(
    0,
    Math.min(
      MAX_CART_QUANTITY,
      String(key).startsWith("bundle:") ? (bundles.find(b => bundleCartKey(b.id) === String(key))?.available === false ? 0 : bundles.find(b => bundleCartKey(b.id) === String(key))?.availableQuantity ?? Infinity) : Infinity,
      ...requirements.map(({ productId, quantity }) => {
        const stock = productStock(
          products.find((product) => product.id === productId),
        );
        return Math.floor((stock - (reserved.get(productId) || 0)) / quantity);
      }),
    ),
  );
}

export function getCartLines(cart, products, bundles) {
  return Object.entries(cart).flatMap(([key, quantity]) => {
    if (key.startsWith("bundle:")) {
      const definition = bundles.find(
        (bundle) => bundleCartKey(bundle.id) === key,
      );
      return definition
        ? [{ ...resolveBundle(definition, products), key, quantity }]
        : [];
    }
    const product = products.find((item) => String(item.id) === String(key));
    return product ? [{ ...product, type: "product", key, quantity }] : [];
  });
}

// Internal order model, not an invented backend request contract.
// Each bundle remains one line and includes per-set and total component quantities.
export function createOrderItems(cart, products, bundles) {
  return getCartLines(cart, products, bundles).map((line) =>
    line.type === "bundle"
      ? {
          type: "bundle",
          bundleId: line.id,
          name: line.name,
          quantity: line.quantity,
          unitPrice: line.price,
          components: line.components.map(({ productId, quantity }) => ({
            productId,
            quantityPerBundle: quantity,
            totalQuantity: quantity * line.quantity,
          })),
        }
      : {
          type: "product",
          productId: line.id,
          name: line.name,
          quantity: line.quantity,
          unitPrice: line.price,
        },
  );
}
