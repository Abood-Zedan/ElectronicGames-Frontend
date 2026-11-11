import { Link } from "react-router";
import { ArrowUpRight, Package } from "lucide-react";
import { useStore } from "../../context/StoreContext";
import { money } from "../../utils/catalog";
import BundleImage from "./BundleImage";
import PurchaseButton from "./PurchaseButton";
export default function BundleCard({ bundle }) {
  const { getAvailableQuantity } = useStore();
  const canAdd = bundle.available && getAvailableQuantity(bundle) > 0;
  return (
    <article className="bundle-card" data-bundle-id={bundle.id}>
      <Link
        to={"/bundles/" + bundle.id}
        className="bundle-image-link"
        aria-label={"View " + bundle.name}
      >
        <BundleImage bundle={bundle} />
      </Link>
      <div className="bundle-card-body">
        <span className="eyebrow">
          <Package size={12} /> BETTER TOGETHER
        </span>
        <h3>
          <Link to={"/bundles/" + bundle.id}>{bundle.name}</Link>
        </h3>
        <p>{bundle.description}</p>
        <ul className="bundle-components">
          {bundle.components.map(({ productId, product, quantity }) => (
            <li key={productId}>
              <span className="component-quantity">{quantity}×</span>
              <span>{product?.name || "Product unavailable"}</span>
            </li>
          ))}
        </ul>
        <div className="bundle-pricing">
          {bundle.combinedPrice !== null && bundle.savings > 0 && (
            <span className="bundle-separate">
              Bought separately <del>{money(bundle.combinedPrice)}</del>
            </span>
          )}
          <div>
            <strong>{money(bundle.price)}</strong>
            {bundle.savings > 0 && (
              <span className="bundle-savings">
                Save {money(bundle.savings)} ({bundle.savingPercent}%)
              </span>
            )}
          </div>
        </div>
        <span className={`availability ${!canAdd ? "unavailable" : ""}`}>
          <span className="stock-dot" />
          {!bundle.available
            ? "Currently unavailable"
            : canAdd
              ? "In stock · Component availability"
              : "Available sets are in your cart"}
        </span>
        <div className="bundle-actions">
          <Link className="bundle-details-link" to={"/bundles/" + bundle.id}>
            View details
            <ArrowUpRight size={15} />
          </Link>
          <PurchaseButton item={bundle} disabled={!canAdd} />
        </div>
      </div>
    </article>
  );
}
