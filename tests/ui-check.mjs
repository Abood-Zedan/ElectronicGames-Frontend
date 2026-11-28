import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import { setTimeout as delay } from "node:timers/promises";
import { fixtureServices, productIds, brandDtos, productDtos, bundleDtos } from "./fixtures/publicApi.js";
const fixture = fixtureServices();
const dom = new JSDOM(
  '<!doctype html><html><head><style>*{margin:0px}</style></head><body><div id="root"></div></body></html>',
  { url: "http://localhost/", pretendToBeVisual: true },
);
const { window } = dom;
for (const key of [
  "window",
  "document",
  "HTMLElement",
  "HTMLButtonElement",
  "HTMLInputElement",
  "Element",
  "Node",
  "NodeFilter",
  "MutationObserver",
  "CustomEvent",
  "Event",
  "MouseEvent",
  "KeyboardEvent",
  "FocusEvent",
  "FormData",
  "getComputedStyle",
  "localStorage",
]) {
  Object.defineProperty(globalThis, key, {
    value:
      typeof window[key] === "function" && key === "getComputedStyle"
        ? window[key].bind(window)
        : window[key],
    configurable: true,
  });
}
globalThis.requestAnimationFrame = window.requestAnimationFrame.bind(window);
globalThis.cancelAnimationFrame = window.cancelAnimationFrame.bind(window);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const scrollCalls = [];
const scrollRoutes = [];
window.scrollTo = (options) => {
  scrollCalls.push(options);
  scrollRoutes.push(window.location.pathname);
  Object.defineProperty(window, "scrollY", {
    value: options.top,
    configurable: true,
  });
};
const mediaListeners = new Set();
let reduced = false;
window.matchMedia = (query) => ({
  get matches() {
    return query.includes("prefers-reduced-motion") && reduced;
  },
  media: query,
  addEventListener: (_, fn) => mediaListeners.add(fn),
  removeEventListener: (_, fn) => mediaListeners.delete(fn),
  addListener() {},
  removeListener() {},
});
class TestIntersectionObserver {
  constructor(callback) {
    this.callback = callback;
  }
  observe(target) {
    queueMicrotask(() =>
      this.callback([{ target, isIntersecting: true, intersectionRatio: 1 }]),
    );
  }
  disconnect() {}
}
class TestResizeObserver {
  observe() {}
  disconnect() {}
  unobserve() {}
}
globalThis.IntersectionObserver = window.IntersectionObserver =
  TestIntersectionObserver;
globalThis.ResizeObserver = window.ResizeObserver = TestResizeObserver;
Object.defineProperty(window.HTMLElement.prototype, "offsetWidth", {
  get() {
    if (
      this.classList.contains("hero-slide") ||
      this.classList.contains("hero-viewport") ||
      this.classList.contains("hero-track")
    )
      return 1000;
    if (this.classList.contains("category-card")) return 128;
    if (this.classList.contains("brand-card")) return 164;
    if (
      this.classList.contains("rail-viewport") ||
      this.classList.contains("rail-track")
    )
      return 900;
    return 100;
  },
});
Object.defineProperty(window.HTMLElement.prototype, "offsetHeight", {
  get() {
    return this.classList.contains("hero-slide") ? 438 : 100;
  },
});
Object.defineProperty(window.HTMLElement.prototype, "offsetLeft", {
  get() {
    const index = this.parentElement
      ? [...this.parentElement.children].indexOf(this)
      : 0;
    return this.classList.contains("hero-slide")
      ? index * 1000
      : this.classList.contains("category-card")
        ? index * 128
        : this.classList.contains("brand-card")
          ? index * 164
          : 0;
  },
});
Object.defineProperty(window.HTMLElement.prototype, "offsetParent", {
  get() {
    return this.parentElement;
  },
});
const vite = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
});
const { default: React, act } = await import("react");
const { createRoot } = await import("react-dom/client");
const root = createRoot(document.getElementById("root"));
const failures = [];
const previousError = console.error;
console.error = (...args) => {
  failures.push(args.join(" "));
  previousError(...args);
};
const flush = async (ms = 50) =>
  act(async () => {
    await delay(ms);
  });
const click = async (element) => {
  assert.ok(element, "Expected control exists");
  await act(async () => {
    element.focus();
    element.click();
  });
  await flush();
};
const button = (text) =>
  [...document.querySelectorAll("button")].find(
    (el) => el.textContent.trim() === text,
  );
const activeSlide = () =>
  document
    .querySelector('.hero-dots [aria-current="true"]')
    ?.getAttribute("aria-label");
