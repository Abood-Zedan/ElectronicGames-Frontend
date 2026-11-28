import { resolveAssetUrl } from "../utils/assets.js";
import { numericId, record, text } from "./contract.js";

export function adaptCategory(dto, { assetBaseUrl } = {}) {
  record(dto, "category");
  return { id: numericId(dto.id), name: text(dto.name, "category name"),
    iconUrl: resolveAssetUrl(dto.iconUrl, { baseUrl: assetBaseUrl }) };
}
