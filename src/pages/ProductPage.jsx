import { useCallback, useEffect } from 'react';
import { useParams, Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import ProductDetails from '../components/product/ProductDetails';
import ApiState from '../components/ui/ApiState';
import useApiResource from '../hooks/useApiResource';
import { usePublicCatalog } from '../context/PublicCatalogContext';
export default function ProductPage() {
  const { id } = useParams();
  const { services, brands, rememberProducts } = usePublicCatalog();
  const load = useCallback(signal => services.productService.getProduct(id, { signal }), [services, id]);
  const resource = useApiResource(load);
  useEffect(() => { if (resource.data) rememberProducts([resource.data]); }, [resource.data, rememberProducts]);
  const product = resource.data && { ...resource.data, brand: (brands.data || []).find(b => b.id === resource.data.brandId)?.name ?? null };
  return <div className="container product-page"><Link className="back-link" to="/shop"><ArrowLeft size={16} />Back to the store</Link><ApiState resource={resource} label="product details">{product && <ProductDetails product={product} />}</ApiState></div>;
}