try {
  const { default: App } = await vite.ssrLoadModule("/src/App.jsx");
  await act(async () => root.render(React.createElement(App, { services: fixture.services })));
  await flush(400);
  const assertHeaderCount = (panel, count) => {
    const control = document.querySelector(
      `.header-action[aria-label^="Open ${panel}"]`,
    );
    assert.equal(
      control.getAttribute("aria-label"),
      `Open ${panel}, ${count} items`,
    );
    const badge = control.querySelector(".badge-wrap b");
    if (count === 0) assert.equal(badge, null);
    else assert.equal(badge.textContent, String(count));
  };
  assertHeaderCount("wishlist", 0);
  assertHeaderCount("cart", 0);
  assert.equal(document.querySelectorAll(".product-card").length, 14);
  assert.equal(document.querySelectorAll(".hero-slide").length, 3);
  assert.equal(
    document.querySelector(".footer-center-logo img").getAttribute("src"),
    "/images/footer-center-logo.png",
  );
  assert.equal(document.querySelectorAll(".category-card").length, 11);
  assert.equal(document.querySelectorAll(".brand-card").length, 8);
  for (const card of document.querySelectorAll(".brand-card")) {
    const name = card.querySelector(".brand-card-name").textContent;
    assert.equal(card.getAttribute("href"), `/brands?brand=${brandDtos.find(b => b.name === name).id}`);
    assert.match(
      card.querySelector(".brand-logo-area img").getAttribute("src"),
      /^https:\/\/fixturestorage\.blob\.core\.windows\.net\/storefront-media\/brands\/\d+\.png$/,
    );
  }
  assert.doesNotMatch(
    document.querySelector(".brands-section").textContent,
    /Logo unavailable/,
  );
  assert.equal(document.querySelectorAll(".carousel-arrow").length, 0);
  console.log(
    "PASS: all homepage sections and all three carousel tracks render",
  );

  for (const section of document.querySelectorAll("[data-product-section]")) {
    const ids = [...section.querySelectorAll(".product-card")].map(
      (item) => item.dataset.productId,
    );
    const expectedCount = section.dataset.productSection === "offers" ? 6 : section.dataset.productSection === "arrivals" ? 0 : 8;
    assert.equal(ids.length, expectedCount);
    assert.equal(new Set(ids).size, expectedCount);
  }
  for (const icon of document.querySelectorAll(".category-icon .media-fallback-compact")) {
    assert.ok(icon.querySelector(".lucide-image-off"));
    assert.equal(icon.getAttribute("aria-hidden"), "true");
    assert.equal(icon.style.width, "64px");
    assert.equal(icon.style.height, "64px");
  }
  assert.equal(document.querySelectorAll(".category-icon .media-fallback-compact").length, 11);
  assert.equal(document.querySelectorAll(".category-icon img").length, 0);
  assert.doesNotMatch(document.body.textContent, /\b(?:ratings?|reviews?)\b/i);
  const stickyHeader = document.querySelector(".site-header");
  for (const width of [1440, 768, 390, 320]) {
    Object.defineProperty(window, "innerWidth", {
      value: width,
      configurable: true,
    });
    Object.defineProperty(window, "scrollY", {
      value: 120,
      configurable: true,
    });
    await act(async () => window.dispatchEvent(new Event("scroll")));
    assert.ok(stickyHeader.classList.contains("is-scrolled"));
    Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
    await act(async () => window.dispatchEvent(new Event("scroll")));
    assert.equal(stickyHeader.classList.contains("is-scrolled"), false);
  }
  Object.defineProperty(window, "innerWidth", {
    value: 1024,
    configurable: true,
  });
  console.log(
    "PASS: sticky scroll treatment, all two-tone icons, and 6 unique offers, 8 featured products and an honest arrivals metadata state",
  );

  const initial = activeSlide();
  await flush(5800);
  assert.notEqual(activeSlide(), initial);
  console.log("PASS: hero autoplay advances the active indicator");
  await click(document.querySelector(".hero-controls .motion-control"));
  const paused = activeSlide();
  await flush(5700);
  assert.equal(activeSlide(), paused);
  await click(document.querySelectorAll(".hero-dots button")[2]);
  assert.match(activeSlide(), /banner 3/);
  const heroSlides = [...document.querySelectorAll(".hero-slide")];
  assert.ok(
    heroSlides.some((slide) => {
      const opacity = Number(slide.style.opacity);
      return opacity > 0 && opacity < 1;
    }),
    "Hero selection crossfades complete slide layers",
  );
  assert.equal(
    document.querySelector(".hero-track").style.transform,
    "",
    "Fade replaces horizontal track translation",
  );
  await click(document.querySelectorAll(".hero-dots button")[0]);
  assert.match(activeSlide(), /banner 1/);
  console.log("PASS: explicit pause stops playback; indicators select slides");

  async function gesture(viewport, touch = false) {
    const make = (type, x) => {
      if (!touch)
        return new MouseEvent(type, {
          bubbles: true,
          cancelable: true,
          clientX: x,
          clientY: 100,
          button: 0,
          buttons: type === "mouseup" ? 0 : 1,
          view: window,
        });
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, "touches", {
        value: [{ clientX: x, clientY: 100 }],
      });
      Object.defineProperty(event, "changedTouches", {
        value: [{ clientX: x, clientY: 100 }],
      });
      return event;
    };
    await act(async () => {
      viewport.dispatchEvent(make(touch ? "touchstart" : "mousedown", 800));
      await delay(30);
      (touch ? viewport : document).dispatchEvent(
        make(touch ? "touchmove" : "mousemove", 500),
      );
      await delay(30);
      (touch ? viewport : document).dispatchEvent(
        make(touch ? "touchmove" : "mousemove", 200),
      );
      await delay(30);
      (touch ? viewport : document).dispatchEvent(
        make(touch ? "touchend" : "mouseup", 200),
      );
    });
    await flush(1000);
  }
  const heroViewport = document.querySelector(".hero-viewport");
  const beforeMouse = activeSlide();
  await gesture(heroViewport);
  assert.notEqual(activeSlide(), beforeMouse);
  const beforeTouch = activeSlide();
  await gesture(heroViewport, true);
  assert.notEqual(activeSlide(), beforeTouch);
  console.log("PASS: hero responds to both mouse dragging and touch swiping");

  const rail = document.querySelector(".category-rail .rail-track");
  const railBefore = rail.style.transform;
  await flush(1000);
  assert.notEqual(rail.style.transform, railBefore);
  await click(document.querySelector(".category-rail .motion-control"));
  const railPaused = rail.style.transform;
  await flush(600);
  assert.equal(rail.style.transform, railPaused);
  console.log("PASS: category rail scrolls continuously and respects pause");

  const brandTrack = document.querySelector(".brand-rail .rail-track");
  const brandBefore = brandTrack.style.transform;
  await flush(600);
  assert.notEqual(brandTrack.style.transform, brandBefore);
  await click(document.querySelector(".brand-rail .motion-control"));
  const categoryDragBefore = rail.style.transform;
  await gesture(document.querySelector(".category-rail .rail-viewport"));
  assert.notEqual(rail.style.transform, categoryDragBefore);
  const brandDragBefore = brandTrack.style.transform;
  await gesture(document.querySelector(".brand-rail .rail-viewport"), true);
  assert.notEqual(brandTrack.style.transform, brandDragBefore);
  const brandMouseBefore = brandTrack.style.transform;
  await gesture(document.querySelector(".brand-rail .rail-viewport"));
  assert.notEqual(brandTrack.style.transform, brandMouseBefore);
  document.activeElement?.blur();
  await click(document.querySelector(".brand-rail .motion-control"));
  document.activeElement?.blur();
  await flush(700);
  const brandResumed = brandTrack.style.transform;
  await flush(600);
  assert.notEqual(brandTrack.style.transform, brandResumed);
  console.log(
    "PASS: brands scroll automatically; both rails support manual gestures without arrows",
  );

  const purchaseButton = document.querySelector(".product-card .add-button");
  assert.ok(purchaseButton.querySelector(".lucide-shopping-cart"));
  await click(purchaseButton);
  assert.equal(purchaseButton.dataset.purchaseState, "added");
  assert.equal(purchaseButton.disabled, true);
  assert.match(purchaseButton.textContent, /Added/);
  await click(purchaseButton);
  assert.equal(
    JSON.parse(localStorage.getItem("electronicgames.store.v1")).cart[productIds.ps5],
    1,
  );
  assert.equal(
    document.querySelector('.header-action[aria-label^="Open cart"] b')
      .textContent,
    "1",
  );
  await click(document.querySelector('[aria-label^="Open cart"]'));
  assert.ok(document.querySelector('[role="dialog"]'));
  assert.match(
    document.querySelector('[role="dialog"]').textContent,
    /PlayStation 5/,
  );
  await click(document.querySelector('[aria-label^="Increase PlayStation"]'));
  assertHeaderCount("cart", 2);
  assert.match(document.querySelector(".cart-summary").textContent, /4,200/);
  await click(document.querySelector('[aria-label="Close dialog"]'));
  await click(document.querySelector(".product-card .wishlist-button"));
  assertHeaderCount("wishlist", 1);
  assert.equal(
    JSON.parse(localStorage.getItem("electronicgames.store.v1")).wishlist
      .length,
    1,
  );
  assert.equal(
    JSON.parse(localStorage.getItem("electronicgames.store.v1")).cart[productIds.ps5],
    2,
  );
  console.log(
    "PASS: cart quantity/subtotal, dialogs, wishlist, and persistence",
  );

  await click(document.querySelector('[aria-label^="Open wishlist"]'));
  const wishlistItem = document.querySelector(".wishlist-item");
  assert.ok(wishlistItem.querySelector(".panel-image img"));
  assert.match(
    wishlistItem.querySelector(".product-meta").textContent,
    /PlayStation/,
  );
  assert.match(wishlistItem.querySelector("h3").textContent, /PlayStation 5/);
  const wishlistPrice = wishlistItem.querySelector(
    ".wishlist-purchase-row > strong",
  );
  const wishlistPurchase = wishlistItem.querySelector(".wishlist-purchase");
  assert.equal(wishlistPrice.nextElementSibling, wishlistPurchase);
  assert.equal(wishlistPrice.parentElement, wishlistPurchase.parentElement);
  assert.ok(
    wishlistPrice.parentElement.classList.contains("wishlist-purchase-row"),
  );
  assert.equal(wishlistPurchase.textContent.trim(), "Add");
  assert.equal(
    wishlistItem.querySelector(".remove-item").getAttribute("aria-label"),
    "Remove PlayStation 5 Disc Console from wishlist",
  );
  await click(wishlistPurchase);
  assertHeaderCount("cart", 3);
  assert.equal(wishlistPurchase.dataset.purchaseState, "added");
  assert.match(wishlistPurchase.textContent, /Added/);
  assert.equal(
    JSON.parse(localStorage.getItem("electronicgames.store.v1")).cart[productIds.ps5],
    3,
  );
  await click(wishlistItem.querySelector(".remove-item"));
  assertHeaderCount("wishlist", 0);
  assert.equal(document.querySelector(".wishlist-item"), null);
  await click(document.querySelector('[aria-label="Close dialog"]'));
  await click(document.querySelector(".product-card .wishlist-button"));
  assertHeaderCount("wishlist", 1);
  await click(document.querySelector('[aria-label^="Open cart"]'));
  await click(document.querySelector('[aria-label^="Decrease PlayStation"]'));
  assertHeaderCount("cart", 2);
  assert.equal(
    JSON.parse(localStorage.getItem("electronicgames.store.v1")).cart[productIds.ps5],
    2,
  );
  await click(document.querySelector('[aria-label="Close dialog"]'));
  console.log(
    "PASS: wishlist price and compact Add button share one row container; Added feedback, remove action and shared cart updates",
  );

  await click(document.querySelector(".product-card .quick-view"));
  assert.match(
    document.querySelector('[role="dialog"]').textContent,
    /fast SSD loading/,
  );
  await click(document.querySelector('[aria-label="Close dialog"]'));
  console.log("PASS: product quick view exposes actual product details");

  await act(async () => {
    reduced = true;
    mediaListeners.forEach((fn) => fn());
  });
  assert.equal(
    document.querySelector(".hero-controls .motion-control").disabled,
    true,
  );
  const reducedSlide = activeSlide();
  await flush(5700);
  assert.equal(activeSlide(), reducedSlide);
  await click(document.querySelectorAll(".hero-dots button")[1]);
  assert.match(activeSlide(), /banner 2/);
  assert.deepEqual(
    heroSlides.map((slide) => Number(slide.style.opacity)),
    [0, 1, 0],
    "Reduced-motion selection changes slide opacity instantly",
  );
  console.log(
    "PASS: reduced motion stops autoplay and retains manual indicators",
  );
  for (let step = 0; step < 7; step++) {
    await act(async () =>
      heroViewport.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
      ),
    );
  }
  assert.match(activeSlide(), /banner 3/);
  console.log(
    "PASS: keyboard navigation wraps across repeated hero loop boundaries",
  );

  await click(document.querySelector('a[href="/shop?brand=2"]'));
  assert.equal(document.querySelectorAll(".product-card").length, 1);
  const activeXboxLink = document.querySelector(
    '.desktop-nav a[href="/shop?brand=2"]',
  );
  assert.equal(activeXboxLink.getAttribute("aria-current"), "page");
  assert.ok(activeXboxLink.classList.contains("nav-link-active"));
  assert.match(
    document.querySelector(".product-card").textContent,
    /Xbox Wireless/,
  );
  console.log(
    "PASS: brand navigation filters products and exposes its active state",
  );

  await click(document.querySelector('a[href="/"]'));
  const input = document.querySelector("#newsletter-email");
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value",
    ).set;
    setter.call(input, "player@example.com");
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input
      .closest("form")
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  assert.match(
    document.querySelector(".newsletter-status").textContent,
    /preview does not send/,
  );
  console.log("PASS: newsletter gives honest local-demo feedback");

  let starterCard = document.querySelector(
    '[data-bundle-id="101"]',
  );
  assert.ok(starterCard);
  assert.equal(document.querySelectorAll(".bundle-card").length, 3);
  for (const card of document.querySelectorAll(".bundle-card")) {
    const heart = card.querySelector(".bundle-image-wrap .wishlist-button");
    assert.ok(heart);
    assert.equal(heart.closest("a"), null);
    assert.equal(heart.getAttribute("aria-pressed"), "false");
    assert.equal(heart.querySelector("svg").getAttribute("fill"), "none");
    assert.match(heart.getAttribute("aria-label"), /bundle to wishlist$/);
  }
  await click(starterCard.querySelector(".wishlist-button"));
  assert.equal(window.location.pathname, "/");
  assertHeaderCount("wishlist", 2);
  assert.equal(
    starterCard.querySelector(".wishlist-button").getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(
    starterCard.querySelector(".wishlist-button svg").getAttribute("fill"),
    "currentColor",
  );
  await click(starterCard.querySelector(".wishlist-button"));
  assertHeaderCount("wishlist", 1);
  await click(starterCard.querySelector(".wishlist-button"));
  assertHeaderCount("wishlist", 2);
  assert.deepEqual(
    JSON.parse(localStorage.getItem("electronicgames.store.v1")).wishlist,
    [productIds.ps5, "bundle:101"],
  );
  // Remount the application to exercise the same persisted initialization as refresh.
  await act(async () => root.render(null));
  await act(async () => root.render(React.createElement(App, { services: fixture.services })));
  await flush(400);
  assertHeaderCount("wishlist", 2);
  assertHeaderCount("cart", 2);
  starterCard = document.querySelector(
    '[data-bundle-id="101"]',
  );
  assert.equal(
    starterCard.querySelector(".wishlist-button").getAttribute("aria-pressed"),
    "true",
  );
  const unavailableHeart = document.querySelector(
    '[data-bundle-id="103"] .wishlist-button',
  );
  assert.equal(unavailableHeart.disabled, false);
  await click(unavailableHeart);
  assertHeaderCount("wishlist", 3);
  await click(unavailableHeart);
  assertHeaderCount("wishlist", 2);
  await click(document.querySelector('[aria-label^="Open wishlist"]'));
  assert.equal(document.querySelectorAll(".wishlist-item").length, 2);
  const bundleWish = document
    .querySelector('.wishlist-item a[href="/bundles/101"]')
    .closest(".wishlist-item");
  assert.match(
    bundleWish.querySelector(".product-meta").textContent,
    /ElectronicGames bundle/,
  );
  assert.equal(
    bundleWish.querySelectorAll(".cart-bundle-components li").length,
    3,
  );
  assert.equal(bundleWish.querySelectorAll(".bundle-image img").length, 3);
  assert.match(
    bundleWish.querySelector(".wishlist-purchase-row strong").textContent,
    /2,499/,
  );
  await click(bundleWish.querySelector(".purchase-button"));
  assert.match(
    bundleWish.querySelector(".purchase-button").textContent,
    /Added/,
  );
  assertHeaderCount("cart", 3);
  assert.equal(
    JSON.parse(localStorage.getItem("electronicgames.store.v1")).cart[
      "bundle:101"
    ],
    1,
  );
  await click(bundleWish.querySelector(".remove-item"));
  assertHeaderCount("wishlist", 1);
  assert.equal(document.querySelectorAll(".wishlist-item").length, 1);
  assert.equal(
    starterCard.querySelector(".wishlist-button").getAttribute("aria-pressed"),
    "false",
  );
  await click(document.querySelector('[aria-label="Close dialog"]'));
  await click(document.querySelector('[aria-label^="Open cart"]'));
  await click(
    document.querySelector(
      '[data-cart-key="bundle:101"] .remove-item',
    ),
  );
  assertHeaderCount("cart", 2);
  await click(document.querySelector('[aria-label="Close dialog"]'));
  // The shared card on the bundles route must reflect the same saved state.
  await click(starterCard.querySelector(".wishlist-button"));
  await click(document.querySelector('a[href="/bundles"]'));
  const routeHeart = document.querySelector(
    '[data-bundle-id="101"] .wishlist-button',
  );
  assert.equal(routeHeart.getAttribute("aria-pressed"), "true");
  await click(routeHeart);
  assertHeaderCount("wishlist", 1);
  await click(document.querySelector('a[href="/"]'));
  starterCard = document.querySelector(
    '[data-bundle-id="101"]',
  );
  assert.equal(
    starterCard.querySelector(".wishlist-button").getAttribute("aria-pressed"),
    "false",
  );
  console.log(
    "PASS: bundle wishlist toggle, accessible hearts, live counts, refresh persistence, mixed entries, component information, shared routes and wishlist purchase",
  );
  assert.match(starterCard.textContent, /2,768/);
  assert.match(starterCard.textContent, /2,499/);
  assert.match(starterCard.textContent, /269/);
  assert.equal(
    document.querySelector('[data-bundle-id="103"] .purchase-button')
      .disabled,
    true,
  );
  await click(starterCard.querySelector(".purchase-button"));
  await click(document.querySelector('[aria-label^="Open cart"]'));
  let bundleLine = document.querySelector(
    '[data-cart-key="bundle:101"]',
  );
  assert.equal(
    document.querySelectorAll('[data-cart-key^="bundle:"]').length,
    1,
  );
  assert.equal(
    bundleLine.querySelectorAll(".cart-bundle-components li").length,
    3,
  );
  assert.match(document.querySelector(".cart-summary").textContent, /6,699/);
  await click(bundleLine.querySelector('[aria-label^="Increase"]'));
  assert.equal(
    JSON.parse(localStorage.getItem("electronicgames.store.v1")).cart[
      "bundle:101"
    ],
    2,
  );
  assert.match(document.querySelector(".cart-summary").textContent, /9,198/);
  bundleLine = document.querySelector(
    '[data-cart-key="bundle:101"]',
  );
  await click(bundleLine.querySelector('[aria-label^="Remove"]'));
  assert.equal(
    document.querySelector('[data-cart-key="bundle:101"]'),
    null,
  );
  assert.equal(
    JSON.parse(localStorage.getItem("electronicgames.store.v1")).cart[productIds.ps5],
    2,
  );
  await click(document.querySelector('[aria-label="Close dialog"]'));
  await click(document.querySelector('a[href="/bundles/101"]'));
  assert.match(
    document.querySelector("main h1").textContent,
    /PlayStation Starter Set/,
  );
  assert.equal(
    document.querySelectorAll(".bundle-detail .bundle-components li").length,
    3,
  );
  await click(button("Add bundle to cart"));
  await click(document.querySelector('[aria-label^="Open cart"]'));
  assert.equal(
    document.querySelectorAll('[data-cart-key^="bundle:"]').length,
    1,
  );
  await click(document.querySelector('[aria-label="Close dialog"]'));
  console.log(
    "PASS: bundle pricing, unavailable state, detail routing, single cart line, quantities, and subtotal",
  );

  const searchInput = document.querySelector("#site-search");
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value",
    ).set.call(searchInput, "Xbox");
    searchInput.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () =>
    document
      .querySelector(".search-form")
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );
  await flush();
  assert.equal(window.location.pathname, "/shop");
  assert.equal(new URLSearchParams(window.location.search).get("q"), "Xbox");
  assert.equal(document.querySelectorAll(".product-card").length, 1);
  assert.ok(document.querySelector('[data-product-id="5"]'));
  await act(async () => {
    reduced = false;
    mediaListeners.forEach((fn) => fn());
  });
  const branding = document.querySelector(".site-header .identity");
  assert.equal(branding.getAttribute("href"), "/");
  assert.equal(branding.getAttribute("aria-label"), "ElectronicGames – Home");
  assert.equal(branding.contains(searchInput), false);
  assert.equal(branding.querySelector(".header-actions"), null);
  for (const target of [
    branding.querySelector("img"),
    branding.querySelector(":scope > span"),
    branding.querySelector("small"),
  ]) {
    Object.defineProperty(window, "scrollY", {
      value: 600,
      configurable: true,
    });
    const beforeScroll = scrollCalls.length;
    const wasHome = window.location.pathname === "/";
    const previousKey = window.history.state?.key;
    const previousHistoryLength = window.history.length;
    await click(target);
    assert.equal(window.location.pathname, "/");
    assert.equal(window.location.search, "");
    assert.equal(window.scrollY, 0);
    assert.ok(scrollCalls.slice(beforeScroll).some((call) => call.top === 0));
    assert.deepEqual(
      scrollCalls.slice(beforeScroll).map((call) => call.behavior),
      ["smooth"],
    );
    assert.ok(scrollRoutes.slice(beforeScroll).every((path) => path === "/"));
    if (wasHome) {
      assert.equal(window.history.state?.key, previousKey);
      assert.equal(window.history.length, previousHistoryLength);
    }
  }
  await act(async () => {
    reduced = true;
    mediaListeners.forEach((fn) => fn());
  });
  let reducedScrollStart = scrollCalls.length;
  const reducedHomeKey = window.history.state?.key;
  await click(branding);
  assert.deepEqual(
    scrollCalls.slice(reducedScrollStart).map((call) => call.behavior),
    ["instant"],
  );
  assert.equal(window.history.state?.key, reducedHomeKey);
  await click(document.querySelector('.site-footer a[href="/about-us"]'));
  Object.defineProperty(window, "scrollY", { value: 600, configurable: true });
  reducedScrollStart = scrollCalls.length;
  await click(branding);
  assert.equal(window.location.pathname, "/");
  assert.equal(window.scrollY, 0);
  assert.deepEqual(
    scrollCalls.slice(reducedScrollStart).map((call) => call.behavior),
    ["instant"],
  );
  assert.ok(
    scrollRoutes.slice(reducedScrollStart).every((path) => path === "/"),
  );
  branding.focus();
  assert.equal(document.activeElement, branding);
  assert.ok(document.querySelector('[aria-label^="Open wishlist"]'));
  assert.ok(document.querySelector('[aria-label^="Open cart"]'));
  console.log(
    "PASS: search filters; header branding scrolls home smoothly after navigation, avoids repeat home navigation and respects reduced motion",
  );

  const contactTrigger = button("Contact us");
  await click(contactTrigger);
  const contactDialog = document.querySelector('[role="dialog"]');
  assert.equal(
    contactDialog.querySelector(".modal-heading h2").textContent,
    "Contact Us",
  );
  assert.match(contactDialog.textContent, /ElectronicGames/);
  assert.match(contactDialog.textContent, /Nablus, Palestine/);
  assert.ok(contactDialog.querySelector(".contact-store .lucide-map-pin"));
  const { contactInformation } = await vite.ssrLoadModule(
    "/src/content/contactInformation.js",
  );
  const socialLinks = [
    ...contactDialog.querySelectorAll(".contact-social-links a"),
  ];
  assert.equal(socialLinks.length, 3);
  socialLinks.forEach((link, index) => {
    const { name, url, icon } = contactInformation.socialLinks[index];
    assert.equal(link.getAttribute("href"), url);
    assert.equal(link.getAttribute("target"), "_blank");
    assert.equal(link.getAttribute("rel"), "noopener noreferrer");
    assert.ok(link.getAttribute("aria-label").includes(name));
    assert.ok(link.getAttribute("aria-label").includes("new tab"));
    assert.equal(link.querySelector("img").getAttribute("src"), icon);
  });
  assert.doesNotMatch(
    contactDialog.textContent,
    /\b(email|opening hours|directions|Google Maps)\b/i,
  );
  await click(contactDialog.querySelector('[aria-label="Close dialog"]'));
  assert.equal(document.querySelector('[role="dialog"]'), null);
  assert.equal(document.activeElement, contactTrigger);
  await click(contactTrigger);
  await act(async () =>
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    ),
  );
  await flush();
  assert.equal(document.querySelector('[role="dialog"]'), null);
  console.log(
    "PASS: Contact Us exact URLs, secure new-tab links, local icons, store details, close button, Escape and focus return",
  );

  const { about, warranty } = await vite.ssrLoadModule(
    "/src/content/companyInformation.js",
  );
  const previousTitle = document.title;
  await click(document.querySelector('.site-footer a[href="/about-us"]'));
  assert.equal(window.location.pathname, "/about-us");
  assert.equal(document.title, "About Us | ElectronicGames");
  assert.equal(document.querySelector("main h1").textContent, "About Us");
  let information = document.querySelector(".information-content");
  assert.equal(information.getAttribute("lang"), "ar");
  assert.equal(information.getAttribute("dir"), "rtl");
  for (const text of [
    ...about.introduction,
    about.vision,
    about.mission,
    ...about.values,
    about.slogan,
  ]) {
    assert.ok(information.textContent.includes(text), "About content: " + text);
  }
  assert.equal(
    information.querySelectorAll(".information-values li").length,
    5,
  );
  assert.equal(
    information.querySelectorAll(".information-management dd").length,
    2,
  );
  for (const person of about.management)
    assert.ok(information.textContent.includes(person.name));
  assert.ok(information.querySelector('bdi[dir="ltr"]'));
  assert.ok(document.querySelector(".site-header"));
  assert.ok(document.querySelector(".site-footer"));
  await click(
    document.querySelector('.site-footer a[href="/warranty-maintenance"]'),
  );
  assert.equal(window.location.pathname, "/warranty-maintenance");
  assert.equal(document.title, "Warranty & Maintenance | ElectronicGames");
  assert.equal(
    document.querySelector("main h1").textContent,
    "Warranty & Maintenance",
  );
  information = document.querySelector(".information-content");
  assert.equal(information.getAttribute("dir"), "rtl");
  assert.equal(information.querySelectorAll(".information-policy").length, 6);
  assert.equal(
    information.querySelectorAll(".information-exclusions li").length,
    4,
  );
  for (const section of warranty.sections) {
    assert.ok(information.textContent.includes(section.title));
    assert.ok(information.textContent.includes(section.text));
    for (const text of section.exclusions || [])
      assert.ok(information.textContent.includes(text));
  }
  assert.ok(information.textContent.includes(warranty.introduction));
  assert.ok(information.textContent.includes(warranty.slogan));
  const { cancellationPolicy } = await vite.ssrLoadModule(
    "/src/content/cancellationPolicy.js",
  );
  const cancellationLink = document.querySelector(
    '.site-footer a[href="/cancellation-policy"]',
  );
  assert.equal(cancellationLink.textContent, "Cancellation Policy");
  assert.equal(
    cancellationLink.closest(".footer-column").querySelector("h3").textContent,
    "Here to help",
  );
  await click(cancellationLink);
  const assertCancellationPage = () => {
    assert.equal(window.location.pathname, "/cancellation-policy");
    assert.equal(document.title, "Cancellation Policy | ElectronicGames");
    assert.equal(
      document.querySelector("main h1").textContent,
      "Cancellation Policy",
    );
    const content = document.querySelector(".information-content");
    assert.equal(content.getAttribute("lang"), "ar");
    assert.equal(content.getAttribute("dir"), "rtl");
    assert.equal(
      content.querySelector(".information-introduction h2").textContent,
      cancellationPolicy.heading,
    );
    assert.equal(
      content.querySelector(".information-introduction p").textContent,
      cancellationPolicy.introduction,
    );
    const sections = [...content.querySelectorAll(".information-policy")];
    assert.equal(sections.length, 3);
    sections.forEach((section, index) => {
      const heading = section.querySelector("h2");
      assert.equal(
        heading.textContent,
        cancellationPolicy.sections[index].title,
      );
      assert.equal(section.getAttribute("aria-labelledby"), heading.id);
      assert.equal(
        section.querySelector("p").textContent,
        cancellationPolicy.sections[index].text,
      );
    });
    assert.ok(document.querySelector(".site-header"));
    assert.ok(document.querySelector('.site-footer a[href="/about-us"]'));
    assert.ok(
      document.querySelector('.site-footer a[href="/warranty-maintenance"]'),
    );
  };
  assertCancellationPage();
  // A fresh application mount at the policy URL must resolve the route directly.
  await act(async () => root.render(null));
  await act(async () => root.render(React.createElement(App, { services: fixture.services })));
  await flush(400);
  assertCancellationPage();
  await click(document.querySelector(".information-back"));
  assert.equal(window.location.pathname, "/");
  assert.equal(document.title, previousTitle);
  assert.equal(document.querySelectorAll(".product-card").length, 14);
  assert.equal(document.querySelector(".information-content"), null);
  console.log(
    "PASS: About, Warranty and Cancellation routes, footer links, direct policy load, exact Arabic policy content, RTL scope, page titles and return to homepage",
  );

  await click(document.querySelector('[aria-label^="Open cart"]'));
  while (document.querySelector(".panel-item .remove-item")) {
    await click(document.querySelector(".panel-item .remove-item"));
    const storedCart = JSON.parse(
      localStorage.getItem("electronicgames.store.v1"),
    ).cart;
    assertHeaderCount(
      "cart",
      Object.values(storedCart).reduce((sum, quantity) => sum + quantity, 0),
    );
  }
  assertHeaderCount("cart", 0);
  assert.deepEqual(
    JSON.parse(localStorage.getItem("electronicgames.store.v1")).cart,
    {},
  );
  await click(document.querySelector('[aria-label="Close dialog"]'));
  console.log(
    "PASS: empty header badges are absent; adding, quantity changes and final removal immediately update counts and guest persistence",
  );

  // Public API integration cases use the real services/adapters and a test-only Axios transport.
  const mountAt = async (path, services) => {
    await act(async () => root.render(null));
    window.history.replaceState(null, '', path);
    await act(async () => root.render(React.createElement(App, { services })));
    await flush(100);
  };
  localStorage.clear();
  const domains = [
    ['/Products/GetAll', '[data-product-section="featured"]'],
    ['/Categories/GetAll', '.categories-section'],
    ['/Brands/GetAll', '.brands-section'],
    ['/Banners/Active', '.home-page > .container'],
    ['/TrendingOffers/Active', '.offers-section'],
    ['/Bundles/Home', '.bundles-section'],
  ];
  for (const [path, selector] of domains) {
    let fail = true;
    const independent = fixtureServices({ respond: config => fail && new URL(config.url).pathname.endsWith(path) ? { status: 503, body: { success: false, errorCode: 'UNAVAILABLE' } } : null });
    await mountAt('/', independent.services);
    const section = document.querySelector(selector);
    assert.ok(section.querySelector('[role="alert"]'), path + ' has a local error');
    assert.ok(document.querySelector('.site-header'));
    assert.ok(document.querySelector('.site-footer'));
    if (path !== '/TrendingOffers/Active') assert.equal(document.querySelectorAll('.offers-section .product-card').length, 6);
    if (path !== '/Products/GetAll') assert.equal(document.querySelectorAll('[data-product-section="featured"] .product-card').length, 8);
    const before = independent.calls.length;
    fail = false;
    await click(section.querySelector('[role="alert"] button'));
    assert.equal(section.querySelector('[role="alert"]'), null);
    assert.equal(independent.calls.length, before + 1, 'Retry reloads only the failed domain');
  }
  console.log('PASS: six independent domain failures and scoped retries preserve the other sections');

  const empty = fixtureServices({ respond: config => {
    const path = new URL(config.url).pathname;
    if (path.includes('/GetById/')) return { status: 404, body: { success: false, errorCode: 'NOT_FOUND' } };
    if (path.endsWith('/Products/GetAll')) return { status: 404, body: { success: false, errorCode: 'Products is empty' } };
    if (path.endsWith('/Categories/GetAll')) return { status: 404, body: { success: false, errorCode: 'Category is empty' } };
    return { status: 200, body: { success: true, data: path.endsWith('/Bundles/GetAll') ? { items: [], page: 1, pageSize: 12, totalCount: 0 } : [] } };
  } });
  const snapshot = { cart: { '777': 2, 'bundle:999': 1, 'legacy-demo-id': 1 }, wishlist: [777, 'bundle:999', 'legacy-demo-id'] };
  localStorage.setItem('electronicgames.store.v1', JSON.stringify(snapshot));
  await mountAt('/', empty.services);
  assert.equal(document.querySelectorAll('.product-card, .bundle-card, .hero-slide, .brand-card, .category-card').length, 0);
  assert.equal(document.querySelectorAll('[role="alert"]').length, 0);
  assert.match(document.querySelector('[data-product-section="featured"]').textContent, /No products yet/);
  assert.deepEqual(JSON.parse(localStorage.getItem('electronicgames.store.v1')), snapshot);
  await click(document.querySelector('[aria-label^="Open wishlist"]'));
  assert.match(document.querySelector('[role="dialog"]').textContent, /saved items have been kept/);
  assert.deepEqual(JSON.parse(localStorage.getItem('electronicgames.store.v1')), snapshot);
  console.log('PASS: actual Azure empty envelopes render honestly and preserve unresolved guest snapshots');
  localStorage.clear();

  const loadingResponses = [];
  const loadingFixture = fixtureServices({ respond: config => {
    const path = new URL(config.url).pathname;
    return path.endsWith('/Products/GetAll') || path.endsWith('/TrendingOffers/Active')
      ? new Promise(resolve => loadingResponses.push(resolve))
      : null;
  } });
  await mountAt('/', loadingFixture.services);
  for (const [section, expected] of [['featured', 8], ['arrivals', 8], ['offers', 6]]) {
    const grid = document.querySelector(`[data-product-section="${section}"] .product-grid`);
    assert.ok(grid, section + ' retains its existing product grid');
    assert.equal(grid.getAttribute('aria-busy'), 'true');
    assert.equal(grid.getAttribute('aria-label'), 'Loading products');
    assert.equal(grid.querySelectorAll('.product-skeleton').length, expected);
    assert.equal(grid.querySelectorAll('.product-card').length, 0);
  }
  assert.ok(document.querySelector('.offers-section .offers-product-grid'));
  assert.equal(document.querySelectorAll('.hero-slide').length, 3);
  assert.equal(document.querySelectorAll('.category-card').length, 11);
  await mountAt('/shop', loadingFixture.services);
  assert.equal(document.querySelectorAll('.catalog-page .product-skeleton').length, 8);
  assert.equal(document.querySelector('.catalog-page .product-grid').getAttribute('aria-busy'), 'true');
  await mountAt('/shop?offers=true', loadingFixture.services);
  assert.equal(document.querySelectorAll('.catalog-page .product-skeleton').length, 8);
  assert.equal(document.querySelectorAll('.catalog-page .product-card').length, 0);
  await mountAt('/', empty.services);
  await act(async () => {
    loadingResponses.forEach(resolve => resolve({ status: 200, body: { success: true, data: [] } }));
  });
  await flush();
  assert.equal(document.querySelectorAll('.product-card, .product-skeleton').length, 0);
  console.log('PASS: homepage loading preserves 8 featured, 8 arrival and 6 offer skeletons; catalog loading retains its existing grid');

  let finishOld;
  const delayed = fixtureServices({ respond: config => new URL(config.url).pathname.endsWith('/Products/GetAll') ? new Promise(resolve => { finishOld = resolve; }) : null });
  await mountAt('/', delayed.services);
  const pending = delayed.calls.find(config => new URL(config.url).pathname.endsWith('/Products/GetAll'));
  assert.ok(pending);
  assert.equal(document.querySelectorAll('[data-product-section="featured"] .product-skeleton').length, 8);
  await mountAt('/', empty.services);
  assert.equal(pending.signal.aborted, true);
  await act(async () => finishOld({ status: 200, body: { success: true, data: productDtos } }));
  await flush();
  assert.equal(document.querySelectorAll('.product-card').length, 0);
  console.log('PASS: unmount cancels pending Axios requests and late responses cannot restore stale products');

  const direct = fixtureServices({ respond: config => /\/(Products\/GetAll|Bundles\/Home)$/.test(new URL(config.url).pathname) ? { status: 503, body: { success: false, errorCode: 'UNAVAILABLE' } } : null });
  await mountAt('/product/1', direct.services);
  assert.match(document.querySelector('main h1').textContent, /PlayStation 5/);
  assert.equal(document.querySelector('.details-copy ul').children.length, 0);
  assert.doesNotMatch(document.querySelector('.details-copy').textContent, /Sample availability|Demo catalog/);
  await click(document.querySelector('.details-actions .purchase-button'));
  assertHeaderCount('cart', 1);
  await mountAt('/bundles/101', fixture.services);
  assert.equal(document.querySelectorAll('.bundle-detail .bundle-components li').length, 3);
  await mountAt('/brands?brand=1', fixture.services);
  assert.match(document.querySelector('.brand-detail h2').textContent, /PlayStation/);
  assert.equal(document.querySelectorAll('.brand-category-links a').length, 1);
  assert.ok(fixture.calls.some(config => new URL(config.url).pathname.endsWith('/Brands/GetById/1')));
  console.log('PASS: numeric product/bundle detail routes and real brand-category relationships load independently');

  const paged = fixtureServices({ respond: config => {
    const url = new URL(config.url);
    if (url.pathname.endsWith('/Brands/GetProducts/1')) {
      const number = Number(url.searchParams.get('page'));
      const all = Array.from({ length: 21 }, (_, i) => ({ ...productDtos[0], id: 1000 + i }));
      return { status: 200, body: { success: true, data: { items: all.slice((number-1)*20, number*20), page: number, pageSize: 20, totalCount: 21 } } };
    }
    if (url.pathname.endsWith('/Bundles/GetAll')) {
      const number = Number(url.searchParams.get('PageNumber'));
      const all = Array.from({ length: 13 }, (_, i) => ({ ...bundleDtos[0], id: 2000 + i }));
      return { status: 200, body: { success: true, data: { items: all.slice((number-1)*12, number*12), page: number, pageSize: 12, totalCount: 13 } } };
    }
    return null;
  } });
  await mountAt('/shop?brand=1', paged.services);
  assert.equal(document.querySelectorAll('.product-card').length, 20);
  await click(button('Next'));
  assert.equal(document.querySelectorAll('.product-card').length, 1);
  assert.ok(document.querySelector('[data-product-id="1020"]'));
  await mountAt('/bundles', paged.services);
  assert.equal(document.querySelectorAll('.bundle-card').length, 12);
  await click(button('Next'));
  assert.equal(document.querySelectorAll('.bundle-card').length, 1);
  assert.ok(document.querySelector('[data-bundle-id="2012"]'));
  console.log('PASS: brand products and bundles honor backend pagination without dropping later pages');

  const brandLabels = ['PlayStation', 'Xbox', 'Nintendo', 'PC Gaming'];
  const brandNavLinks = root => [...root.querySelectorAll('a')].filter(link => brandLabels.includes(link.textContent.trim()));
  const trackBrandRequests = testFixture => {
    const ids = [];
    const service = testFixture.services.brandService;
    const services = {
      ...testFixture.services,
      brandService: {
        ...service,
        getBrandProducts(id, options) {
          ids.push(id);
          return service.getBrandProducts(id, options);
        },
      },
    };
    return { ids, services };
  };
  for (const status of [200, 503]) {
    const unavailable = fixtureServices({ respond: config => new URL(config.url).pathname.endsWith('/Brands/GetAll')
      ? { status, body: status === 200 ? { success: true, data: [] } : { success: false, errorCode: 'UNAVAILABLE' } }
      : null });
    const tracked = trackBrandRequests(unavailable);
    await mountAt('/', tracked.services);
    const desktop = brandNavLinks(document.querySelector('.desktop-nav'));
    assert.deepEqual(desktop.map(link => link.textContent.trim()), brandLabels);
    assert.ok(desktop.every(link => link.getAttribute('href') === '/shop'));
    await click(desktop[0]);
    assert.equal(window.location.pathname, '/shop');
    assert.equal(window.location.search, '');
    assert.equal(document.querySelectorAll('.catalog-page .product-card').length, productDtos.length);
    assert.equal(document.querySelector('.catalog-page [role="alert"]'), null);
    assert.ok(brandNavLinks(document.querySelector('.desktop-nav')).every(link => !link.hasAttribute('aria-current') && !link.classList.contains('nav-link-active')));
    await click(document.querySelector('[aria-label="Open navigation menu"]'));
    const mobile = brandNavLinks(document.querySelector('.mobile-navigation'));
    assert.deepEqual(mobile.map(link => link.textContent.trim()), brandLabels);
    assert.ok(mobile.every(link => link.getAttribute('href') === '/shop'));
    await click(mobile[1]);
    assert.equal(window.location.pathname, '/shop');
    assert.equal(window.location.search, '');
    assert.deepEqual(tracked.ids, []);
    await mountAt('/shop?brand=MissingBrand', tracked.services);
    assert.match(document.querySelector('.catalog-page .empty-results').textContent, /This brand is not available/);
    assert.equal(document.querySelector('.catalog-page [role="alert"]'), null);
    assert.deepEqual(tracked.ids, []);
    await mountAt('/shop?brand=2', tracked.services);
    assert.deepEqual(tracked.ids, [2]);
    assert.equal(document.querySelectorAll('.catalog-page .product-card').length, 1);
    assert.equal(document.querySelector('.catalog-page [role="alert"]'), null);
  }
  console.log('PASS: missing or failed API brands keep desktop/mobile labels and navigate to the unfiltered shop without invalid requests');

  const invalidBrandModels = trackBrandRequests(fixtureServices());
  const invalidIds = [0, -1, '3', Number.MAX_SAFE_INTEGER + 1];
  invalidBrandModels.services.brandService.getBrands = async () => brandDtos.slice(0, invalidIds.length).map((brand, index) => ({ ...brand, id: invalidIds[index] }));
  await mountAt('/', invalidBrandModels.services);
  assert.ok(brandNavLinks(document.querySelector('.desktop-nav')).every(link => link.getAttribute('href') === '/shop'));
  assert.deepEqual(invalidBrandModels.ids, []);
  console.log('PASS: Header rejects zero, negative, textual and unsafe API model IDs for brand navigation');

  const validBrands = trackBrandRequests(fixtureServices());
  await mountAt('/', validBrands.services);
  assert.deepEqual(brandNavLinks(document.querySelector('.desktop-nav')).map(link => link.getAttribute('href')), ['/shop?brand=1', '/shop?brand=2', '/shop?brand=3', '/shop?brand=4']);
  await click(document.querySelector('[aria-label="Open navigation menu"]'));
  const validMobile = brandNavLinks(document.querySelector('.mobile-navigation'));
  assert.deepEqual(validMobile.map(link => link.getAttribute('href')), ['/shop?brand=1', '/shop?brand=2', '/shop?brand=3', '/shop?brand=4']);
  await click(validMobile[1]);
  assert.equal(new URLSearchParams(window.location.search).get('brand'), '2');
  assert.deepEqual(validBrands.ids, [2]);
  assert.equal(document.querySelectorAll('.catalog-page .product-card').length, 1);
  assert.equal(document.querySelector('.desktop-nav a[href="/shop?brand=2"]').getAttribute('aria-current'), 'page');
  await mountAt('/shop?brand=0002', validBrands.services);
  assert.equal(validBrands.ids.at(-1), 2);
  assert.equal(document.querySelectorAll('.catalog-page .product-card').length, 1);
  await mountAt('/shop?brand=Xbox', validBrands.services);
  assert.equal(validBrands.ids.at(-1), 2);
  assert.equal(document.querySelectorAll('.catalog-page .product-card').length, 1);
  assert.ok(validBrands.ids.every(id => typeof id === 'number' && Number.isSafeInteger(id) && id > 0));
  console.log('PASS: valid desktop/mobile IDs, numeric deep links and resolved legacy names call brand-products with numeric IDs only');

  const unresolved = trackBrandRequests(fixtureServices());
  for (const value of ['MissingBrand', '0', '-1', '1.5', '1e2', '9007199254740992', '123oops']) {
    await mountAt('/shop?brand=' + encodeURIComponent(value), unresolved.services);
    assert.match(document.querySelector('.catalog-page .empty-results').textContent, /This brand is not available/);
    assert.equal(document.querySelector('.catalog-page [role="alert"]'), null);
    assert.deepEqual(unresolved.ids, []);
  }
  console.log('PASS: unresolved text and invalid numeric brand parameters show a graceful empty state without calling the numeric endpoint');

  let finishBrands;
  const pendingBrands = trackBrandRequests(fixtureServices({ respond: config => new URL(config.url).pathname.endsWith('/Brands/GetAll')
    ? new Promise(resolve => { finishBrands = resolve; })
    : null }));
  await mountAt('/shop?brand=Xbox', pendingBrands.services);
  assert.deepEqual(pendingBrands.ids, []);
  assert.equal(document.querySelectorAll('.catalog-page .product-skeleton').length, 8);
  assert.ok(brandNavLinks(document.querySelector('.desktop-nav')).every(link => link.getAttribute('href') === '/shop'));
  await act(async () => finishBrands({ status: 200, body: { success: true, data: brandDtos } }));
  await flush();
  assert.deepEqual(pendingBrands.ids, [2]);
  assert.equal(document.querySelectorAll('.catalog-page .product-card').length, 1);
  assert.equal(document.querySelector('.catalog-page [role="alert"]'), null);
  console.log('PASS: text brand parameters wait for API metadata and resolve without a transient INVALID_ID error');

  const navigation = trackBrandRequests(fixtureServices());
  await mountAt('/shop?q=Xbox', navigation.services);
  assert.equal(document.querySelectorAll('.catalog-page .product-card').length, 1);
  await mountAt('/shop?category=1&q=Xbox', navigation.services);
  assert.equal(new URLSearchParams(window.location.search).get('category'), '1');
  assert.match(document.querySelector('.catalog-page').textContent, /Product category relationships are not provided/);
  assert.equal(document.querySelector('.catalog-page [role="alert"]'), null);
  assert.deepEqual(navigation.ids, []);
  console.log('PASS: ordinary product search and category navigation remain unchanged');

  // Exercise the shared UI against a deferred operation, independently of the
  // current synchronous guest cart, so the lock also covers future async adds.
  const { default: PurchaseButton } = await vite.ssrLoadModule(
    "/src/components/product/PurchaseButton.jsx",
  );
  const { StoreContext } = await vite.ssrLoadModule(
    "/src/context/StoreContext.js",
  );
  let completeAdd;
  let addCalls = 0;
  let purchaseNotice = "";
  const purchaseStore = {
    getAvailableQuantity: () => 1,
    addToCart: () => {
      addCalls++;
      return new Promise((resolve) => {
        completeAdd = resolve;
      });
    },
    notify: (message) => {
      purchaseNotice = message;
    },
  };
  const renderPurchase = async (value, key) => {
    await act(async () =>
      root.render(
        React.createElement(
          StoreContext.Provider,
          { value },
          React.createElement(PurchaseButton, {
            key,
            item: { id: "test", name: "Test product" },
          }),
        ),
      ),
    );
  };
  await renderPurchase(purchaseStore, "pending-test");
  const pendingButton = document.querySelector(".purchase-button");
  await act(async () => {
    pendingButton.click();
    pendingButton.click();
  });
  assert.equal(addCalls, 1);
  assert.equal(pendingButton.getAttribute("aria-busy"), "true");
  assert.equal(pendingButton.disabled, true);
  await act(async () => completeAdd());
  assert.equal(pendingButton.dataset.purchaseState, "added");
  await flush(1250);
  assert.equal(pendingButton.disabled, false);
  assert.equal(pendingButton.dataset.purchaseState, "idle");
  await renderPurchase(
    {
      ...purchaseStore,
      addToCart: () => {
        throw new Error("offline");
      },
    },
    "failed-test",
  );
  await click(document.querySelector(".purchase-button"));
  assert.equal(
    document.querySelector(".purchase-button").dataset.purchaseState,
    "idle",
  );
  assert.match(purchaseNotice, /Could not add/);
  await renderPurchase(
    { ...purchaseStore, getAvailableQuantity: () => 0 },
    "stock-test",
  );
  assert.equal(document.querySelector(".purchase-button").disabled, true);
  console.log(
    "PASS: purchase confirmation, cart badge count, duplicate prevention, async lock, retry and stock state",
  );

  assert.equal(failures.length, 0, failures.join("\n"));
} finally {
  await act(async () => root.unmount());
  await vite.close();
  dom.window.close();
}
