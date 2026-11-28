export function normalizeApiBaseUrl(value) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error("VITE_API_BASE_URL is required.");
  }
  const url = new URL(value.trim());
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      "VITE_API_BASE_URL must be an HTTP(S) URL without credentials, query or fragment.",
    );
  }
  return url.href.replace(/\/+$/, "");
}

// Resolve lazily: importing the client never initiates a request or requires auth.
export function getApiBaseUrl() {
  return normalizeApiBaseUrl(import.meta.env?.VITE_API_BASE_URL);
}
