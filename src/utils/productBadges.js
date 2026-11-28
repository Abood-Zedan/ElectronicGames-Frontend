const day = 24 * 60 * 60 * 1000;

// SQL DateTime values may omit a zone; the product creation clock is UTC.
export function productCreationDate(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,7})?(Z|[+-]\d{2}:\d{2})?$/i.exec(value);
  if (!match) return null;
  const [, year, month, date, hour, minute, second, zone] = match;
  const days = new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate();
  if (Number(year) < 1 || Number(month) < 1 || Number(month) > 12 || Number(date) < 1 || Number(date) > days || Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59) return null;
  const timestamp = Date.parse(zone ? value : value + 'Z');
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}

export function productCondition(value) {
  return value === 1 || value === 2 ? value : null;
}

export function productBadges(product, { trendingIds = new Set(), bestSellerIds = new Set(), now = Date.now() } = {}) {
  const promotional = [];
  if (product.stockQuantity === 0) promotional.push({ kind: 'coming-soon', label: 'COMING SOON' });
  if (Number.isSafeInteger(product.id) && product.id > 0) {
    if (trendingIds.has(product.id)) promotional.push({ kind: 'trending', label: 'TRENDING' });
    // No Best Seller source currently exists. Callers must supply verified membership.
    if (bestSellerIds.has(product.id)) promotional.push({ kind: 'best-seller', label: 'BEST SELLER' });
  }
  const created = productCreationDate(product.arrivedAt);
  const age = created ? now - Date.parse(created) : NaN;
  if (Number.isFinite(age) && age >= 0 && age <= 14 * day) promotional.push({ kind: 'arrived', label: 'JUST ARRIVED' });
  const percent = product.discountPercent;
  if (typeof percent === 'number' && Number.isFinite(percent) && percent > 0 && percent <= 100 &&
      Number.isFinite(product.originalPrice) && Number.isFinite(product.price) && product.price >= 0 && product.originalPrice > product.price) {
    promotional.push({ kind: 'discount', label: `DISCOUNT ${percent}%` });
  }
  const condition = productCondition(product.condition);
  return { promotional, condition: condition == null ? null : { kind: condition === 1 ? 'new' : 'used', label: condition === 1 ? 'NEW' : 'USED' } };
}
