import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

test("missing, legacy and failed Blob media use one neutral placeholder and recover on replacement", async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: "https://api.example.test" });
  const globals = new Map();
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document,
    HTMLElement: dom.window.HTMLElement, Node: dom.window.Node, IS_REACT_ACT_ENVIRONMENT: true })) {
    globals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  const vite = await createServer({ root: fileURLToPath(new URL("..", import.meta.url)),
    server: { middlewareMode: true, watch: null }, appType: "custom",
    define: { "import.meta.env.VITE_API_BASE_URL": JSON.stringify("https://api.example.test") } });
  const { default: React, act } = await import("react");
  const { createRoot } = await import("react-dom/client");
  const { default: ProductImage } = await vite.ssrLoadModule("/src/components/product/ProductImage.jsx");
  const { BrandMark } = await vite.ssrLoadModule("/src/pages/HomePage.jsx");
  const root = createRoot(dom.window.document.getElementById("root"));
  const blob = "https://storage123.blob.core.windows.net/storefront-media/products/new.png";
  const render = async (image, props = {}) => act(async () => root.render(React.createElement(ProductImage,
    { product: { image, name: "Console" }, ...props })));
  try {
    for (const image of [undefined, null, "", "legacy.png", "/images/legacy.png", "https://api.example.test/images/legacy.png"]) {
      await render(image);
      assert.equal(dom.window.document.querySelector("img"), null);
      assert.match(dom.window.document.querySelector('[role="img"]').getAttribute("aria-label"), /Console: image unavailable/);
      assert.equal(dom.window.document.querySelector(".image-fallback span").textContent, "Image unavailable");
    }
    await render(blob, { eager: true, className: "existing-image" });
    let image = dom.window.document.querySelector("img");
    assert.equal(image.src, blob);
    assert.equal(image.alt, "Console");
    assert.equal(image.width, 600); assert.equal(image.height, 600);
    assert.equal(image.getAttribute("loading"), "eager");
    assert.equal(image.getAttribute("fetchpriority"), "high");
    assert.equal(image.className, "existing-image");
    await act(async () => image.dispatchEvent(new dom.window.Event("error")));
    assert.equal(dom.window.document.querySelector("img"), null);
    assert.ok(dom.window.document.querySelector(".image-fallback"));
    await render(blob.replace("new.png", "replacement.png"));
    assert.equal(dom.window.document.querySelector("img").src, blob.replace("new.png", "replacement.png"));
    for (const [width, height] of [[28,28], [64,64], [105,65]]) {
      await render(null, { compact: true, decorative: true, width, height });
      const fallback = dom.window.document.querySelector(".media-fallback-compact");
      assert.equal(fallback.style.width, width + "px");
      assert.equal(fallback.style.height, height + "px");
      assert.equal(fallback.getAttribute("aria-hidden"), "true");
      assert.equal(fallback.textContent, "");
    }
    await act(async () => root.render(React.createElement(BrandMark, { brand: { name: "Brand", logoUrl: "/images/brand.png" } })));
    assert.equal(dom.window.document.querySelector(".brand-mark").textContent, "Brand");
    assert.ok(dom.window.document.querySelector(".brand-mark .image-fallback"));
    assert.equal(dom.window.document.querySelector("img"), null);
    await act(async () => root.render(React.createElement(BrandMark, { brand: { name: "Brand", logoUrl: blob.replace("products", "brands") } })));
    image = dom.window.document.querySelector("img");
    assert.equal(image.alt, "");
    await act(async () => image.dispatchEvent(new dom.window.Event("error")));
    assert.ok(dom.window.document.querySelector(".brand-mark .image-fallback"));
    assert.equal(dom.window.document.querySelector(".brand-mark").textContent, "Brand");
  } finally {
    await act(async () => root.unmount());
    await vite.close(); dom.window.close();
    for (const [key, descriptor] of globals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});
