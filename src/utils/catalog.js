export const money = (value) =>
  new Intl.NumberFormat("en-IL", {
    style: "currency",
    currency: "ILS",
    maximumFractionDigits: 0,
  }).format(value);
export const discount = (p) =>
  p.originalPrice > p.price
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
      (category === "All" || p.category === category) &&
      (brand === "All" || p.brand === brand) &&
      p.price <= Number(maxPrice) &&
      words.every((word) =>
        `${p.name} ${p.brand} ${p.category} ${p.platform}`
          .toLowerCase()
          .includes(word),
      ),
  );
  if (sort === "price-asc") result.sort((a, b) => a.price - b.price);
  if (sort === "price-desc") result.sort((a, b) => b.price - a.price);
  if (sort === "newest")
    result.sort((a, b) => b.arrivedAt.localeCompare(a.arrivedAt));
  return result;
}
