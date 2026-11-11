import { useState } from "react";
import { ImageOff } from "lucide-react";
import { productImages } from "../../mocks/images";
export default function ProductImage({
  product,
  eager = false,
  className = "",
}) {
  const [failed, setFailed] = useState(false);
  return failed ? (
    <span className="image-fallback">
      <ImageOff />
      <span>{product.name || product.note}</span>
    </span>
  ) : (
    <img
      className={className}
      src={productImages[product.image] || "/images/" + product.image}
      alt={product.name || product.note}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : "auto"}
      draggable="false"
      width="600"
      height="600"
      onError={() => setFailed(true)}
    />
  );
}
