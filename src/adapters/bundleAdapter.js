import { array, boolean, record, numericId, text, amount, quantity } from './contract.js';
import { resolveAssetUrl } from '../utils/assets.js';
export function adaptBundle(dto, { assetBaseUrl } = {}) {
  record(dto);
  const image = value => resolveAssetUrl(value, { baseUrl: assetBaseUrl });
  const combinedPrice = dto.individualTotal == null ? null : amount(dto.individualTotal, 'individual total');
  const savings = dto.savings == null ? null : amount(dto.savings, 'savings');
  const items = array(dto.items, "bundle items");
  const canAddToCart = boolean(dto.canAddToCart, "bundle purchase availability");
  return { ...dto, version: numericId(dto.version, "bundle version"), id: numericId(dto.id), type: 'bundle', source: 'api',
    name: text(dto.name, 'bundle name'), description: text(dto.description, 'description'),
    price: amount(dto.price, 'bundle price'), categoryId: numericId(dto.categoryId),
    image: image(dto.imageUrl), subImages: array(dto.subImages ?? [], "bundle images").map(item => ({ id: numericId(item.id), imageUrl: image(item.imageUrl) })),
    combinedPrice, savings, savingPercent: combinedPrice > 0 && savings != null ? Math.round(savings / combinedPrice * 100) : null,
    availableQuantity: quantity(dto.availableQuantity), available: canAddToCart, valid: items.length > 0,
    components: items.map(item => ({ productId: numericId(item.productId), quantity: numericId(item.quantity, "component quantity"),
      isDeleted: item.isDeleted, product: { id: item.productId, name: text(item.productName, 'component name'), image: image(item.imageUrl) } })) };
}
