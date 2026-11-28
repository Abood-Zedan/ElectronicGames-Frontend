import { resolveAssetUrl } from "../utils/assets.js";
import { array, amount, invalidResponse, numericId, quantity, record, text } from "./contract.js";
import { productCondition, productCreationDate } from '../utils/productBadges.js';

function decimal(value) {
  const [mantissa, exponent = "0"] = String(value).toLowerCase().split("e");
  const [whole, fraction = ""] = mantissa.split(".");
  const scale = fraction.length - Number(exponent);
  return scale < 0
    ? { integer: BigInt(whole + fraction) * 10n ** BigInt(-scale), scale: 0 }
    : { integer: BigInt(whole + fraction), scale };
}
// Match backend decimal.Round(..., 2, AwayFromZero) without binary-float ties.
export function sellingPrice(original, percent) {
  amount(original, "price");
  amount(percent, "discount");
  if (percent > 100) invalidResponse("discount");
  const p = decimal(original);
  const d = decimal(percent);
  const numerator = p.integer * (100n * 10n ** BigInt(d.scale) - d.integer);
  const denominator = 10n ** BigInt(p.scale + d.scale);
  const cents = (numerator + denominator / 2n) / denominator;
  if (cents > BigInt(Number.MAX_SAFE_INTEGER)) invalidResponse("price precision");
  return Number(cents) / 100;
}
export function adaptProduct(dto, { assetBaseUrl } = {}) {
  record(dto, "product");
  const originalPrice = amount(dto.price, "price");
  const discountPercent = amount(dto.discount, "discount");
  const stockQuantity = quantity(dto.quantity);
  return {
    id: numericId(dto.id), type: "product", name: text(dto.name, "product name"),
    brandId: dto.brandId == null ? null : numericId(dto.brandId, "brand identifier"),
    brand: null, categoryId: dto.categoryId == null ? null : numericId(dto.categoryId, "category identifier"), category: null,
    detail: text(dto.description, "product description"),
    originalPrice, discountPercent, price: sellingPrice(originalPrice, discountPercent),
    stockQuantity, stock: stockQuantity > 0, condition: productCondition(dto.condition),
    image: resolveAssetUrl(dto.mainImageUrl, { baseUrl: assetBaseUrl }),
    subImages: array(dto.subImagesUrl ?? [], "product images").map((url) => resolveAssetUrl(url, { baseUrl: assetBaseUrl })).filter(Boolean),
    specs: [], platform: null, arrivedAt: productCreationDate(dto.createdAt),
  };
}
