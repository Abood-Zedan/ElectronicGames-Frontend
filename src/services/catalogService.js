import { products } from "../mocks/catalog";
// Replace this adapter after the actual ASP.NET API contract is supplied.
// No speculative HTTP requests are made by this demonstration storefront.
export const catalogService = {
  async getProducts({ signal } = {}) {
    await new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(new DOMException("Aborted", "AbortError"));
        return;
      }
      const abort = () => {
        clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", abort);
        resolve();
      }, 280);
      signal?.addEventListener("abort", abort, { once: true });
    });
    return products;
  },
};
