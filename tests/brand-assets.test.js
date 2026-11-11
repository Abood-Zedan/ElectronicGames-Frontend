import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { brandLogos } from "../src/mocks/brandLogos.js";
import { brands } from "../src/mocks/catalog.js";

test("each homepage brand resolves to a valid local logo, without invented fallbacks", () => {
  assert.deepEqual(Object.keys(brandLogos).sort(), [...brands].sort());
  for (const brand of brands) {
    const path = brandLogos[brand];
    assert.match(path, /^\/images\/brands\/[a-z-]+\.(png|svg)$/);
    const bytes = readFileSync(new URL("../public" + path, import.meta.url));
    if (path.endsWith(".png")) {
      assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
      assert.ok(bytes.readUInt32BE(16) > 0 && bytes.readUInt32BE(20) > 0);
    } else {
      const dom = new JSDOM(bytes.toString(), { contentType: "image/svg+xml" });
      assert.equal(dom.window.document.documentElement.localName, "svg");
      assert.equal(
        dom.window.document.querySelector("script, foreignObject"),
        null,
      );
      dom.window.close();
    }
  }
});
