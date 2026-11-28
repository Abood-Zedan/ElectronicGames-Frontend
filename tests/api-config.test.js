import test from "node:test";
import assert from "node:assert/strict";
import { normalizeApiBaseUrl } from "../src/config/api.js";
import { resolveAssetUrl } from "../src/utils/assets.js";

test("API configuration supports HTTPS deployment and local HTTP development", () => {
  assert.equal(
    normalizeApiBaseUrl(" https://api.example.test/// "),
    "https://api.example.test",
  );
  assert.equal(
    normalizeApiBaseUrl("http://localhost:5000/"),
    "http://localhost:5000",
  );
  for (const value of [
    undefined,
    "",
    "/api",
    "ftp://api.example.test",
    "https://user:secret@api.example.test",
    "https://api.example.test/?token=secret",
    "https://api.example.test/#fragment",
  ]) {
    assert.throws(() => normalizeApiBaseUrl(value));
  }
});

test("only HTTPS Blob media and the protected category SVG API resolve", () => {
  const options = { baseUrl: "https://api.example.test" };
  assert.equal(
    resolveAssetUrl("https://storage123.blob.core.windows.net/storefront-media/brands/Brand.png", options),
    "https://storage123.blob.core.windows.net/storefront-media/brands/Brand.png",
  );
  assert.equal(
    resolveAssetUrl("https://storage123.blob.core.windows.net/storefront-media/products/product.jpg", options),
    "https://storage123.blob.core.windows.net/storefront-media/products/product.jpg",
  );
  assert.equal(
    resolveAssetUrl("https://storage123.blob.core.windows.net/storefront-media/bundles/file.webp", options),
    "https://storage123.blob.core.windows.net/storefront-media/bundles/file.webp",
  );
  assert.equal(
    resolveAssetUrl("/api/Media/svg/categories/category.svg", options),
    "https://api.example.test/api/Media/svg/categories/category.svg",
  );
  assert.equal(
    resolveAssetUrl("https://api.example.test/store/api/Media/svg/categories/icon.svg", { baseUrl: "https://api.example.test/store" }),
    "https://api.example.test/store/api/Media/svg/categories/icon.svg",
  );
});

test("missing and unsafe assets return null without inventing image fallbacks", () => {
  for (const value of [
    null,
    undefined,
    "",
    "  ",
    "javascript:alert(1)",
    "data:image/svg+xml,anything",
    "//other.example/image.png",
    "https://user:secret@api.example.test/image.png",
    "images\\file.png",
    "legacy.png",
    "/images/legacy.png",
    "Images/legacy.png",
    "https://api.example.test/images/legacy.png",
    "https://storage123.blob.core.windows.net/storefront-media/legacy.png",
    "http://storage123.blob.core.windows.net/storefront-media/products/photo.png",
    "https://storage123.blob.core.windows.net/other/products/photo.png",
    "https://storage123.blob.core.windows.net/storefront-media/products/photo.svg",
    "https://storage123.blob.core.windows.net/storefront-media/products/photo.png?sig=secret",
    "https://storage123.blob.core.windows.net:8443/storefront-media/products/photo.png",
    "https://storage123.blob.core.windows.net.evil.test/storefront-media/products/photo.png",
    "https://other.example/api/Media/svg/categories/icon.svg",
    "/api/Media/svg/products/icon.svg",
    "/api/Media/svg/categories/nested/icon.svg",
    "/api/Media/svg/categories/../categories/icon.svg",
    "https://storage123.blob.core.windows.net/storefront-media/products/%2e%2e/products/photo.png",
    "https://storage123.blob.core.windows.net/storefront-media/products/pho\nto.png",
    "https://cdn.example.test/photo.png",
  ]) {
    assert.equal(
      resolveAssetUrl(value, { baseUrl: "https://api.example.test" }),
      null,
    );
  }
});
