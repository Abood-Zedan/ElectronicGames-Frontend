import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import { setTimeout as delay } from "node:timers/promises";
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
  await act(async () => root.render(React.createElement(App)));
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
  assert.equal(document.querySelectorAll(".product-card").length, 22);
  assert.equal(document.querySelectorAll(".hero-slide").length, 3);
  assert.equal(
    document.querySelector(".footer-center-logo img").getAttribute("src"),
    "/images/footer-center-logo.png",
  );
  assert.equal(document.querySelectorAll(".category-card").length, 11);
  assert.equal(document.querySelectorAll(".brand-card").length, 8);
  for (const card of document.querySelectorAll(".brand-card")) {
    const name = card.querySelector(".brand-card-name").textContent;
    assert.equal(card.getAttribute("href"), `/brands?brand=${name}`);
    assert.match(
      card.querySelector(".brand-logo-area img").getAttribute("src"),
      /^\/images\/brands\/.+\.(png|svg)$/,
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
    const expectedCount = section.dataset.productSection === "offers" ? 6 : 8;
    assert.equal(ids.length, expectedCount);
    assert.equal(new Set(ids).size, expectedCount);
  }
  for (const icon of document.querySelectorAll(".two-tone-category")) {
    assert.ok(icon.querySelector('g[stroke="#102653"] path'));
    assert.ok(icon.querySelector('g[stroke="#EE4C67"] path'));
    assert.equal(icon.getAttribute("viewBox"), "0 0 24 24");
  }
  assert.equal(document.querySelectorAll(".two-tone-category").length, 11);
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
    "PASS: sticky scroll treatment, all two-tone icons, and 6 unique offers and 8 unique featured/arrival products",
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
    JSON.parse(localStorage.getItem("electronicgames.store.v1")).cart.ps5,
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
    JSON.parse(localStorage.getItem("electronicgames.store.v1")).cart.ps5,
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
    /PlayStation.*Consoles/,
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
    JSON.parse(localStorage.getItem("electronicgames.store.v1")).cart.ps5,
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
    JSON.parse(localStorage.getItem("electronicgames.store.v1")).cart.ps5,
    2,
  );
  await click(document.querySelector('[aria-label="Close dialog"]'));
  console.log(
    "PASS: wishlist price and compact Add button share one row container; Added feedback, remove action and shared cart updates",
  );

  await click(document.querySelector(".product-card .quick-view"));
  assert.match(
    document.querySelector('[role="dialog"]').textContent,
    /825GB SSD/,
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

  await click(document.querySelector('a[href="/shop?brand=Xbox"]'));
  assert.equal(document.querySelectorAll(".product-card").length, 1);
  const activeXboxLink = document.querySelector(
    '.desktop-nav a[href="/shop?brand=Xbox"]',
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

  const starterCard = document.querySelector(
    '[data-bundle-id="playstation-starter"]',
  );
  assert.ok(starterCard);
  assert.equal(document.querySelectorAll(".bundle-card").length, 3);
  assert.match(starterCard.textContent, /2,768/);
  assert.match(starterCard.textContent, /2,499/);
  assert.match(starterCard.textContent, /269/);
  assert.equal(
    document.querySelector('[data-bundle-id="dual-display"] button').disabled,
    true,
  );
  await click(starterCard.querySelector("button"));
  await click(document.querySelector('[aria-label^="Open cart"]'));
  let bundleLine = document.querySelector(
    '[data-cart-key="bundle:playstation-starter"]',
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
      "bundle:playstation-starter"
    ],
    2,
  );
  assert.match(document.querySelector(".cart-summary").textContent, /9,198/);
  bundleLine = document.querySelector(
    '[data-cart-key="bundle:playstation-starter"]',
  );
  await click(bundleLine.querySelector('[aria-label^="Remove"]'));
  assert.equal(
    document.querySelector('[data-cart-key="bundle:playstation-starter"]'),
    null,
  );
  assert.equal(
    JSON.parse(localStorage.getItem("electronicgames.store.v1")).cart.ps5,
    2,
  );
  await click(document.querySelector('[aria-label="Close dialog"]'));
  await click(document.querySelector('a[href="/bundles/playstation-starter"]'));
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
  assert.equal(document.querySelectorAll(".product-card").length, 2);
  assert.ok(document.querySelector('[data-product-id="xbox"]'));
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
  await click(document.querySelector(".information-back"));
  assert.equal(window.location.pathname, "/");
  assert.equal(document.title, previousTitle);
  assert.equal(document.querySelectorAll(".product-card").length, 22);
  assert.equal(document.querySelector(".information-content"), null);
  console.log(
    "PASS: informational routes, footer links, page titles, supplied Arabic content, RTL scope, and return to homepage",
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
