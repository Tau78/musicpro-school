import assert from "node:assert/strict";
import test from "node:test";

function displayDiscountPercent(priceEur, credits) {
  if (!Number.isFinite(credits) || credits <= 0 || !Number.isFinite(priceEur)) {
    return null;
  }
  return Math.round(((credits - priceEur) / credits) * 100);
}

const catalog = [
  { priceEur: 80, discountPercent: 5, annualQuantity: 15, credits: 84 },
  { priceEur: 150, discountPercent: 10, annualQuantity: 15, credits: 167 },
  { priceEur: 250, discountPercent: 15, annualQuantity: 10, credits: 294 },
  { priceEur: 350, discountPercent: 20, annualQuantity: 5, credits: 438 },
];

test("listino arrotondato: crediti interi e sconto mostrato 5/10/15/20", () => {
  for (const row of catalog) {
    assert.equal(Number.isInteger(row.credits), true);
    assert.equal(displayDiscountPercent(row.priceEur, row.credits), row.discountPercent);
    assert.equal(Number.isInteger(row.annualQuantity), true);
    assert.ok(row.annualQuantity > 0);
  }
  assert.deepEqual(
    catalog.map((row) => row.annualQuantity),
    [15, 15, 10, 5],
  );
});

test("a pezzi finiti il pacchetto non è in vetrina; lo sforamento admin resta visibile", () => {
  function remaining(annualQuantity, stockSold) {
    return annualQuantity - stockSold;
  }
  assert.equal(remaining(15, 0) > 0, true);
  assert.equal(remaining(15, 15) > 0, false);
  assert.equal(remaining(5, 6), -1);
});