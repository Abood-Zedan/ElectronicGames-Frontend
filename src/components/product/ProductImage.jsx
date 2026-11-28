import { useState } from "react";
import { ImageOff } from "lucide-react";
import { resolveAssetUrl } from "../../utils/assets.js";

export default function ProductImage({
  product,
  eager = false,
  className = "",
  width = 600,
  height = 600,
  style,
  compact = false,
  decorative = false,
}) {
  const [failedSource, setFailedSource] = useState(null);
  const source = resolveAssetUrl(product.image);
  return !source || failedSource === source ? (
    <span
      className={`image-fallback${compact ? " media-fallback-compact" : ""}`}
      style={compact ? { width, height, ...style } : style}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : `${product.name || product.title || "Image"}: image unavailable`}
      aria-hidden={decorative || undefined}
    >
      <ImageOff aria-hidden="true" />
      {!compact && <span>Image unavailable</span>}
    </span>
  ) : (
    <img
      className={className}
      src={source}
      alt={decorative ? "" : product.name || product.title || "Image unavailable"}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : "auto"}
      draggable="false"
      width={width}
      height={height}
      style={style}
      onError={() => setFailedSource(source)}
    />
  );
}
