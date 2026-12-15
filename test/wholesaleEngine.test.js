import test from "node:test";
import assert from "node:assert/strict";
import { evaluateWholesaleCart } from "../src/wholesaleEngine.js";

const SAMPLE_RULES = [
  {
    customerTag: "wholesale-silver",
    priority: 1,
    discountPercent: 25,
    minOrderUnits: 10,
    defaultNetTermsDays: 15,
  },
  {
    customerTag: "wholesale-vip",
    priority: 2,
    discountPercent: 40,
    minOrderUnits: 20,
    minLineQty: 5,
    defaultNetTermsDays: 30,
    skuFixedPrices: { "JACKET-BLK": 55.0 },
  },
];

test("retail shoppers see unmodified retail pricing", () => {
  const res = evaluateWholesaleCart({
    customerTags: ["newsletter"],
    items: [{ sku: "TEE-WHT", unitPrice: 30, quantity: 2 }],
    rules: SAMPLE_RULES,
  });
  assert.equal(res.isWholesale, false);
  assert.equal(res.wholesaleSubtotal, 60);
  assert.equal(res.totalSavings, 0);
  assert.equal(res.moqPassed, true);
});

test("wholesale-vip applies priority rule, SKU override, MOQ pass, and Net-30", () => {
  const res = evaluateWholesaleCart({
    customerTags: ["wholesale-silver", "wholesale-vip"],
    items: [
      { sku: "TEE-WHT", unitPrice: 30, quantity: 15 },
      { sku: "JACKET-BLK", unitPrice: 120, quantity: 5 },
    ],
    rules: SAMPLE_RULES,
  });
  assert.equal(res.isWholesale, true);
  assert.equal(res.appliedTag, "wholesale-vip");
  assert.equal(res.moqPassed, true);
  assert.equal(res.netTermsDays, 30);
  assert.equal(res.retailSubtotal, 1050);
  assert.equal(res.wholesaleSubtotal, 545);
  assert.equal(res.totalSavings, 505);
});

test("MOQ failure flags exact unit and line-item errors", () => {
  const res = evaluateWholesaleCart({
    customerTags: ["wholesale-vip"],
    items: [{ sku: "TEE-WHT", unitPrice: 30, quantity: 3 }],
    rules: SAMPLE_RULES,
  });
  assert.equal(res.moqPassed, false);
  assert.equal(res.moqErrors.length, 2);
});
