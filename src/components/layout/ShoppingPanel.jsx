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
import { usePublicCatalog } from "../../context/PublicCatalogContext";
import { useStore } from "../../context/StoreContext";
import { money } from "../../utils/catalog";
import { getCartLines } from "../../utils/bundles";
import { getWishlistItems } from "../../utils/store";
import Modal from "../ui/Modal";
import ProductImage from "../product/ProductImage";
import BundleImage from "../product/BundleImage";
import PurchaseButton from "../product/PurchaseButton";
import { useAuth } from '../../context/AuthContext.js';
import { canCustomerCheckout } from '../../utils/auth.js';
export default function ShoppingPanel({ panel, setPanel }) {
  const { user } = useAuth();
  const checkoutCustomer = canCustomerCheckout(user);
  const { lookup: { products, bundles } } = usePublicCatalog();
  const { cart, wishlist, dispatch, getMaximumQuantity, orderItems } =
    useStore();
  const store = useStore();
  const isCart = panel === "cart";
  const loading = panel === 'account' ? store.shoppingLoading
    : isCart ? store.cartLoading ?? store.shoppingLoading : store.wishlistLoading ?? store.shoppingLoading;
  const error = panel === 'account' ? store.shoppingError
    : isCart ? store.cartError ?? store.shoppingError : store.wishlistError ?? store.shoppingError;
  const mergeIssues = isCart ? store.cartMergeIssues || [] : store.wishlistMergeIssues || [];
  const items = isCart
    ? store.cartLines || getCartLines(cart, products, bundles)
    : store.wishlistItems || getWishlistItems(wishlist, products, bundles);
  const subtotal = store.cartTotal ?? orderItems.reduce(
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
      {loading && <p role="status">Loading your account items…</p>}
      {error && <p role="alert">{error} <Link to="/account" onClick={() => setPanel(null)}>Review account</Link></p>}
      {mergeIssues.length > 0 && <div className="demo-note" role="status">
        <strong>Saved {isCart ? 'cart' : 'wishlist'} items need attention</strong>
        <ul>{mergeIssues.map((issue, index) => <li key={index}>{issue}</li>)}</ul>
        <p>Unconfirmed or unaccepted guest items may be missing from this account. Saved data is retained; no uncertain merge will be resent automatically.</p>
        <Link to="/account" onClick={() => setPanel(null)}>Review account before checkout</Link>
      </div>}
      {panel !== "account" && (isCart ? Object.keys(cart).length : wishlist.length) > items.length && <p className="demo-note">Some saved items are still loading or unavailable. Your saved items have been kept.</p>}
      {panel === "account" ? (
        <div className="panel-empty">
          <UserRound size={42} />
          <h3>Your ElectronicGames account</h3>
          <p>
            Sign in to access your account cart and wishlist. Guest selections remain saved until their merge is confirmed.
          </p>
          <Link
            to="/account"
            className="button button-navy"
            onClick={() => setPanel(null)}
          >
            Continue to account
            <ArrowRight size={16} />
          </Link>
        </div>
      ) : !items.length && (loading || error) ? null : !items.length ? (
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
              : "Tap a heart on any product or bundle to save it here."}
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
                        : [item.brand, item.category].filter(Boolean).join(" \u00b7 ")}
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
                  {isCart && item.requiresAcknowledgement && <p className="demo-note">This bundle has changed and needs review before checkout.</p>}
                  {isCart && item.stockConflict && <p className="demo-note">The bundle quantity conflicts with current stock.</p>}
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
                        : { type: "wish", id: item.key },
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
                Shipping and final order totals will be calculated at checkout.
              </p>
              <Link
                to={checkoutCustomer ? '/checkout' : '/account'}
                className="button button-navy"
                onClick={() => setPanel(null)}
              >
                {checkoutCustomer ? 'Checkout' : 'Continue to account'}
                <ArrowRight size={17} />
              </Link>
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
