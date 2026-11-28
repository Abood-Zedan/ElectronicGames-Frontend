export const money = (value) =>
  new Intl.NumberFormat("en-IL", {
    style: "currency",
    currency: "ILS",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
export const discount = (p) =>
  Number.isFinite(p.discountPercent) ? Math.round(p.discountPercent) : p.originalPrice > p.price
    ? Math.round((1 - p.price / p.originalPrice) * 100)
    : 0;
export function filterProducts(
  products,
  {
    query = "",
    category = "All",
    brand = "All",
    sort = "featured",
    maxPrice = Infinity,
  } = {},
) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const result = products.filter(
    (p) =>
      (category === "All" || p.category === category || (p.categoryId != null && String(p.categoryId) === category)) &&
      (brand === "All" || p.brand === brand || (p.brandId != null && String(p.brandId) === brand)) &&
      p.price <= Number(maxPrice) &&
      words.every((word) =>
        [p.name, p.brand, p.category, p.platform].filter(Boolean).join(" ")
          .toLowerCase()
          .includes(word),
      ),
  );
  if (sort === "price-asc") result.sort((a, b) => a.price - b.price);
  if (sort === "price-desc") result.sort((a, b) => b.price - a.price);
  if (sort === "newest")
    result.sort((a, b) => (b.arrivedAt || "").localeCompare(a.arrivedAt || ""));
  return result;
}
