import { apiClient } from '../api/apiClient.js';
import { adaptCheckout } from '../adapters/checkoutAdapter.js';
import { invalidResponse } from '../adapters/contract.js';

export function createCheckoutService(client = apiClient) {
  return {
    async placeOrder(body, { signal } = {}) {
      const response = await client.post('api/Customer/CheckOuts/PlaceOrder', body, { auth: true, signal });
      try {
        const receipt = adaptCheckout(response.data);
        if (receipt.city !== body.city || receipt.street !== body.street) invalidResponse('checkout delivery address');
        return receipt;
      }
      catch (error) { error.outcomeUnknown = true; throw error; }
    },
  };
}
