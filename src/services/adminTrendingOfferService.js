import { apiClient } from '../api/apiClient.js';
import { adaptTrendingOffer } from '../adapters/trendingOfferAdapter.js';
import { array, invalidResponse, routeId } from '../adapters/contract.js';
import { trendingFormError, validateTrendingPosition } from '../utils/trendingOfferManagement.js';

export function createAdminTrendingOfferService(client = apiClient, options = {}) {
  const root = 'api/Admin/TrendingOffers/';
  const adapt = dto => adaptTrendingOffer(dto, options);
  const position = value => {
    if (!validateTrendingPosition(value)) throw trendingFormError({ displayOrder: 'Position must be a whole number from 1 to 1000000.' });
    return Number(value);
  };
  async function mutation(method, path, body, signal, id) {
    const result = await client[method](root + path, body, { auth: true, signal });
    try {
      const offer = adapt(result.data);
      if (offer.id !== id) invalidResponse('updated Trending Offer product identifier');
      return offer;
    } catch (error) { error.outcomeUnknown = true; throw error; }
  }
  return {
    async getOffers({ signal } = {}) {
      const offers = array((await client.get(root + 'GetAll', { auth: true, signal })).data, 'complete Trending Offers collection').map(adapt).sort((a, b) => a.displayOrder - b.displayOrder);
      if (new Set(offers.map(offer => offer.id)).size !== offers.length) invalidResponse('duplicate Trending Offer products');
      if (offers.some((offer, index) => offer.displayOrder !== index + 1)) invalidResponse('consecutive Trending Offer ordering');
      return offers;
    },
    async addOffer(productId, displayOrder, { signal } = {}) {
      const id = routeId(productId);
      return mutation('post', 'Add', { ProductId: id, DisplayOrder: position(displayOrder) }, signal, id);
    },
    async updateOrder(productId, displayOrder, { signal } = {}) {
      const id = routeId(productId);
      return mutation('patch', 'Update/' + id, { DisplayOrder: position(displayOrder) }, signal, id);
    },
    removeOffer: (productId, { signal } = {}) => client.delete(root + 'Remove/' + routeId(productId), { auth: true, signal }),
    // No details, activation or bulk-reorder endpoint exists. ProductId is the association key.
  };
}
