import { getApiBaseUrl, normalizeApiBaseUrl } from "../config/api.js";

// For backend-provided assets, not frontend-owned logos or decorative assets.
const blobPath = /^\/storefront-media\/(products|brands|categories|banners|bundles)\/[a-z\d_-][a-z\d_.-]*\.(png|jpe?g|webp|gif)$/i;
const svgFile = /^[a-z\d_-][a-z\d_.-]*\.svg$/i;

export function resolveAssetUrl(value, { baseUrl } = {}) {
  if (typeof value !== "string" || !value.trim()) return null;
  const path = value.trim();
  if (path.startsWith("//") || path.includes("\\") || path.includes("%") ||
      Array.from(path).some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127) ||
      /(?:^|\/)\.{1,2}(?:\/|$)/.test(path)) return null;
  try {
    const absolute = /^[a-z][a-z\d+.-]*:/i.test(path);
    const url = absolute
      ? new URL(path)
      : new URL(path, normalizeApiBaseUrl(baseUrl ?? getApiBaseUrl()) + "/");
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      url.search ||
      url.hash
    )
      return null;
    // Public raster blobs only; SVG must retain the API's sanitizer/CSP headers.
    if (/^[a-z0-9]{3,24}\.blob\.core\.windows\.net$/.test(url.hostname) && blobPath.test(url.pathname))
      return url.href;
    const api = new URL(normalizeApiBaseUrl(baseUrl ?? getApiBaseUrl()));
    const svgPrefix = api.pathname.replace(/\/$/, "") + "/api/Media/svg/categories/";
    return url.origin === api.origin && url.pathname.startsWith(svgPrefix) && svgFile.test(url.pathname.slice(svgPrefix.length))
      ? url.href : null;
  } catch {
    return null;
  }
}
