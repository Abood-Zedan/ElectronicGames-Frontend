import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { about, warranty } from "../src/content/companyInformation.js";
const require = createRequire(import.meta.url);
const postcss = require("postcss");
const tree = postcss.parse(
  readFileSync(
    new URL("../src/styles/information-pages.css", import.meta.url),
    "utf8",
  ),
);

function value(selector, property, width) {
  let result;
  tree.walkRules((rule) => {
    if (!rule.selectors.includes(selector)) return;
    for (let parent = rule.parent; parent; parent = parent.parent) {
      if (parent.type !== "atrule" || parent.name !== "media") continue;
      const conditions = [
        ...parent.params.matchAll(/(min|max)-width:\s*(\d+)px/g),
      ];
      if (
        !conditions.every(([, kind, size]) =>
          kind === "min" ? width >= +size : width <= +size,
        )
      )
        return;
    }
    rule.walkDecls(property, (declaration) => {
      result = declaration.value;
    });
  });
  return result;
}

for (const width of [320, 390, 768, 1024, 1440]) {
  test("Arabic information page layout at " + width + "px", () => {
    assert.equal(value(".information-content", "text-align", width), "start");
    assert.equal(
      value(".information-content", "overflow-wrap", width),
      "anywhere",
    );
    assert.equal(
      value(".information-purpose-grid", "grid-template-columns", width),
      width <= 700 ? "minmax(0, 1fr)" : "repeat(2, minmax(0, 1fr))",
    );
    assert.equal(
      value(".information-values", "grid-template-columns", width),
      width <= 700
        ? "minmax(0, 1fr)"
        : width <= 850
          ? "repeat(2, minmax(0, 1fr))"
          : "repeat(3, minmax(0, 1fr))",
    );
    assert.equal(
      value(".information-policy", "grid-template-columns", width),
      width <= 700 ? "minmax(0, 1fr)" : "58px minmax(0, 1fr)",
    );
  });
}

test("company facts and warranty structure preserve the supplied scope", () => {
  assert.equal(about.values.length, 5);
  assert.deepEqual(about.management, [
    { role: "المدير العام", name: "يقين زيدان" },
    { role: "المدير التنفيذي", name: "أحمد زيدان" },
  ]);
  assert.ok(about.introduction[1].includes("2020"));
  assert.equal(warranty.sections.length, 6);
  assert.equal(warranty.sections[3].exclusions.length, 4);
  assert.equal(
    warranty.sections[1].text,
    "تختلف مدة الضمان حسب نوع المنتج والشركة المصنعة أو المورد، ويتم توضيح مدة الضمان وشروطه للعميل قبل إتمام عملية الشراء.",
  );
});
