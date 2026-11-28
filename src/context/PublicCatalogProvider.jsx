import { useCallback, useState } from 'react';
import { PublicCatalogContext } from './PublicCatalogContext.js';
import { publicServices } from '../services/publicServices.js';
import useApiResource from '../hooks/useApiResource.js';
const merge = (...groups) => [...new Map(groups.flat().map(item => [item.id, item])).values()];
export default function PublicCatalogProvider({ children, services = publicServices }) {
  const productsLoad = useCallback(signal => services.productService.getProducts({ signal }), [services]);
  const categoriesLoad = useCallback(signal => services.categoryService.getCategories({ signal }), [services]);
  const brandsLoad = useCallback(signal => services.brandService.getBrands({ signal }), [services]);
  const bannersLoad = useCallback(signal => services.bannerService.getBanners({ signal }), [services]);
  const offersLoad = useCallback(signal => services.trendingOfferService.getOffers({ signal }), [services]);
  const bundlesLoad = useCallback(signal => services.bundleService.getHomeBundles({ signal }), [services]);
  const products = useApiResource(productsLoad), categories = useApiResource(categoriesLoad), brands = useApiResource(brandsLoad);
  const banners = useApiResource(bannersLoad), offers = useApiResource(offersLoad), bundles = useApiResource(bundlesLoad);
  const [knownProducts, setKnownProducts] = useState([]), [knownBundles, setKnownBundles] = useState([]);
  const rememberProducts = useCallback(items => setKnownProducts(old => merge(old, items)), []);
  const rememberBundles = useCallback(items => setKnownBundles(old => merge(old, items)), []);
  const savedLoad = useCallback(async signal => {
    if (products.loading || bundles.loading) return { products: [], bundles: [], failures: 0 };
    let snapshot;
    try { snapshot = JSON.parse(localStorage.getItem('electronicgames.store.v1')); } catch { snapshot = null; }
    const keys = new Set([...Object.keys(snapshot?.cart || {}), ...(Array.isArray(snapshot?.wishlist) ? snapshot.wishlist : [])].map(String));
    const requests = [...keys].flatMap(key => {
      if (/^bundle:[1-9]\d*$/.test(key)) {
        const id = Number(key.slice(7));
        return (bundles.data || []).some(b => b.id === id) ? [] : [{ type: 'bundle', run: () => services.bundleService.getBundle(id, { signal }) }];
      }
      if (/^[1-9]\d*$/.test(key)) {
        const id = Number(key);
        return (products.data || []).some(p => p.id === id) ? [] : [{ type: 'product', run: () => services.productService.getProduct(id, { signal }) }];
      }
      return [];
    });
    const results = await Promise.allSettled(requests.map(request => request.run()));
    return { products: results.flatMap((result,i) => result.status === 'fulfilled' && requests[i].type === 'product' ? [result.value] : []),
      bundles: results.flatMap((result,i) => result.status === 'fulfilled' && requests[i].type === 'bundle' ? [result.value] : []),
      failures: results.filter(result => result.status === 'rejected').length };
  }, [services, products.loading, bundles.loading, products.data, bundles.data]);
  const saved = useApiResource(savedLoad);
  const enrich = product => ({ ...product, brand: (brands.data || []).find(b => b.id === product.brandId)?.name ?? null });
  const lookup = { products: merge(knownProducts, saved.data?.products || [], products.data || [], offers.data || []).map(enrich), bundles: merge(knownBundles, saved.data?.bundles || [], bundles.data || []) };
  return <PublicCatalogContext.Provider value={{ services, products: { ...products, data: products.data?.map(enrich) }, categories, brands, banners,
    saved, offers: { ...offers, data: offers.data?.map(enrich) }, bundles, lookup, rememberProducts, rememberBundles }}>{children}</PublicCatalogContext.Provider>;
}
