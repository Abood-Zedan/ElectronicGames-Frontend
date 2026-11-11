import ProductCard from "./ProductCard";
export default function ProductGrid({
  products,
  onQuickView,
  isNew = false,
  loading = false,
  className = "",
  skeletonCount = 8,
}) {
  if (loading)
    return (
      <div
        className={`product-grid ${className}`.trim()}
        aria-label="Loading products"
        aria-busy="true"
      >
        {Array.from({ length: skeletonCount }, (_, index) => index).map(
          (id) => (
            <div className="product-skeleton" key={id}>
              <div />
              <span />
              <span />
              <span />
            </div>
          ),
        )}
      </div>
    );
  return (
    <div className={`product-grid ${className}`.trim()}>
      {products.map((product) => (
        <ProductCard
          product={product}
          key={product.id}
          onQuickView={onQuickView}
          isNew={isNew}
        />
      ))}
    </div>
  );
}
