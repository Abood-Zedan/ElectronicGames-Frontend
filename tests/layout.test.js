import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const postcss = require("postcss");
const tree = postcss.parse(
  readFileSync(
    new URL("../src/styles/storefront.css", import.meta.url),
    "utf8",
  ),
);
function matchesWidth(rule, width) {
  for (let parent = rule.parent; parent; parent = parent.parent) {
    if (parent.type !== "atrule" || parent.name !== "media") continue;
    const conditions = [
      ...parent.params.matchAll(/(min|max)-width:\s*(\d+)px/g),
    ];
    if (!conditions.length) return false;
    if (
      !conditions.every(([, kind, size]) =>
        kind === "min" ? width >= +size : width <= +size,
      )
    )
      return false;
  }
  return true;
}
function value(selector, property, width) {
  let result;
  tree.walkRules((rule) => {
    if (!rule.selectors.includes(selector) || !matchesWidth(rule, width))
      return;
    rule.walkDecls(property, (declaration) => {
      result = declaration.value;
    });
  });
  return result;
}
for (const width of [320, 390, 768, 1024, 1440]) {
  test("responsive grid and sticky layout rules at " + width + "px", () => {
    assert.equal(value(".site-header", "position", width), "sticky");
    assert.equal(value(".site-header", "top", width), "0");
    assert.equal(value(".desktop-nav", "background", width), "var(--navy)");
    assert.equal(value(".desktop-nav", "color", width), "white");
    assert.equal(value(".header-action", "color", width), "var(--navy)");
    assert.equal(value(".badge-wrap b", "background", width), "var(--coral)");
    assert.equal(value(".badge-wrap b", "color", width), "white");
    assert.equal(value(".badge-wrap b", "font-size", width), "12px");
    assert.equal(value(".badge-wrap b", "font-weight", width), "700");
    assert.equal(value(".badge-wrap b", "min-width", width), "22px");
    assert.equal(value(".badge-wrap b", "height", width), "22px");
    assert.equal(value(".badge-wrap b", "border-radius", width), "50%");
    assert.equal(value(".badge-wrap b", "place-items", width), "center");
    assert.equal(value(".badge-wrap b", "top", width), "-11px");
    assert.equal(value(".badge-wrap b", "right", width), "-13px");
    if (width <= 700) {
      assert.equal(value(".desktop-nav", "display", width), "block");
      assert.equal(
        value(".desktop-nav .nav-inner", "overflow-x", width),
        "auto",
      );
    }
    assert.equal(
      value(".product-grid", "grid-template-columns", width),
      width > 850 ? "repeat(4, minmax(0, 1fr))" : "repeat(2, minmax(0, 1fr))",
    );
    assert.equal(
      value(".bundle-grid", "grid-template-columns", width),
      width > 1100
        ? "repeat(3, minmax(0, 1fr))"
        : width > 700
          ? "repeat(2, minmax(0, 1fr))"
          : "minmax(0, 1fr)",
    );
    assert.equal(
      value(".offers-product-grid", "grid-template-columns", width),
      width > 850 ? "repeat(3, minmax(0, 1fr))" : "repeat(2, minmax(0, 1fr))",
    );
    assert.equal(value(".bundle-card", "min-width", width), "0");
    assert.equal(value(".brand-card-surface", "border-radius", width), "16px");
    assert.equal(
      value(".brand-card-surface", "height", width),
      width <= 700 ? "140px" : width <= 1100 ? "145px" : "155px",
    );
    assert.equal(value(".brand-logo-area img", "object-fit", width), "contain");
    assert.equal(
      value(".brand-logo-area", "height", width),
      width <= 700 ? "60px" : width <= 1100 ? "62px" : "65px",
    );
    assert.equal(value(".brand-card-name", "font-size", width), "14px");
    assert.equal(
      value(".brand-rail .rail-track", "margin-left", width),
      width <= 700 ? "-12px" : "-14px",
    );
    assert.equal(value(".bundle-primary img", "object-fit", width), "contain");
    assert.equal(value(".bundle-extras img", "object-fit", width), "contain");
    assert.equal(
      value(".footer-center-logo", "justify-content", width),
      "center",
    );
    assert.equal(
      value(".footer-center-logo img", "object-fit", width),
      "contain",
    );
    assert.equal(value(".footer-center-logo img", "width", width), "55px");
    assert.equal(value(".footer-center-logo img", "height", width), "55px");
    assert.equal(value(".site-footer", "padding-top", width), "25px");
    assert.equal(value(".footer-center-logo", "padding-top", width), undefined);
    assert.match(
      value("html", "scroll-padding-top", width),
      /--sticky-header-height/,
    );
  });
}
test("source UI and mock data contain no scoring functionality", () => {
  for (const file of [
    "src/components/product/ProductCard.jsx",
    "src/components/product/ProductDetails.jsx",
    "src/mocks/catalog.js",
    "src/styles/storefront.css",
  ]) {
    assert.doesNotMatch(
      readFileSync(new URL("../" + file, import.meta.url), "utf8"),
      /\b(?:ratings?|reviews?|Star)\b/,
    );
  }
});

