/**
 * Native Shopify Functions-compatible B2B Wholesale Pricing, MOQ & Net-Terms Engine.
 * Zero variant duplication, zero theme Liquid/JS injection, flat-rate pricing.
 */

export function evaluateWholesaleCart({
  customerTags = [],
  items = [],
  rules = [],
  netTermsDays = 0,
}) {
  const tagSet = new Set(customerTags.map((t) => String(t).trim().toLowerCase()));

  // Pick the highest-priority matching customer-tag rule
  const matchingRules = rules.filter((r) =>
    tagSet.has(String(r.customerTag || "").trim().toLowerCase())
  );
  if (matchingRules.length === 0) {
    const retailSubtotal = roundCents(
      items.reduce((sum, it) => sum + Number(it.unitPrice) * Number(it.quantity), 0)
    );
    return {
      isWholesale: false,
      appliedTag: null,
      moqPassed: true,
      moqErrors: [],
      retailSubtotal,
      wholesaleSubtotal: retailSubtotal,
      totalSavings: 0,
      netTermsDays: 0,
      lines: items.map((it) => ({
        sku: it.sku,
        quantity: it.quantity,
        unitPrice: roundCents(it.unitPrice),
        discountedUnitPrice: roundCents(it.unitPrice),
        lineTotal: roundCents(Number(it.unitPrice) * Number(it.quantity)),
      })),
    };
  }

  matchingRules.sort((a, b) => Number(b.priority || 0) - Number(a.priority || 0));
  const activeRule = matchingRules[0];

  const moqErrors = [];
  const totalUnits = items.reduce((s, it) => s + Number(it.quantity || 0), 0);
  if (activeRule.minOrderUnits && totalUnits < activeRule.minOrderUnits) {
    moqErrors.push(
      `Minimum wholesale order is ${activeRule.minOrderUnits} units (currently ${totalUnits}).`
    );
  }

  let retailSubtotal = 0;
  let wholesaleSubtotal = 0;

  const lines = items.map((it) => {
    const qty = Number(it.quantity || 0);
    const base = Number(it.unitPrice || 0);
    retailSubtotal += base * qty;

    if (activeRule.minLineQty && qty < activeRule.minLineQty) {
      moqErrors.push(
        `SKU ${it.sku} requires at least ${activeRule.minLineQty} units (currently ${qty}).`
      );
    }

    const skuOverride = activeRule.skuFixedPrices?.[it.sku];
    let discountedUnit = base;
    if (typeof skuOverride === "number" && skuOverride >= 0) {
      discountedUnit = Math.min(base, skuOverride);
    } else if (typeof activeRule.discountPercent === "number") {
      const pct = Math.max(0, Math.min(95, activeRule.discountPercent));
      discountedUnit = base * (1 - pct / 100);
    }

    discountedUnit = roundCents(discountedUnit);
    const lineTotal = roundCents(discountedUnit * qty);
    wholesaleSubtotal += lineTotal;

    return {
      sku: it.sku,
      quantity: qty,
      unitPrice: roundCents(base),
      discountedUnitPrice: discountedUnit,
      lineTotal,
    };
  });

  retailSubtotal = roundCents(retailSubtotal);
  wholesaleSubtotal = roundCents(wholesaleSubtotal);

  if (activeRule.minOrderAmount && wholesaleSubtotal < activeRule.minOrderAmount) {
    moqErrors.push(
      `Minimum wholesale subtotal is $${activeRule.minOrderAmount.toFixed(2)} (currently $${wholesaleSubtotal.toFixed(2)}).`
    );
  }

  return {
    isWholesale: true,
    appliedTag: activeRule.customerTag,
    moqPassed: moqErrors.length === 0,
    moqErrors,
    retailSubtotal,
    wholesaleSubtotal,
    totalSavings: roundCents(retailSubtotal - wholesaleSubtotal),
    netTermsDays: Number(netTermsDays || activeRule.defaultNetTermsDays || 0),
    lines,
  };
}

function roundCents(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}
