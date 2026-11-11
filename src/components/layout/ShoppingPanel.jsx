import {
  Heart,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  ArrowRight,
  UserRound,
} from "lucide-react";
import { Link } from "react-router";
import { products } from "../../mocks/catalog";
import { bundles } from "../../mocks/bundles";
import { useStore } from "../../context/StoreContext";
import { money } from "../../utils/catalog";
import { getCartLines } from "../../utils/bundles";
import Modal from "../ui/Modal";
import ProductImage from "../product/ProductImage";
import BundleImage from "../product/BundleImage";
import PurchaseButton from "../product/PurchaseButton";
export default function ShoppingPanel({ panel, setPanel }) {
  const { cart, wishlist, dispatch, getMaximumQuantity, orderItems } =
    useStore();
  const isCart = panel === "cart";
  const items = isCart
    ? getCartLines(cart, products, bundles)
    : products
        .filter((p) => wishlist.includes(p.id))
        .map((p) => ({ ...p, type: "product", key: p.id }));
  const subtotal = orderItems.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0,
  );
  const linkFor = (item) =>
    item.type === "bundle" ? "/bundles/" + item.id : "/product/" + item.id;
  return (
    <Modal
      open={Boolean(panel)}
      onOpenChange={(open) => {
        if (!open) setPanel(null);
      }}
      drawer
      title={
        isCart
          ? "Your shopping cart"
          : panel === "wishlist"
            ? "Your wishlist"
            : "Your account"
      }
      description={
        panel === "account"
          ? "A place for your orders and your next adventures."
          : "Your next great gaming session starts here."
      }
    >
      {panel === "account" ? (
        <div className="panel-empty">
          <UserRound size={42} />
          <h3>Your player profile is coming.</h3>
          <p>
            Account access and checkout will be available when the store is
            connected. You can keep exploring and save your favorite gear.
          </p>
          <Link
            to="/shop"
            className="button button-navy"
            onClick={() => setPanel(null)}
          >
            Explore the store
            <ArrowRight size={16} />
          </Link>
        </div>
      ) : !items.length ? (
        <div className="panel-empty">
          {isCart ? <ShoppingBag size={44} /> : <Heart size={44} />}
          <h3>
            {isCart
              ? "Your next adventure is waiting."
              : "Keep your favorites close."}
          </h3>
          <p>
            {isCart
              ? "Find something you love and add it to your cart."
              : "Tap a heart on any product to save it here."}
          </p>
          <Link
            to="/shop"
            className="button button-navy"
            onClick={() => setPanel(null)}
          >
            Discover your gear
            <ArrowRight size={16} />
          </Link>
        </div>
      ) : (
        <>
          <div className="panel-items">
            {items.map((item) => (
              <article
                className={`panel-item ${!isCart ? "wishlist-item" : ""}`}
                key={item.key}
                data-cart-key={isCart ? item.key : undefined}
              >
                <Link
                  to={linkFor(item)}
                  onClick={() => setPanel(null)}
                  className="panel-image"
                >
                  {item.type === "bundle" ? (
                    <BundleImage bundle={item} />
                  ) : (
                    <ProductImage product={item} />
                  )}
                </Link>
                <div className="panel-item-info">
                  <span className="product-meta">
                    {item.type === "bundle"
                      ? "ElectronicGames bundle"
                      : isCart
                        ? item.brand
                        : `${item.brand} · ${item.category}`}
                  </span>
                  <Link to={linkFor(item)} onClick={() => setPanel(null)}>
                    <h3>{item.name}</h3>
                  </Link>
                  {item.type === "bundle" && (
                    <div className="cart-bundle-components">
                      <span>Per set:</span>
                      <ul>
                        {item.components.map(
                          ({ productId, product, quantity }) => (
                            <li key={productId}>
                              {quantity}×{" "}
                              {product?.name || "Unavailable product"}
                            </li>
                          ),
                        )}
                      </ul>
                    </div>
                  )}
                  {isCart && <strong>{money(item.price)}</strong>}
                  {isCart ? (
                    <div className="quantity">
                      <button
                        aria-label={`Decrease ${item.name} quantity`}
                        onClick={() =>
                          dispatch({
                            type: "quantity",
                            id: item.key,
                            quantity: item.quantity - 1,
                          })
                        }
                      >
                        <Minus size={14} />
                      </button>
                      <span aria-label="Quantity">{item.quantity}</span>
                      <button
                        aria-label={`Increase ${item.name} quantity`}
                        disabled={item.quantity >= getMaximumQuantity(item)}
                        onClick={() =>
                          dispatch({
                            type: "quantity",
                            id: item.key,
                            quantity: item.quantity + 1,
                          })
                        }
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  ) : (
                    <div className="wishlist-purchase-row">
                      <strong>{money(item.price)}</strong>
                      <PurchaseButton
                        item={item}
                        label="Add"
                        className="button button-navy wishlist-purchase"
                      />
                    </div>
                  )}
                </div>
                <button
                  className="icon-button remove-item"
                  aria-label={`Remove ${item.name} from ${panel}`}
                  onClick={() =>
                    dispatch(
                      isCart
                        ? { type: "quantity", id: item.key, quantity: 0 }
                        : { type: "wish", id: item.id },
                    )
                  }
                >
                  <Trash2 size={16} />
                </button>
              </article>
            ))}
          </div>
          {isCart && (
            <div className="cart-summary">
              <div>
                <span>Subtotal</span>
                <strong>{money(subtotal)}</strong>
              </div>
              <p>
                Sample prices. Shipping and final totals are not calculated in
                this preview.
              </p>
              <button
                className="button button-navy"
                onClick={() => setPanel("account")}
              >
                Continue to account
                <ArrowRight size={17} />
              </button>
              <Link to="/shop" onClick={() => setPanel(null)}>
                Continue shopping
              </Link>
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
