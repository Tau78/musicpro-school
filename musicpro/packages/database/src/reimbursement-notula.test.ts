import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildReceiptsNote,
  buildVersatiRimborsoLine,
  compareReimbursementsByDocumentDesc,
  formatEuroPrefix,
  formatImportoPlain,
  formatPaymentMethodString,
  normalizePaymentMethodEuroDecimals,
  sortReimbursementsByDocumentDesc,
  type ReimbursementDisplay,
} from "./reimbursements.ts";

function stubReimbursement(
  overrides: Partial<ReimbursementDisplay> &
    Pick<ReimbursementDisplay, "fiscalYear" | "progressive">,
): ReimbursementDisplay {
  return {
    id: overrides.id ?? "id",
    memberId: "m",
    associateName: "Test",
    grossAmountEur: 0,
    generatedAt: overrides.generatedAt ?? "2025-06-01T12:00:00.000Z",
    receiptsAmountEur: 0,
    receiptsNotes: null,
    receiptsStatus: "mancante",
    paymentMethod: null,
    paymentDate: null,
    pdfUrl: null,
    pdfStoragePath: null,
    signatureRequired: false,
    signedAt: null,
    digitalSignRequested: false,
    signaturePngBase64: null,
    ...overrides,
  };
}

test("notule ordinate per numero documento (anno e progressivo desc)", () => {
  const rows = [
    stubReimbursement({ id: "1", fiscalYear: 2024, progressive: "03" }),
    stubReimbursement({ id: "2", fiscalYear: 2025, progressive: "01" }),
    stubReimbursement({ id: "3", fiscalYear: 2025, progressive: "02" }),
    stubReimbursement({ id: "4", fiscalYear: 2024, progressive: "10" }),
  ];
  const sorted = sortReimbursementsByDocumentDesc(rows);
  assert.deepEqual(
    sorted.map((r) => `${r.progressive}/${r.fiscalYear}`),
    ["02/2025", "01/2025", "10/2024", "03/2024"],
  );
  assert.ok(
    compareReimbursementsByDocumentDesc(
      stubReimbursement({ fiscalYear: 2025, progressive: "10" }),
      stubReimbursement({ fiscalYear: 2025, progressive: "2" }),
    ) < 0,
    "10/2025 precede 2/2025 (progressivo numerico decrescente)",
  );
});

test("format euro legacy: prefisso € e importo GAS", () => {
  assert.equal(formatEuroPrefix(100), "€ 100,00");
  assert.equal(formatImportoPlain(100), "100.00");
});

test("buildReceiptsNote usa € 100,00 come il GAS", () => {
  assert.equal(
    buildReceiptsNote({
      grossAmountEur: 100,
      receiptsAmountEur: 100,
      historicBalanceEur: 0,
    }),
    "Importo consegnato: € 100,00",
  );
});

test("payment method string usa punto decimale come il GAS", () => {
  assert.equal(
    formatPaymentMethodString([
      { method: "Bonifico Bancario", amount: 100 },
    ]),
    "Bonifico Bancario: € 100.00",
  );
  assert.equal(
    formatPaymentMethodString([
      { method: "Bonifico Bancario", amount: 50 },
      { method: "Contanti", amount: 30 },
    ]),
    "Bonifico Bancario: € 50.00, Contanti: € 30.00",
  );
});

test("normalizza virgole storiche nel metodo di pagamento", () => {
  assert.equal(
    normalizePaymentMethodEuroDecimals("Bonifico Bancario: € 100,00"),
    "Bonifico Bancario: € 100.00",
  );
});

test("riga Versati replica il template Google Doc", () => {
  assert.equal(
    buildVersatiRimborsoLine({
      paymentMethod: "Bonifico Bancario: € 100,00",
      grossAmountEur: 100,
      paymentDateLabel: "05/08/2026",
    }),
    "Versati a rimborso totale in Bonifico Bancario: € 100.00 il 05/08/2026",
  );
  assert.equal(
    buildVersatiRimborsoLine({
      paymentMethod: "Bonifico Bancario: € 100.00",
      grossAmountEur: 100,
      paymentDateLabel: "09/09/2026",
    }),
    "Versati a rimborso totale in Bonifico Bancario: € 100.00 il 09/09/2026",
  );
  assert.equal(
    buildVersatiRimborsoLine({
      paymentMethod: "Bonifico Bancario",
      grossAmountEur: 100,
      paymentDateLabel: "05/08/2026",
    }),
    "Versati a rimborso totale in Bonifico Bancario: € 100.00 il 05/08/2026",
  );
});
