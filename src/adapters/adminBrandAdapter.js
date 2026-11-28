import { adaptBrand } from './brandAdapter.js';
import { array, invalidResponse, numericId, record } from './contract.js';

export function adaptAdminBrand(dto, options = {}, details = false) {
  record(dto,'brand');
  const ids = array(dto.categoryIds,'brand category identifiers').map(id => numericId(id));
  if (new Set(ids).size !== ids.length) invalidResponse('duplicate brand category identifiers');
  if (details) {
    const categories = array(dto.categories,'brand categories');
    const namedIds = categories.map(category => numericId(record(category).id));
    if (new Set(namedIds).size !== namedIds.length || namedIds.length !== ids.length || namedIds.some(id => !ids.includes(id))) invalidResponse('brand category relationships');
  }
  return adaptBrand(dto,options);
}
