import { apiClient } from '../api/apiClient.js';
import { adaptTrendingOffer } from '../adapters/trendingOfferAdapter.js';
import { list } from '../adapters/contract.js';
export function createTrendingOfferService(client = apiClient, options = {}) {
  return { async getOffers({ signal } = {}) {
    const { data } = await client.get('api/customer/TrendingOffers/Active', { signal });
    return list(data, dto => adaptTrendingOffer(dto, options)).sort((a,b) => a.displayOrder - b.displayOrder);
  } };
}
export const trendingOfferService = createTrendingOfferService();
