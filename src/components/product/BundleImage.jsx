import ProductImage from "./ProductImage";
// Use cover only for deliberately selected promotional artwork; never infer it from an image URL.
export default function BundleImage({ bundle, fit = 'contain' }) {
  const [primary, ...extras] = bundle.components;
  return (
    <div
      className={`bundle-image ${bundle.image ? 'bundle-image--uploaded' : 'bundle-image--components'}${bundle.image && fit === 'cover' ? ' bundle-image--cover' : ''}`}
      role="group"
      aria-label={bundle.name + " included products"}
    >
      {bundle.image ? <div className="bundle-primary"><ProductImage product={bundle} /></div> : primary?.product && (
        <div className="bundle-primary">
          <ProductImage product={primary.product} />
          <span className="bundle-image-quantity">×{primary.quantity}</span>
        </div>
      )}
      {!bundle.image && extras.length > 0 && <div className="bundle-extras">
        {extras.map(
          ({ productId, product, quantity }) =>
            product && (
              <div key={productId}>
                <ProductImage product={product} />
                <span className="bundle-image-quantity">×{quantity}</span>
              </div>
            ),
        )}
      </div>}
      <span className="bundle-art-label">ONE SET. MORE POSSIBILITIES.</span>
    </div>
  );
}
