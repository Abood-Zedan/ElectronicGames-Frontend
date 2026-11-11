import ProductImage from "./ProductImage";
export default function BundleImage({ bundle }) {
  const [primary, ...extras] = bundle.components;
  return (
    <div
      className="bundle-image"
      role="group"
      aria-label={bundle.name + " included products"}
    >
      {primary?.product && (
        <div className="bundle-primary">
          <ProductImage product={primary.product} />
          <span className="bundle-image-quantity">×{primary.quantity}</span>
        </div>
      )}
      <div className="bundle-extras">
        {extras.map(
          ({ productId, product, quantity }) =>
            product && (
              <div key={productId}>
                <ProductImage product={product} />
                <span className="bundle-image-quantity">×{quantity}</span>
              </div>
            ),
        )}
      </div>
      <span className="bundle-art-label">ONE SET. MORE POSSIBILITIES.</span>
    </div>
  );
}
