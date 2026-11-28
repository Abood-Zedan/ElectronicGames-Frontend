import { adaptProduct } from "./productAdapter.js";
import { invalidResponse, numericId, record } from "./contract.js";

export function adaptTrendingOffer(dto, options = {}) {
  record(dto, "trending offer");
  const displayOrder = numericId(dto.displayOrder, "display order");
  if (displayOrder > 1000000) invalidResponse("display order");

  return {
    ...adaptProduct(dto.product, options),
    displayOrder,
  };
}
