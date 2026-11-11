import { Link, useParams } from "react-router";
import { ArrowLeft } from "lucide-react";
import { resolveBundle } from "../utils/bundles";
import { money } from "../utils/catalog";
import { useStore } from "../context/StoreContext";
import BundleCard from "../components/product/BundleCard";
import BundleImage from "../components/product/BundleImage";
import PurchaseButton from "../components/product/PurchaseButton";

export default function BundlesPage({ products, bundles, loading }) {
  const { id } = useParams();
  const { getAvailableQuantity } = useStore();
  const resolved = bundles.map((bundle) => resolveBundle(bundle, products));
  const bundle = resolved.find((item) => item.id === id);
  if (loading)
    return (
      <div className="container empty-results" role="status">
        Finding your next set…
      </div>
    );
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
        <div className="bundle-grid">
          {resolved.map((item) => (
            <BundleCard bundle={item} key={item.id} />
          ))}
        </div>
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
        <BundleImage bundle={bundle} />
        <div className="details-copy">
          <span className="eyebrow">ELECTRONICGAMES · BETTER TOGETHER</span>
          <h1>{bundle.name}</h1>
          <p>{bundle.description}</p>
          <h2 className="bundle-included-heading">Inside your set</h2>
          <ul className="bundle-components">
            {bundle.components.map(({ productId, product, quantity }) => (
              <li key={productId}>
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
                <del aria-label="Price bought separately">
                  {money(bundle.combinedPrice)}
                </del>
                <span>
                  Save {money(bundle.savings)} ({bundle.savingPercent}%)
                </span>
              </>
            )}
          </div>
          <span className={`availability ${!canAdd ? "unavailable" : ""}`}>
            <span className="stock-dot" />
            {!bundle.available
              ? "Currently unavailable"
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
          <small className="demo-note">
            Demo pricing and stock. This set stays together as one cart item.
          </small>
        </div>
      </div>
    </div>
  );
}