for (const width of [320, 375, 390, 428]) {
  test(
    "wishlist keeps a compact price and purchase row at " + width + "px",
    () => {
      assert.equal(
        value(".wishlist-item", "grid-template-columns", width),
        "64px minmax(0, 1fr)",
      );
      assert.equal(
        value(".wishlist-item .panel-item-info", "display", width),
        "flex",
      );
      assert.equal(
        value(".wishlist-item .panel-item-info", "flex-direction", width),
        "column",
      );
      assert.equal(
        value(".wishlist-item .panel-item-info", "gap", width),
        "8px",
      );
      assert.equal(
        value(".wishlist-item .panel-item-info", "height", width),
        undefined,
      );
      assert.equal(
        value(".wishlist-purchase-row > strong", "display", width),
        "block",
      );
      assert.equal(
        value(".wishlist-item .wishlist-purchase", "max-width", width),
        "100%",
      );
      assert.equal(
        value(".wishlist-item .wishlist-purchase", "white-space", width),
        "nowrap",
      );
      assert.equal(value(".wishlist-purchase-row", "display", width), "flex");
      assert.equal(
        value(".wishlist-purchase-row", "flex-direction", width),
        "row",
      );
      assert.equal(value(".wishlist-purchase-row", "flex-wrap", width), "wrap");
      assert.equal(value(".wishlist-purchase-row", "gap", width), "8px 12px");
      assert.equal(
        value(".wishlist-item .wishlist-purchase", "min-height", width),
        "32px",
      );
      assert.equal(
        value(".wishlist-item .wishlist-purchase", "padding", width),
        "6px 8px",
      );
      assert.equal(
        value(".wishlist-item .wishlist-purchase", "font-size", width),
        "11px",
      );
      assert.equal(
        value(".wishlist-item .panel-item-info > a", "padding-right", width),
        "44px",
      );
      assert.equal(
        value(".wishlist-item .remove-item", "position", width),
        "absolute",
      );
      assert.equal(value(".wishlist-item .remove-item", "right", width), "0");
      assert.equal(
        value(".wishlist-item .remove-item", "min-width", width),
        "44px",
      );
      assert.equal(value(".panel-image img", "object-fit", width), "contain");
      // At the smallest drawer size, its content column still has room to wrap
      // the label and the shared button without a third remove-control column.
      const drawerPadding = parseInt(
        value(".modal-content.drawer", "padding", width),
      );
      const imageWidth = parseInt(
        value(".wishlist-item", "grid-template-columns", width),
      );
      const gap = parseInt(value(".wishlist-item", "gap", width));
      const contentWidth = width - drawerPadding * 2 - imageWidth - gap;
      assert.ok(contentWidth >= 200);
    },
  );
}

test("header branding retains a visible keyboard focus outline", () => {
  assert.equal(
    value(".site-header .identity:focus-visible", "outline", 390),
    "2px solid var(--navy)",
  );
});

test("active storefront palette uses approved brands and neutral surfaces", () => {
  const allowed = new Set([
    "101f49",
    "ee4c67",
    "ffffff",
    "6b7078",
    "dde0e5",
    "f5f6f8",
    "bcc1c9",
  ]);
  const heroDepthColors = new Set(["080f26", "493356", "65384f"]);
  tree.walkDecls((declaration) => {
    for (const match of declaration.value.matchAll(/#([0-9a-f]{3,8})\b/gi)) {
      let hex = match[1].toLowerCase();
      if (hex.length === 3 || hex.length === 4)
        hex = [...hex].map((char) => char + char).join("");
      assert.ok(
        allowed.has(hex.slice(0, 6)) ||
          (heroDepthColors.has(hex.slice(0, 6)) &&
            declaration.parent.selector?.startsWith(".hero-slide")),
        "Unexpected UI color: " + match[0],
      );
    }
  });
  assert.equal(value(".offers-section", "background", 1440), "var(--surface)");
  assert.equal(value(":root", "color-scheme", 1440), "light");
});

test("Hero lighting stays static and images retain normal visibility on dark surfaces", () => {
  for (const width of [320, 390, 768, 1024, 1440]) {
    assert.match(value(".hero-slide", "background", width), /radial-gradient/);
    assert.equal(value(".hero-art > img", "mix-blend-mode", width), "normal");
  }
  tree.walkRules((rule) => {
    if (!rule.selector.includes("hero")) return;
    rule.walkDecls((declaration) => {
      assert.doesNotMatch(declaration.prop, /^animation(?:-|$)/);
      if (declaration.prop === "transition") {
        assert.doesNotMatch(declaration.value, /background|filter|all/);
      }
    });
  });
});
function luminance(hex) {
  const channels = hex
    .match(/../g)
    .map((part) => parseInt(part, 16) / 255)
    .map((value) =>
      value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
    );
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}
test("primary and secondary text retain AA contrast on neutral surfaces", () => {
  for (const text of ["101f49", "6b7078"]) {
    for (const background of ["ffffff", "f5f6f8"]) {
      assert.ok(
        (luminance(background) + 0.05) / (luminance(text) + 0.05) >= 4.5,
      );
    }
  }
  assert.ok((luminance("bcc1c9") + 0.05) / (luminance("101f49") + 0.05) >= 4.5);
});
