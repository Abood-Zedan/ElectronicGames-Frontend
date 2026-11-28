import { array, boolean, record, numericId, text, list } from './contract.js';
import { resolveAssetUrl } from '../utils/assets.js';
export function adaptBrand(dto, { assetBaseUrl } = {}) {
  record(dto);
  return { id: numericId(dto.id), name: text(dto.name, 'brand name'),
    logoUrl: resolveAssetUrl(dto.logoUrl, { baseUrl: assetBaseUrl }),
    isActive: boolean(dto.isActive, "brand active flag"), categoryIds: array(dto.categoryIds, "brand category identifiers").map(id => numericId(id)),
    ...(dto.categories ? { categories: list(dto.categories, item => ({ id: numericId(item.id), name: text(item.name, 'category name') })) } : {}) };
}
