import { bundles } from "../mocks/bundles";
// Promise-based mock adapter. Replace it only after inspecting the real bundle contract.
export const bundleService = {
  async getBundles({ signal } = {}) {
    signal?.throwIfAborted();
    return bundles;
  },
};
