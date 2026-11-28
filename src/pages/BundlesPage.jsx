import { Link, useParams } from "react-router";
import { ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useState } from 'react';
import { usePublicCatalog } from '../context/PublicCatalogContext';
import useApiResource from '../hooks/useApiResource';
import ApiState from '../components/ui/ApiState';
import { money } from "../utils/catalog";
import { useStore } from "../context/StoreContext";
import BundleCard from "../components/product/BundleCard";
import BundleGallery from "../components/product/BundleGallery";
import ProductImage from "../components/product/ProductImage";
import PurchaseButton from "../components/product/PurchaseButton";

export default function BundlesPage() {
  const { id } = useParams();
  const { getAvailableQuantity } = useStore();
  const { services, rememberBundles } = usePublicCatalog();
  const [page, setPage] = useState(1);
  const load = useCallback(signal => id ? services.bundleService.getBundle(id, { signal }) : services.bundleService.getBundles({ signal, page }), [id, services, page]);
  const resource = useApiResource(load);
  const resolved = id ? [] : resource.data?.items || [];
  const bundle = id ? resource.data : null;
  useEffect(() => { if (resource.data) rememberBundles(id ? [resource.data] : resource.data.items); }, [resource.data, id, rememberBundles]);
  if (resource.loading || resource.error) return <div className="container"><ApiState resource={resource} label="bundles" /></div>;
  if (id && !bundle)
    return (
      <div className="container empty-results">
        <h1>This bundle is unavailable.</h1>
        <Link to="/bundles" className="button button-navy">
          Browse bundles
        </Link>
      </div>
    );
  if (!id)
    return (
      <div className="container bundles-page">
        <Link className="back-link" to="/">
          <ArrowLeft size={16} />
          Back to home
        </Link>
        <div className="page-heading">
          <span className="eyebrow">MADE TO PLAY TOGETHER</span>
          <h1>More game. One great set.</h1>
          <p>
            Thoughtful combinations of the gear you love, at a better price
            together.
          </p>
        </div>
        <ApiState resource={{ ...resource, data: resolved }} label="bundles" empty="No bundles yet."><div className="bundle-grid">
          {resolved.map((item) => (
            <BundleCard bundle={item} key={item.id} />
          ))}
        </div></ApiState>
        {resource.data.totalCount > resource.data.pageSize && <div className="results-heading"><button className="text-button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page}</span><button className="text-button" disabled={page * resource.data.pageSize >= resource.data.totalCount} onClick={() => setPage(page + 1)}>Next</button></div>}
      </div>
    );
  const canAdd = bundle.available && getAvailableQuantity(bundle) > 0;
  return (
    <div className="container bundles-page">
      <Link className="back-link" to="/bundles">
        <ArrowLeft size={16} />
        All bundles
      </Link>
      <div className="bundle-detail">
        <BundleGallery bundle={bundle} />
        <div className="details-copy">
          <span className="eyebrow">ELECTRONICGAMES · BETTER TOGETHER</span>
          <h1>{bundle.name}</h1>
          <p>{bundle.description}</p>
          <h2 className="bundle-included-heading">Inside your set</h2>
          <ul className="bundle-components">
            {bundle.components.map(({ productId, product, quantity }) => (
              <li key={productId}>
                <span className="bundle-component-thumbnail"><ProductImage product={product || { name: 'Product unavailable' }} compact decorative width={48} height={48} /></span>
                <span className="component-quantity">{quantity}×</span>
                {product ? (
                  <Link to={"/product/" + productId}>{product.name}</Link>
                ) : (
                  "Product unavailable"
                )}
              </li>
            ))}
          </ul>
          <div className="details-pricing">
            <strong>{money(bundle.price)}</strong>
            {bundle.savings > 0 && (
              <>
                {bundle.combinedPrice != null && <del aria-label="Price bought separately">
                  {money(bundle.combinedPrice)}
                </del>}
                <span>
                  Save {money(bundle.savings)} {bundle.savingPercent != null && <>({bundle.savingPercent}%)</>}
                </span>
              </>
            )}
          </div>
          <span className={`availability ${!canAdd ? "unavailable" : ""}`}>
            <span className="stock-dot" />
            {!bundle.available
              ? bundle.availabilityLabel || "Currently unavailable"
              : canAdd
                ? "In stock"
                : "Available sets are in your cart"}
          </span>
          <p className="bundle-stock-note">
            Each set includes the quantities shown above. Availability depends
            on all included products.
          </p>
          <PurchaseButton
            item={bundle}
            disabled={!canAdd}
            label="Add bundle to cart"
          />
        </div>
      </div>
    </div>
  );
}
