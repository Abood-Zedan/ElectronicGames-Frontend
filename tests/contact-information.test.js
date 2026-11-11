import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { createRequire } from "node:module";
import { contactInformation } from "../src/content/contactInformation.js";
const require = createRequire(import.meta.url);
const postcss = require("postcss");

test("Contact Us preserves all supplied URLs exactly and uses valid local icons", () => {
  assert.equal(contactInformation.storeName, "ElectronicGames");
  assert.equal(contactInformation.location, "Nablus, Palestine");
  assert.deepEqual(
    contactInformation.socialLinks.map(({ name, url }) => [name, url]),
    [
      [
        "Facebook",
        "https://www.facebook.com/share/1Hy2We6EZc/?mibextid=wwXIfr",
      ],
      [
        "Instagram",
        "https://www.instagram.com/electronic_gamess?psln=MTRwajYzandjeG5jOQ==",
      ],
      [
        "TikTok",
        "https://www.tiktok.com/@electronic_gamess?_r=1&_t=ZS-9BKKwOSVknt",
      ],
    ],
  );
  assert.deepEqual(Object.keys(contactInformation).sort(), [
    "location",
    "socialLinks",
    "storeName",
  ]);
  for (const { icon } of contactInformation.socialLinks) {
    const bytes = readFileSync(new URL("../public" + icon, import.meta.url));
    const dom = new JSDOM(bytes.toString(), { contentType: "image/svg+xml" });
    assert.equal(dom.window.document.documentElement.localName, "svg");
    assert.equal(
      dom.window.document.querySelector("script, foreignObject"),
      null,
    );
    dom.window.close();
  }
});

test("Contact links stack on mobile with sufficient touch height", () => {
  const tree = postcss.parse(
    readFileSync(
      new URL("../src/styles/contact-information.css", import.meta.url),
      "utf8",
    ),
  );
  function value(selector, property, width) {
    let result;
    tree.walkRules((rule) => {
      if (!rule.selectors.includes(selector)) return;
      for (let parent = rule.parent; parent; parent = parent.parent) {
        if (parent.type !== "atrule" || parent.name !== "media") continue;
        if (parent.params.includes("reduced-motion")) return;
        const max = parent.params.match(/max-width:\s*(\d+)px/);
        if (max && width > Number(max[1])) return;
      }
      rule.walkDecls(property, (declaration) => {
        result = declaration.value;
      });
    });
    return result;
  }
  for (const width of [320, 390, 768, 1024, 1440]) {
    assert.equal(
      value(".contact-social-links", "grid-template-columns", width),
      width <= 700 ? "minmax(0, 1fr)" : "repeat(3, minmax(0, 1fr))",
    );
    assert.ok(
      parseInt(value(".contact-social-links a", "min-height", width)) >= 44,
    );
  }
});
