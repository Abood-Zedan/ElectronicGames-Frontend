import { boolean, record, numericId, text, quantity, invalidResponse } from './contract.js';
import { resolveAssetUrl } from '../utils/assets.js';
export function adaptBanner(dto, { assetBaseUrl } = {}) {
  record(dto);
  if (!['Left', 'Center', 'Right'].includes(dto.contentPosition)) invalidResponse('banner content position');
  const optional = value => value == null ? null : text(value, 'banner overlay');
  return { id: numericId(dto.id), image: resolveAssetUrl(dto.imageUrl, { baseUrl: assetBaseUrl }),
    mobileImage: resolveAssetUrl(dto.mobileImageUrl, { baseUrl: assetBaseUrl }),
    title: optional(dto.title), subtitle: optional(dto.subtitle), buttonText: optional(dto.buttonText),
    buttonLink: optional(dto.buttonLink), contentPosition: dto.contentPosition,
    displayOrder: quantity(dto.displayOrder, 'display order'), isActive: boolean(dto.isActive, "banner active flag"),
    createdAt: dto.createdAt, updatedAt: dto.updatedAt ?? null };
}
