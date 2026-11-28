import { resolveAssetUrl } from '../utils/assets.js';
import { adaptBundle } from './bundleAdapter.js';
import { array, record, numericId, quantity, amount, text } from './contract.js';

function adaptDomain(dto, wishlist, { products = [], assetBaseUrl } = {}) {
  record(dto, wishlist ? 'customer wishlist' : 'customer cart');
  const product = (dto, wishlist) => {
    const id = numericId(dto.productId);
    return { ...products.find(item => item.id === id), id, key: wishlist ? id : String(id), type: 'product',
      name: text(dto.productName, 'product name'),
      image: resolveAssetUrl(wishlist ? dto.mainImageUrl : dto.mainImage, { baseUrl: assetBaseUrl }),
      price: amount(wishlist ? dto.unitPrice : dto.price, 'selling price'),
      originalPrice: amount(dto.originalPrice, 'original price'), discountPercent: amount(dto.discount, 'discount'),
      ...(wishlist ? { isAvailable: dto.isAvailable, isInStock: dto.isInStock } : { quantity: quantity(dto.count) }) };
  };
  const bundle = (dto, wishlist) => ({ ...adaptBundle(dto.bundle, { assetBaseUrl }), key: 'bundle:' + numericId(dto.bundleId),
    ...(wishlist ? {} : { quantity: quantity(dto.count), requiresAcknowledgement: dto.requiresAcknowledgement,
      stockConflict: dto.stockConflict, canCheckout: dto.canCheckout, acknowledgedVersion: dto.acknowledgedVersion }) });
  const lines = [...array(dto.items, wishlist ? 'wishlist items' : 'cart items').map(dto => product(dto, wishlist)),
    ...array(dto.bundles, wishlist ? 'wishlist bundles' : 'cart bundles').map(dto => bundle(dto, wishlist))];
  return wishlist ? { wishlist: lines.map(item => item.key), wishlistItems: lines }
    : { cart: Object.fromEntries(lines.map(item => [item.key, item.quantity])), cartLines: lines, cartTotal: amount(dto.cartTotal, 'cart total') };
}

export const adaptCart = (dto, options) => adaptDomain(dto, false, options);
export const adaptWishlist = (dto, options) => adaptDomain(dto, true, options);

export function adaptShopping(cartDto, wishlistDto, options) {
  return { ...adaptCart(cartDto, options), ...adaptWishlist(wishlistDto, options) };
}
