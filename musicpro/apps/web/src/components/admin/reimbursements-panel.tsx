"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

import {
  DEFAULT_PAYMENT_METHODS,
  RECEIPTS_STATUS_LABELS,
  deleteReimbursements,
  formatEuro,
  formatPaymentMethodString,
  formatReimbursementDateItalian,
  generateReimbursementsBatch,
  getCurrentMember,
  getMemberReceiptsBalance,
  isExternalPdfUrl,
  listRecentReimbursementAssociates,
  listReimbursements,
  paymentPartsMatchGross,
  updateReceiptsAmount,
  type MemberSummary,
  type PaymentPart,
  type RecentReimbursementAssociate,
  type ReimbursementDisplay,
} from "@musicpro/database";

import { CollapsibleSection } from "@/components/admin/collapsible-section";
import {
  generateReimbursementHtml,
  openPrintableNotula,
} from "@/lib/reimbursements/pdf";
import {
  generateReimbursementReportPdf,
  type ReimbursementReportPdfRow,
} from "@/lib/reimbursements/report-pdf";
import { createClient } from "@/lib/supabase/client";

interface ReimbursementsPanelProps {
  initialYear: number;
  members: MemberSummary[];
  canDelete: boolean;
  isDocenteOnly: boolean;
}

interface PaymentLineState {
  id: string;
  method: string;
  amount: string;
}

interface GenerateCardState {
  id: string;
  memberId: string;
  amount: string;
  receiptsAmount: string;
  paymentDate: string;
  paymentLines: PaymentLineState[];
  sendEmail: boolean;
  /** Magic link firma invece dell'email notula con allegato. */
  digitalSign: boolean;
  useSurplus: boolean;
  balanceEur: number | null;
  balanceLoading: boolean;
}

function newId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function todayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseAmount(value: string): number {
  const n = parseFloat(value.replace(",", ".").trim());
  return Number.isFinite(n) ? n : NaN;
}

function defaultPaymentLines(): PaymentLineState[] {
  return [
    {
      id: newId(),
      method: DEFAULT_PAYMENT_METHODS[0],
      amount: "",
    },
  ];
}

function createEmptyCard(memberId = ""): GenerateCardState {
  return {
    id: newId(),
    memberId,
    amount: "",
    receiptsAmount: "",
    paymentDate: todayIsoDate(),
    paymentLines: defaultPaymentLines(),
    sendEmail: true,
    digitalSign: false,
    useSurplus: false,
    balanceEur: null,
    balanceLoading: false,
  };
}

export function ReimbursementsPanel({
  initialYear,
  members,
  canDelete,
  isDocenteOnly,
}: ReimbursementsPanelProps) {
  const supabase = createClient();

  const [year, setYear] = useState(initialYear);
  const [memberFilter, setMemberFilter] = useState("");
  const [associateQuery, setAssociateQuery] = useState("");
  const [reimbursements, setReimbursements] = useState<ReimbursementDisplay[]>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentMemberId, setCurrentMemberId] = useState<string | null>(null);

  const [cards, setCards] = useState<GenerateCardState[]>([createEmptyCard()]);
  const [generating, setGenerating] = useState(false);
  const [generateMessage, setGenerateMessage] = useState<string | null>(null);
  const [recentAssociates, setRecentAssociates] = useState<
    RecentReimbursementAssociate[]
  >([]);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);

  const [editingReceiptsId, setEditingReceiptsId] = useState<string | null>(
    null,
  );
  const [editingReceiptsValue, setEditingReceiptsValue] = useState("");

  const [reportYear, setReportYear] = useState(initialYear);
  const [reportMemberId, setReportMemberId] = useState("");
  const [reportQuery, setReportQuery] = useState("");
  const [reportRows, setReportRows] = useState<ReimbursementDisplay[]>([]);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportExporting, setReportExporting] = useState(false);
  const [pdfBusyId, setPdfBusyId] = useState<string | null>(null);
  const [emailBusyId, setEmailBusyId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const result = await listReimbursements(supabase, {
        fiscalYear: year,
        memberId: memberFilter || undefined,
      });
      setReimbursements(result.reimbursements);
      setSelectedIds(new Set());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Errore nel caricamento rimborsi",
      );
    } finally {
      setLoading(false);
    }
  }, [memberFilter, supabase, year]);

  useEffect(() => {
    void getCurrentMember(supabase).then((member) => {
      setCurrentMemberId(member?.id ?? null);
      if (isDocenteOnly && member) {
        setMemberFilter(member.id);
        const card = createEmptyCard(member.id);
        setCards([card]);
        setReportMemberId(member.id);
        void getMemberReceiptsBalance(supabase, member.id)
          .then((bal) => {
            setCards((prev) =>
              prev.map((c) =>
                c.id === card.id
                  ? { ...c, balanceEur: bal.balanceEur, balanceLoading: false }
                  : c,
              ),
            );
          })
          .catch(() => {
            /* ignore */
          });
      }
    });
  }, [isDocenteOnly, supabase]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (isDocenteOnly) {
      setRecentAssociates([]);
      return;
    }
    void listRecentReimbursementAssociates(supabase, 10)
      .then(setRecentAssociates)
      .catch(() => setRecentAssociates([]));
  }, [isDocenteOnly, supabase, reimbursements.length]);

  const updateCard = useCallback(
    (cardId: string, patch: Partial<GenerateCardState>) => {
      setCards((prev) =>
        prev.map((c) => (c.id === cardId ? { ...c, ...patch } : c)),
      );
    },
    [],
  );

  const refreshBalance = useCallback(
    async (cardId: string, memberId: string) => {
      if (!memberId) {
        updateCard(cardId, { balanceEur: null, useSurplus: false });
        return;
      }
      updateCard(cardId, { balanceLoading: true });
      try {
        const bal = await getMemberReceiptsBalance(supabase, memberId);
        updateCard(cardId, {
          balanceEur: bal.balanceEur,
          balanceLoading: false,
          useSurplus: false,
        });
      } catch {
        updateCard(cardId, {
          balanceEur: null,
          balanceLoading: false,
          useSurplus: false,
        });
      }
    },
    [supabase, updateCard],
  );

  function applySurplusToReceipts(card: GenerateCardState, use: boolean) {
    const gross = parseAmount(card.amount);
    const surplus = card.balanceEur ?? 0;
    if (!use || !(surplus > 0) || Number.isNaN(gross)) {
      return card.receiptsAmount;
    }
    const calc = Math.max(0, gross - surplus);
    return calc.toFixed(2).replace(".", ",");
  }

  async function handleUpdateReceipts(id: string) {
    const amount = parseAmount(editingReceiptsValue);
    if (Number.isNaN(amount) || amount < 0) {
      setError("Importo ricevute non valido.");
      return;
    }

    const result = await updateReceiptsAmount(supabase, id, amount);
    if (!result.success) {
      setError(result.errorMessage ?? "Errore aggiornamento ricevute.");
      return;
    }

    setEditingReceiptsId(null);
    void loadData();
  }

  async function handleGenerate() {
    setGenerateMessage(null);
    setError(null);

    if (!currentMemberId) {
      setError("Sessione non valida.");
      return;
    }

    const inputs: Array<{
      memberId: string;
      fiscalYear: number;
      grossAmountEur: number;
      paymentMethod: string;
      paymentDate?: string;
      receiptsAmountEur?: number;
      sendEmail: boolean;
      digitalSign: boolean;
    }> = [];

    for (const card of cards) {
      const memberId = isDocenteOnly ? currentMemberId : card.memberId;
      const amount = parseAmount(card.amount);
      let receipts = parseAmount(card.receiptsAmount);
      if (Number.isNaN(receipts)) receipts = amount;

      const parts: PaymentPart[] = card.paymentLines
        .map((line) => ({
          method: line.method,
          amount: parseAmount(line.amount),
        }))
        .filter((p) => p.method && !Number.isNaN(p.amount) && p.amount > 0);

      if (
        !memberId ||
        Number.isNaN(amount) ||
        amount <= 0 ||
        !card.paymentDate ||
        parts.length === 0 ||
        !paymentPartsMatchGross(parts, amount)
      ) {
        setError(
          "Alcune schede non sono complete o la somma dei pagamenti non corrisponde al totale (±0,01).",
        );
        return;
      }

      inputs.push({
        memberId,
        fiscalYear: year,
        grossAmountEur: amount,
        paymentMethod: formatPaymentMethodString(parts),
        paymentDate: card.paymentDate,
        receiptsAmountEur: receipts,
        sendEmail: card.sendEmail || card.digitalSign,
        digitalSign: card.digitalSign,
      });
    }

    setGenerating(true);

    try {
      const batch = await generateReimbursementsBatch(
        supabase,
        inputs.map(({ sendEmail: _s, digitalSign, ...rest }) => ({
          ...rest,
          digitalSignRequested: digitalSign,
        })),
        currentMemberId,
      );

      if (batch.createdIds.length === 0) {
        setError(batch.errorMessage ?? "Nessun rimborso generato.");
        setGenerating(false);
        return;
      }

      let pdfOk = 0;
      let pdfFailed = 0;
      let emailSent = 0;
      let emailSkipped = 0;
      let emailFailed = 0;
      const flowErrors: string[] = [];

      for (let i = 0; i < batch.results.length; i++) {
        const result = batch.results[i];
        const input = inputs[i];
        if (!result?.success || !result.id || !input) continue;
        const id = result.id;

        try {
          const pdfRes = await fetch(
            `/api/admin/reimbursements/${encodeURIComponent(id)}/pdf`,
            { method: "POST" },
          );
          const pdfPayload = (await pdfRes.json().catch(() => ({}))) as {
            success?: boolean;
            message?: string;
            driveError?: string;
            storageError?: string;
          };
          if (pdfRes.ok && pdfPayload.success) {
            pdfOk += 1;
            if (pdfPayload.driveError) {
              flowErrors.push(`Drive: ${pdfPayload.driveError}`);
            }
          } else {
            pdfFailed += 1;
            if (pdfPayload.message) flowErrors.push(pdfPayload.message);
          }
        } catch (err) {
          pdfFailed += 1;
          flowErrors.push(
            err instanceof Error ? err.message : "Errore generazione PDF",
          );
        }

        if (input.sendEmail || input.digitalSign) {
          try {
            const emailRes = await fetch(
              `/api/admin/reimbursements/${encodeURIComponent(id)}/email`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ digitalSign: input.digitalSign }),
              },
            );
            const payload = (await emailRes.json().catch(() => ({}))) as {
              sent?: boolean;
              skipped?: boolean;
              message?: string;
            };
            if (payload.sent) emailSent += 1;
            else if (payload.skipped) emailSkipped += 1;
            else {
              emailFailed += 1;
              if (payload.message) flowErrors.push(payload.message);
            }
          } catch (err) {
            emailFailed += 1;
            flowErrors.push(
              err instanceof Error
                ? err.message
                : input.digitalSign
                  ? "Errore invio link firma"
                  : "Errore invio email docente",
            );
          }
        }
      }

      const partsMsg = [
        `${batch.createdIds.length} rimborso/i registrato/i`,
        pdfOk ? `${pdfOk} PDF` : null,
        pdfFailed ? `${pdfFailed} PDF NON generati` : null,
        emailSent ? `${emailSent} email inviate` : null,
        emailSkipped ? `${emailSkipped} senza email docente` : null,
        emailFailed ? `${emailFailed} email NON inviate` : null,
        batch.success ? null : "(alcuni errori in generazione)",
      ].filter(Boolean);

      setGenerateMessage(partsMsg.join(" · "));
      if (pdfFailed > 0 || emailFailed > 0 || flowErrors.length > 0) {
        setError(
          flowErrors[0] ??
            "PDF o email non completati. Riprova da Genera PDF o controlla RESEND_API_KEY / GOOGLE_SMTP_*.",
        );
      }
      setCards([
        createEmptyCard(isDocenteOnly ? (currentMemberId ?? "") : ""),
      ]);
      void loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Errore durante la generazione.",
      );
    } finally {
      setGenerating(false);
    }
  }

  async function handleBulkDelete() {
    const ids = visibleReimbursements
      .filter((row) => selectedIds.has(row.id))
      .map((row) => row.id);
    if (!canDelete || ids.length === 0) return;
    setBulkBusy(true);
    const result = await deleteReimbursements(supabase, ids);
    setBulkBusy(false);
    setDeleteConfirm(false);
    if (!result.success) {
      setError(result.errorMessage ?? "Impossibile eliminare i rimborsi.");
      return;
    }
    void loadData();
  }

  async function handleBulkEmail() {
    const ids = visibleReimbursements
      .filter((row) => selectedIds.has(row.id))
      .map((row) => row.id);
    if (ids.length === 0) return;
    setBulkBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/reimbursements/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      const payload = (await res.json()) as {
        success?: boolean;
        sent?: number;
        skipped?: number;
        failed?: number;
        message?: string;
      };
      if ((payload.failed ?? 0) > 0 || (!res.ok && !payload.success)) {
        setError(
          payload.message ??
            "Errore invio email. Controlla RESEND_API_KEY / GOOGLE_SMTP_* e gli indirizzi associati.",
        );
      }
      setGenerateMessage(
        `Email bulk: ${payload.sent ?? 0} inviate, ${payload.skipped ?? 0} senza email associato, ${payload.failed ?? 0} errori.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Errore email bulk.");
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleSendEmail(item: ReimbursementDisplay) {
    setEmailBusyId(item.id);
    setError(null);
    try {
      // Se già firmata, reinvia la notula con allegato (non un nuovo link firma).
      const digitalSign =
        item.digitalSignRequested && !item.signedAt;
      const res = await fetch(
        `/api/admin/reimbursements/${encodeURIComponent(item.id)}/email`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ digitalSign }),
        },
      );
      const payload = (await res.json().catch(() => ({}))) as {
        sent?: boolean;
        skipped?: boolean;
        success?: boolean;
        message?: string;
        recipient?: string;
      };
      if (payload.sent) {
        setGenerateMessage(payload.message ?? "Email inviata");
      } else if (payload.skipped) {
        setGenerateMessage(
          payload.message ?? "Invio saltato: email associato mancante",
        );
      } else {
        setError(
          payload.message ??
            "Email non inviata. Controlla RESEND_API_KEY / GOOGLE_SMTP_* e l'indirizzo associato.",
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Errore invio email");
    } finally {
      setEmailBusyId(null);
    }
  }

  function emailActionLabel(item: ReimbursementDisplay): string {
    if (item.signedAt) return "Reinvia notula";
    if (item.digitalSignRequested) return "Reinvia link firma";
    return "Invia email";
  }

  function openInPreview(
    preview: Window | null,
    url: string,
  ): boolean {
    if (preview && !preview.closed) {
      preview.location.href = url;
      return true;
    }
    const fallback = window.open(url, "_blank", "noopener,noreferrer");
    return Boolean(fallback);
  }

  function pdfUrlFromPayload(payload: {
    pdfUrl?: string | null;
    pdfBase64?: string;
  }): string | null {
    if (payload.pdfUrl && !payload.pdfUrl.startsWith("data:")) {
      return payload.pdfUrl;
    }
    if (payload.pdfBase64) {
      const bin = atob(payload.pdfBase64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    }
    if (payload.pdfUrl?.startsWith("data:application/pdf")) {
      const comma = payload.pdfUrl.indexOf(",");
      if (comma > 0) {
        return pdfUrlFromPayload({ pdfBase64: payload.pdfUrl.slice(comma + 1) });
      }
    }
    return null;
  }

  type PdfPayload = {
    pdfUrl?: string | null;
    pdfBase64?: string;
    success?: boolean;
    message?: string;
  };

  async function fetchReimbursementPdf(
    id: string,
    method: "GET" | "POST",
  ): Promise<{ ok: boolean; payload: PdfPayload }> {
    const res = await fetch(
      `/api/admin/reimbursements/${encodeURIComponent(id)}/pdf`,
      { method },
    );
    const payload = (await res.json().catch(() => ({}))) as PdfPayload;
    return { ok: res.ok, payload };
  }

  /** Preferisce blob/storage (stampabile); evita Drive viewer. */
  async function resolvePrintablePdfUrl(
    item: ReimbursementDisplay,
  ): Promise<{ url: string | null; message?: string; refreshed?: boolean }> {
    if (item.pdfStoragePath || (item.pdfUrl && !isExternalPdfUrl(item.pdfUrl))) {
      const { payload } = await fetchReimbursementPdf(item.id, "GET");
      if (payload.pdfBase64) {
        return { url: pdfUrlFromPayload({ pdfBase64: payload.pdfBase64 }) };
      }
      const url = pdfUrlFromPayload(payload);
      if (url && !isExternalPdfUrl(url)) return { url };
    }

    const generated = await fetchReimbursementPdf(item.id, "POST");
    if (generated.payload.pdfBase64) {
      return {
        url: pdfUrlFromPayload({ pdfBase64: generated.payload.pdfBase64 }),
        refreshed: true,
      };
    }
    const url = pdfUrlFromPayload(generated.payload);
    if (url && !isExternalPdfUrl(url)) {
      return { url, refreshed: true };
    }
    return {
      url: null,
      message:
        generated.payload.message ??
        "Impossibile preparare il PDF per la stampa.",
      refreshed: true,
    };
  }

  function triggerPdfPrint(url: string): boolean {
    const iframe = document.createElement("iframe");
    iframe.setAttribute("aria-hidden", "true");
    iframe.setAttribute("title", "Stampa notula");
    Object.assign(iframe.style, {
      position: "fixed",
      right: "0",
      bottom: "0",
      width: "0",
      height: "0",
      border: "0",
    });
    iframe.src = url;
    document.body.appendChild(iframe);

    let printed = false;
    const cleanup = () => {
      window.setTimeout(() => {
        try {
          iframe.remove();
        } catch {
          /* ignore */
        }
        if (url.startsWith("blob:")) {
          try {
            URL.revokeObjectURL(url);
          } catch {
            /* ignore */
          }
        }
      }, 60_000);
    };

    const doPrint = () => {
      if (printed) return true;
      printed = true;
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        cleanup();
        return true;
      } catch {
        cleanup();
        return openInPreview(null, url);
      }
    };

    iframe.onload = () => {
      window.setTimeout(() => {
        if (!doPrint()) {
          setError(
            "Il browser ha bloccato la stampa. Consenti i popup o apri Visualizza PDF.",
          );
        }
      }, 400);
    };

    // Fallback se onload non scatta (alcuni viewer PDF)
    window.setTimeout(() => {
      if (!printed && document.body.contains(iframe)) {
        doPrint();
      }
    }, 1500);

    return true;
  }

  async function openPdf(item: ReimbursementDisplay) {
    setError(null);
    setPdfBusyId(item.id);
    const preview = window.open("about:blank", "_blank");

    try {
      if (item.pdfUrl && isExternalPdfUrl(item.pdfUrl)) {
        if (!openInPreview(preview, item.pdfUrl)) {
          setError("Il browser ha bloccato il PDF. Consenti i popup per questa pagina.");
        }
        return;
      }

      let { payload } =
        item.pdfStoragePath || item.pdfUrl
          ? await fetchReimbursementPdf(item.id, "GET")
          : { payload: { success: false } as PdfPayload };
      if (!payload.pdfUrl && !payload.pdfBase64) {
        const generated = await fetchReimbursementPdf(item.id, "POST");
        payload = generated.payload;
        void loadData();
        if (!generated.ok && !payload.pdfBase64 && !payload.pdfUrl) {
          setError(payload.message ?? "Impossibile generare il PDF.");
        }
      }

      const url = pdfUrlFromPayload(payload);
      if (url) {
        if (!openInPreview(preview, url)) {
          setError("Il browser ha bloccato il PDF. Consenti i popup per questa pagina.");
        }
        return;
      }

      preview?.close();
      if (payload.message) setError(payload.message);
      openPrintableNotula(
        generateReimbursementHtml({
          progressive: item.progressive,
          fiscalYear: item.fiscalYear,
          associateName: item.associateName,
          grossAmountEur: item.grossAmountEur,
          paymentMethod: item.paymentMethod,
          paymentDate: item.paymentDate,
          receiptsAmountEur: item.receiptsAmountEur,
          receiptsNote: item.receiptsNotes,
          generatedAt: item.generatedAt,
          signedAt: item.signedAt,
        }),
      );
    } catch (err) {
      preview?.close();
      setError(
        err instanceof Error ? err.message : "Errore durante l'apertura del PDF.",
      );
    } finally {
      setPdfBusyId(null);
    }
  }

  async function printPdf(item: ReimbursementDisplay) {
    setError(null);
    setPdfBusyId(item.id);
    try {
      const resolved = await resolvePrintablePdfUrl(item);
      if (resolved.refreshed) void loadData();
      if (!resolved.url) {
        setError(resolved.message ?? "PDF non disponibile per la stampa.");
        // Fallback: HTML stampabile
        openPrintableNotula(
          generateReimbursementHtml({
            progressive: item.progressive,
            fiscalYear: item.fiscalYear,
            associateName: item.associateName,
            grossAmountEur: item.grossAmountEur,
            paymentMethod: item.paymentMethod,
            paymentDate: item.paymentDate,
            receiptsAmountEur: item.receiptsAmountEur,
            receiptsNote: item.receiptsNotes,
            generatedAt: item.generatedAt,
            signedAt: item.signedAt,
          }),
        );
        return;
      }
      triggerPdfPrint(resolved.url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Errore durante la stampa del PDF.",
      );
    } finally {
      setPdfBusyId(null);
    }
  }

  async function loadReport() {
    setReportLoading(true);
    try {
      const result = await listReimbursements(supabase, {
        fiscalYear: reportYear,
        memberId:
          (isDocenteOnly ? currentMemberId : reportMemberId) || undefined,
      });
      setReportRows(result.reimbursements);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Errore caricamento report.",
      );
    } finally {
      setReportLoading(false);
    }
  }

  const associateQueryNormalized = associateQuery.trim().toLowerCase();
  const visibleReimbursements = useMemo(() => {
    if (!associateQueryNormalized) return reimbursements;
    return reimbursements.filter((item) =>
      item.associateName.toLowerCase().includes(associateQueryNormalized),
    );
  }, [associateQueryNormalized, reimbursements]);
  const visibleTotal = useMemo(
    () =>
      visibleReimbursements.reduce((sum, item) => sum + item.grossAmountEur, 0),
    [visibleReimbursements],
  );

  const reportQueryNormalized = reportQuery.trim().toLowerCase();
  const filteredReportRows = useMemo(() => {
    if (!reportQueryNormalized) return reportRows;
    return reportRows.filter((row) =>
      row.associateName.toLowerCase().includes(reportQueryNormalized),
    );
  }, [reportQueryNormalized, reportRows]);

  const reportSummary = useMemo(() => {
    const map = new Map<string, { name: string; total: number }>();
    for (const row of filteredReportRows) {
      const prev = map.get(row.memberId);
      if (prev) {
        prev.total += row.grossAmountEur;
      } else {
        map.set(row.memberId, {
          name: row.associateName,
          total: row.grossAmountEur,
        });
      }
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "it"));
  }, [filteredReportRows]);

  const reportGrandTotal = filteredReportRows.reduce(
    (s, r) => s + r.grossAmountEur,
    0,
  );

  function toReportPdfRows(
    rows: ReimbursementDisplay[],
  ): ReimbursementReportPdfRow[] {
    return rows.map((row) => ({
      associateName: row.associateName,
      fiscalYear: row.fiscalYear,
      progressive: row.progressive,
      grossAmountEur: row.grossAmountEur,
      generatedAt: row.generatedAt,
      receiptsAmountEur: row.receiptsAmountEur,
      receiptsStatusLabel: RECEIPTS_STATUS_LABELS[row.receiptsStatus],
      paymentMethod: row.paymentMethod,
      paymentDate: row.paymentDate,
    }));
  }

  async function downloadPdf(
    kind: "summary" | "detailed" | "elenco",
    rows: ReimbursementDisplay[],
    yearForFile: number,
    filterLabel?: string,
  ) {
    setReportExporting(true);
    setError(null);
    try {
      const pdf = await generateReimbursementReportPdf({
        kind,
        year: yearForFile,
        rows: toReportPdfRows(rows),
        filterLabel,
      });
      const blob = new Blob([pdf.bytes as BlobPart], {
        type: pdf.contentType,
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = pdf.filename;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Impossibile creare il PDF.",
      );
    } finally {
      setReportExporting(false);
    }
  }

  function openPrintableReport(kind: "summary" | "detailed") {
    const title =
      kind === "summary"
        ? `REPORT TOTALE RIMBORSI ANNO ${reportYear}`
        : `REPORT DETTAGLIATO RIMBORSI ANNO ${reportYear}`;

    let body = "";
    if (kind === "summary") {
      body = `<table><thead><tr><th>Associato</th><th>Totale</th></tr></thead><tbody>${reportSummary
        .map(
          (r) =>
            `<tr><td>${escapeHtml(r.name)}</td><td>${escapeHtml(formatEuro(r.total))}</td></tr>`,
        )
        .join("")}<tr><td><strong>TOTALE</strong></td><td><strong>${escapeHtml(formatEuro(reportGrandTotal))}</strong></td></tr></tbody></table>`;
    } else {
      body = `<table><thead><tr><th>Associato</th><th>Prog.</th><th>Importo</th><th>Data</th><th>Ricevute</th><th>Stato</th></tr></thead><tbody>${filteredReportRows
        .map(
          (r) =>
            `<tr><td>${escapeHtml(r.associateName)}</td><td>${escapeHtml(r.progressive)}</td><td>${escapeHtml(formatEuro(r.grossAmountEur))}</td><td>${escapeHtml(formatReimbursementDateItalian(r.generatedAt))}</td><td>${escapeHtml(formatEuro(r.receiptsAmountEur))}</td><td>${escapeHtml(RECEIPTS_STATUS_LABELS[r.receiptsStatus])}</td></tr>`,
        )
        .join("")}</tbody></table>`;
    }

    openPrintableNotula(`<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"/><title>${escapeHtml(title)}</title>
      <style>body{font-family:system-ui,sans-serif;padding:24px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ccc;padding:8px;text-align:left}th{background:#f5f5f5}</style>
      </head><body><h1>${escapeHtml(title)}</h1>${body}</body></html>`);
  }

  const allSelected =
    visibleReimbursements.length > 0 &&
    visibleReimbursements.every((r) => selectedIds.has(r.id));
  const selectedVisibleCount = visibleReimbursements.filter((row) =>
    selectedIds.has(row.id),
  ).length;

  const yearOptions = Array.from({ length: 6 }, (_, i) => initialYear - i);

  return (
    <div className="space-y-8">
      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      {generateMessage ? (
        <p className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          {generateMessage}
        </p>
      ) : null}

      <section className="rounded-2xl border border-neutral-200/80 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-[var(--brand)]">
              Genera rimborsi
            </h2>
            <p className="mt-1 text-sm text-neutral-500">
              Compila la notula. I pagamenti devono sommare l&apos;importo lordo.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setCards((prev) => [
                ...prev,
                createEmptyCard(isDocenteOnly ? (currentMemberId ?? "") : ""),
              ])
            }
            className="text-sm font-medium text-[var(--brand)] underline-offset-2 hover:underline"
          >
            + Aggiungi scheda
          </button>
        </div>

        <div className="mt-6 space-y-5">
          {cards.map((card, index) => (
            <GenerateCard
              key={card.id}
              index={index}
              card={card}
              members={members}
              recentAssociates={recentAssociates}
              isDocenteOnly={isDocenteOnly}
              canRemove={cards.length > 1}
              showCardLabel={cards.length > 1}
              onRemove={() =>
                setCards((prev) => prev.filter((c) => c.id !== card.id))
              }
              onChange={(patch) => updateCard(card.id, patch)}
              onMemberChange={(memberId) => {
                updateCard(card.id, { memberId });
                void refreshBalance(card.id, memberId);
              }}
              onToggleSurplus={(use) => {
                const receiptsAmount = applySurplusToReceipts(card, use);
                updateCard(card.id, { useSurplus: use, receiptsAmount });
              }}
              onGrossBlur={() => {
                if (card.useSurplus) {
                  updateCard(card.id, {
                    receiptsAmount: applySurplusToReceipts(card, true),
                  });
                } else if (!card.receiptsAmount.trim() && card.amount.trim()) {
                  updateCard(card.id, { receiptsAmount: card.amount });
                }
                // Sync first payment line if alone and empty
                if (
                  card.paymentLines.length === 1 &&
                  !card.paymentLines[0]?.amount.trim() &&
                  card.amount.trim()
                ) {
                  updateCard(card.id, {
                    paymentLines: [
                      { ...card.paymentLines[0]!, amount: card.amount },
                    ],
                  });
                }
              }}
            />
          ))}
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGenerate()}
            className="w-full rounded-xl bg-[var(--brand)] px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[var(--brand)]/90 disabled:opacity-50 sm:w-auto"
          >
            {generating
              ? "Generazione…"
              : cards.length > 1
                ? `Genera ${cards.length} notule`
                : "Genera"}
          </button>
        </div>
      </section>

      <CollapsibleSection
        title="Elenco rimborsi"
        defaultOpen={false}
        description={
          loading
            ? "Caricamento…"
            : `${visibleReimbursements.length} notul${visibleReimbursements.length === 1 ? "a" : "e"} · ${formatEuro(visibleTotal)}`
        }
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <Field label="Anno">
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className={selectClass}
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </Field>

          {!isDocenteOnly ? (
            <Field label="Associato">
              <input
                type="search"
                value={associateQuery}
                onChange={(e) => setAssociateQuery(e.target.value)}
                placeholder="Cerca nome…"
                className={inputClass}
              />
            </Field>
          ) : null}

          <div className="flex items-center gap-3 sm:ml-auto">
            <p className="text-sm text-neutral-600">
              Totale:{" "}
              <strong className="text-[var(--brand)]">
                {formatEuro(visibleTotal)}
              </strong>
            </p>
            <button
              type="button"
              disabled={reportExporting || visibleReimbursements.length === 0}
              onClick={() =>
                void downloadPdf(
                  "elenco",
                  visibleReimbursements,
                  year,
                  associateQuery.trim() || undefined,
                )
              }
              className="rounded-lg bg-[var(--brand)] px-3 py-2 text-sm font-medium text-white hover:bg-[var(--brand)]/90 disabled:opacity-50"
            >
              {reportExporting ? "PDF…" : "PDF"}
            </button>
          </div>
        </div>

        {selectedVisibleCount > 0 ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className="text-sm text-neutral-600">
              {selectedVisibleCount} selezionati
            </span>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleBulkEmail()}
              className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-50 disabled:opacity-50"
            >
              Invia / Reinvia
            </button>
            {canDelete ? (
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => setDeleteConfirm(true)}
                className="rounded-lg border border-red-200 px-3 py-1.5 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                Elimina
              </button>
            ) : null}
          </div>
        ) : null}

        {loading ? (
          <p className="text-sm text-neutral-500">Caricamento…</p>
        ) : reimbursements.length === 0 ? (
          <p className="text-sm text-neutral-500">
            Nessun rimborso per i filtri selezionati.
          </p>
        ) : visibleReimbursements.length === 0 ? (
          <p className="text-sm text-neutral-500">
            Nessun associato corrisponde alla ricerca.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
            <table className="min-w-full text-sm">
              <thead className="border-b border-neutral-200 bg-neutral-50 text-left text-neutral-600">
                <tr>
                  <th className="px-3 py-3">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedIds(
                            new Set(visibleReimbursements.map((r) => r.id)),
                          );
                        } else {
                          setSelectedIds(new Set());
                        }
                      }}
                      aria-label="Seleziona tutti"
                    />
                  </th>
                  <th className="px-4 py-3 font-medium">Associato</th>
                  <th className="px-4 py-3 font-medium">Prog.</th>
                  <th className="px-4 py-3 font-medium">Importo</th>
                  <th className="px-4 py-3 font-medium">Data</th>
                  <th className="px-4 py-3 font-medium">Ricevute</th>
                  <th className="px-4 py-3 font-medium">Stato</th>
                  <th className="px-4 py-3 font-medium">Firma</th>
                  <th className="px-4 py-3 font-medium">PDF</th>
                  <th className="px-4 py-3 font-medium">Azioni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {visibleReimbursements.map((item) => (
                  <tr key={item.id} className="text-neutral-800">
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(item.id)}
                        onChange={(e) => {
                          setSelectedIds((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(item.id);
                            else next.delete(item.id);
                            return next;
                          });
                        }}
                        aria-label={`Seleziona ${item.progressive}`}
                      />
                    </td>
                    <td className="px-4 py-3">{item.associateName}</td>
                    <td className="px-4 py-3">{item.progressive}</td>
                    <td className="px-4 py-3">
                      {formatEuro(item.grossAmountEur)}
                    </td>
                    <td className="px-4 py-3">
                      {formatReimbursementDateItalian(item.generatedAt)}
                    </td>
                    <td className="px-4 py-3">
                      {editingReceiptsId === item.id ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={editingReceiptsValue}
                            onChange={(e) =>
                              setEditingReceiptsValue(e.target.value)
                            }
                            className="w-24 rounded border border-neutral-300 px-2 py-1"
                          />
                          <button
                            type="button"
                            onClick={() => void handleUpdateReceipts(item.id)}
                            className="text-[var(--brand)] hover:underline"
                          >
                            OK
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingReceiptsId(null)}
                            className="text-neutral-500 hover:underline"
                          >
                            ✕
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingReceiptsId(item.id);
                            setEditingReceiptsValue(
                              item.receiptsAmountEur.toFixed(2),
                            );
                          }}
                          className="text-left hover:text-[var(--brand)]"
                          title="Modifica importo ricevute cartacee"
                        >
                          {formatEuro(item.receiptsAmountEur)}
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={item.receiptsStatus} />
                    </td>
                    <td className="px-4 py-3">
                      {item.signedAt ? (
                        <span className="inline-flex rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                          Firmata {formatReimbursementDateItalian(item.signedAt)}
                        </span>
                      ) : item.digitalSignRequested ? (
                        <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                          In attesa firma
                        </span>
                      ) : item.signatureRequired ? (
                        <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                          Da firmare
                        </span>
                      ) : (
                        <span className="text-neutral-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex min-w-0 max-w-full flex-wrap items-start gap-x-3 gap-y-1">
                        <button
                          type="button"
                          disabled={pdfBusyId === item.id}
                          onClick={() => void openPdf(item)}
                          className="text-[var(--brand)] hover:underline disabled:opacity-50"
                        >
                          {pdfBusyId === item.id
                            ? "Generazione…"
                            : item.pdfUrl || item.pdfStoragePath
                              ? "Visualizza PDF"
                              : "Genera PDF"}
                        </button>
                        <button
                          type="button"
                          disabled={pdfBusyId === item.id}
                          onClick={() => void printPdf(item)}
                          className="text-[var(--brand)] hover:underline disabled:opacity-50"
                        >
                          Stampa
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-3 gap-y-1">
                        <button
                          type="button"
                          disabled={emailBusyId === item.id || bulkBusy}
                          onClick={() => void handleSendEmail(item)}
                          className="font-medium text-[var(--brand)] hover:underline disabled:opacity-50"
                          title={
                            item.digitalSignRequested && !item.signedAt
                              ? "Invia o reinvia il link per firmare via email"
                              : "Invia o reinvia la notula via email"
                          }
                        >
                          {emailBusyId === item.id
                            ? "Invio…"
                            : emailActionLabel(item)}
                        </button>
                        {canDelete ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedIds(new Set([item.id]));
                              setDeleteConfirm(true);
                            }}
                            className="text-red-600 hover:underline"
                          >
                            Elimina
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CollapsibleSection>

      <CollapsibleSection
        title="Report rimborsi"
        defaultOpen={false}
        description="Esporta PDF o apri una versione stampabile (totale / dettagliato)."
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <Field label="Anno report">
            <select
              value={reportYear}
              onChange={(e) => setReportYear(Number(e.target.value))}
              className={selectClass}
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </Field>
          {!isDocenteOnly ? (
            <Field label="Associato">
              <input
                type="search"
                value={reportQuery}
                onChange={(e) => setReportQuery(e.target.value)}
                placeholder="Cerca nome…"
                className={inputClass}
              />
            </Field>
          ) : null}
          <button
            type="button"
            disabled={reportLoading}
            onClick={() => void loadReport()}
            className="rounded-lg border border-neutral-300 px-4 py-2 text-sm hover:bg-neutral-50 disabled:opacity-50"
          >
            {reportLoading ? "Caricamento…" : "Carica dati"}
          </button>
        </div>

        {filteredReportRows.length > 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-neutral-600">
              {filteredReportRows.length} righe · Totale{" "}
              <strong>{formatEuro(reportGrandTotal)}</strong>
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={reportExporting}
                onClick={() =>
                  void downloadPdf(
                    "summary",
                    filteredReportRows,
                    reportYear,
                    reportQuery.trim() || undefined,
                  )
                }
                className="rounded-lg bg-[var(--brand)] px-3 py-1.5 text-sm text-white hover:bg-[var(--brand)]/90 disabled:opacity-50"
              >
                PDF totale
              </button>
              <button
                type="button"
                disabled={reportExporting}
                onClick={() =>
                  void downloadPdf(
                    "detailed",
                    filteredReportRows,
                    reportYear,
                    reportQuery.trim() || undefined,
                  )
                }
                className="rounded-lg bg-[var(--brand)] px-3 py-1.5 text-sm text-white hover:bg-[var(--brand)]/90 disabled:opacity-50"
              >
                PDF dettagliato
              </button>
              <button
                type="button"
                onClick={() => openPrintableReport("summary")}
                className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-50"
              >
                Stampa totale
              </button>
              <button
                type="button"
                onClick={() => openPrintableReport("detailed")}
                className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-50"
              >
                Stampa dettagliato
              </button>
            </div>
          </div>
        ) : reportRows.length === 0 ? (
          <p className="text-sm text-neutral-500">
            Carica i dati per esportare il report.
          </p>
        ) : (
          <p className="text-sm text-neutral-500">
            Nessun associato corrisponde alla ricerca.
          </p>
        )}
      </CollapsibleSection>

      {deleteConfirm ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-lg">
            <h3 className="text-lg font-semibold">Conferma eliminazione</h3>
            <p className="mt-2 text-sm text-neutral-600">
              Eliminare {selectedVisibleCount} rimborso/i selezionati?
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteConfirm(false)}
                className="rounded-lg border border-neutral-300 px-4 py-2 text-sm"
              >
                Annulla
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkDelete()}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {bulkBusy ? "Eliminazione…" : "Elimina"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

type AssociateOption = {
  memberId: string;
  label: string;
};

function memberSearchLabel(member: MemberSummary): string {
  return `${member.lastName} ${member.firstName}`.trim();
}

function associateLabel(
  members: MemberSummary[],
  recentAssociates: RecentReimbursementAssociate[],
  memberId: string,
): string {
  if (!memberId) return "";
  const member = members.find((row) => row.id === memberId);
  if (member) return memberSearchLabel(member);
  return (
    recentAssociates.find((row) => row.memberId === memberId)?.associateName ??
    ""
  );
}

function memberMatchesQuery(member: MemberSummary, query: string): boolean {
  const hay =
    `${member.lastName} ${member.firstName} ${member.firstName} ${member.lastName}`.toLocaleLowerCase(
      "it",
    );
  return query
    .split(/\s+/)
    .filter(Boolean)
    .every((token) => hay.includes(token));
}

function AssociateSearch({
  members,
  recentAssociates,
  memberId,
  onMemberChange,
  onOpenChange,
}: {
  members: MemberSummary[];
  recentAssociates: RecentReimbursementAssociate[];
  memberId: string;
  onMemberChange: (memberId: string) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const listId = useId();
  const labelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(() =>
    associateLabel(members, recentAssociates, memberId),
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const wasOpen = useRef(false);

  const committedLabel = associateLabel(members, recentAssociates, memberId);
  const queryRef = useRef(query);
  const committedRef = useRef(committedLabel);
  const memberIdRef = useRef(memberId);
  queryRef.current = query;
  committedRef.current = committedLabel;
  memberIdRef.current = memberId;

  useEffect(() => {
    onOpenChange(open);
  }, [open, onOpenChange]);

  useEffect(() => {
    return () => onOpenChange(false);
  }, [onOpenChange]);

  const showingRecents =
    !query.trim() ||
    (Boolean(memberId) &&
      query.trim().toLocaleLowerCase("it") ===
        committedLabel.trim().toLocaleLowerCase("it"));

  const options: AssociateOption[] = useMemo(() => {
    if (showingRecents) {
      return recentAssociates.map((assoc) => ({
        memberId: assoc.memberId,
        label:
          associateLabel(members, recentAssociates, assoc.memberId) ||
          assoc.associateName,
      }));
    }
    const q = query.trim().toLocaleLowerCase("it");
    return members
      .filter((member) => memberMatchesQuery(member, q))
      .slice(0, 12)
      .map((member) => ({
        memberId: member.id,
        label: memberSearchLabel(member),
      }));
  }, [showingRecents, recentAssociates, members, query]);

  const safeIndex =
    options.length === 0 ? 0 : Math.min(activeIndex, options.length - 1);

  useEffect(() => {
    if (open && !wasOpen.current) {
      const selected = options.findIndex(
        (option) => option.memberId === memberId,
      );
      setActiveIndex(selected >= 0 ? selected : 0);
    }
    wasOpen.current = open;
  }, [open, options, memberId]);

  useEffect(() => {
    if (!open) return;
    activeRef.current?.scrollIntoView({ block: "nearest" });
  }, [open, safeIndex, showingRecents]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (rootRef.current?.contains(event.target as Node)) return;
      setOpen(false);
      const current = queryRef.current.trim();
      if (!current) {
        if (memberIdRef.current) onMemberChange("");
        setQuery("");
        return;
      }
      if (memberIdRef.current) setQuery(committedRef.current);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, onMemberChange]);

  function choose(option: AssociateOption) {
    onMemberChange(option.memberId);
    setQuery(option.label);
    setOpen(false);
  }

  function onQueryChange(value: string) {
    setQuery(value);
    setOpen(true);
    setActiveIndex(0);
    const next = value.trim().toLocaleLowerCase("it");
    const committed = committedLabel.trim().toLocaleLowerCase("it");
    if (memberId && next !== committed) onMemberChange("");
  }

  return (
    <div ref={rootRef} className="relative block min-w-0 max-w-full text-sm">
      <span
        id={labelId}
        className="mb-1.5 block font-medium text-neutral-700"
      >
        Associato *
      </span>
      <input
        type="search"
        value={query}
        placeholder="Cerca"
        autoComplete="off"
        aria-labelledby={labelId}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={
          open && options[safeIndex]
            ? `${listId}-opt-${options[safeIndex].memberId}`
            : undefined
        }
        onFocus={(event) => {
          setOpen(true);
          event.currentTarget.select();
        }}
        onClick={() => setOpen(true)}
        onChange={(event) => onQueryChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
            setActiveIndex((index) =>
              Math.min(index + 1, Math.max(options.length - 1, 0)),
            );
            return;
          }
          if (event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            setActiveIndex((index) => Math.max(index - 1, 0));
            return;
          }
          if (event.key === "Enter" && open && options[safeIndex]) {
            event.preventDefault();
            choose(options[safeIndex]);
            return;
          }
          if (event.key === "Escape") {
            event.preventDefault();
            setOpen(false);
            setQuery(committedLabel);
          }
        }}
        className={`${inputClass} min-w-0 max-w-full`}
      />
      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={showingRecents ? "Ultimi usati" : "Associati"}
          className="absolute z-30 mt-1 max-h-60 w-full min-w-0 overflow-y-auto rounded-xl border border-neutral-200 bg-white py-1 shadow-lg"
        >
          {showingRecents ? (
            <li className="px-3 pb-1 pt-1.5 text-xs font-medium text-neutral-500">
              Ultimi usati
            </li>
          ) : null}
          {options.length === 0 ? (
            <li className="px-3 py-2 text-sm text-neutral-500">
              {showingRecents
                ? "Nessun recente. Digita per cercare."
                : "Nessun associato."}
            </li>
          ) : (
            options.map((option, index) => {
              const active = index === safeIndex;
              const selected = option.memberId === memberId;
              return (
                <li key={option.memberId} role="presentation">
                  <button
                    id={`${listId}-opt-${option.memberId}`}
                    ref={active ? activeRef : undefined}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onMouseEnter={() => setActiveIndex(index)}
                    onPointerDown={(event) => {
                      event.preventDefault();
                      choose(option);
                    }}
                    className={`flex w-full min-w-0 items-center px-3 py-2 text-left text-sm text-neutral-800 ${
                      active ? "bg-neutral-100" : "hover:bg-neutral-50"
                    } ${selected ? "font-medium" : ""}`}
                  >
                    <span className="truncate">{option.label}</span>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      ) : null}
    </div>
  );
}

function GenerateCard({
  index,
  card,
  members,
  recentAssociates,
  isDocenteOnly,
  canRemove,
  showCardLabel,
  onRemove,
  onChange,
  onMemberChange,
  onToggleSurplus,
  onGrossBlur,
}: {
  index: number;
  card: GenerateCardState;
  members: MemberSummary[];
  recentAssociates: RecentReimbursementAssociate[];
  isDocenteOnly: boolean;
  canRemove: boolean;
  showCardLabel: boolean;
  onRemove: () => void;
  onChange: (patch: Partial<GenerateCardState>) => void;
  onMemberChange: (memberId: string) => void;
  onToggleSurplus: (use: boolean) => void;
  onGrossBlur: () => void;
}) {
  const [associateMenuOpen, setAssociateMenuOpen] = useState(false);
  const parts: PaymentPart[] = card.paymentLines.map((line) => ({
    method: line.method,
    amount: parseAmount(line.amount) || 0,
  }));
  const gross = parseAmount(card.amount);
  const sumOk =
    !Number.isNaN(gross) &&
    gross > 0 &&
    parts.some((p) => p.amount > 0) &&
    paymentPartsMatchGross(
      parts.filter((p) => p.amount > 0),
      gross,
    );
  const showMismatch =
    !Number.isNaN(gross) &&
    gross > 0 &&
    parts.some((p) => p.amount > 0) &&
    !sumOk;

  const balance = card.balanceEur;
  const showSurplus = balance != null && balance > 0.009;
  const showDebt = balance != null && balance < -0.009;

  function updateLine(lineId: string, patch: Partial<PaymentLineState>) {
    onChange({
      paymentLines: card.paymentLines.map((l) =>
        l.id === lineId ? { ...l, ...patch } : l,
      ),
    });
  }

  return (
    <div
      className={
        showCardLabel
          ? `relative rounded-xl border border-neutral-200 bg-neutral-50/40 p-4 sm:p-5${associateMenuOpen ? " z-20" : ""}`
          : `relative${associateMenuOpen ? " z-20" : ""}`
      }
    >
      {canRemove ? (
        <button
          type="button"
          onClick={onRemove}
          className="absolute right-3 top-3 z-10 text-neutral-400 hover:text-red-600"
          title="Rimuovi scheda"
        >
          ✕
        </button>
      ) : null}

      {showCardLabel ? (
        <p className="mb-3 text-xs font-medium text-neutral-500">
          Notula {index + 1}
        </p>
      ) : null}

      <div className="space-y-5">
        {/* Chi */}
        {!isDocenteOnly ? (
          <AssociateSearch
            members={members}
            recentAssociates={recentAssociates}
            memberId={card.memberId}
            onMemberChange={onMemberChange}
            onOpenChange={setAssociateMenuOpen}
          />
        ) : null}

        {/* Quanto + Quando */}
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Importo lordo (€) *">
            <input
              required
              type="text"
              inputMode="decimal"
              value={card.amount}
              onChange={(e) => onChange({ amount: e.target.value })}
              onBlur={onGrossBlur}
              placeholder="0,00"
              className={inputClass}
            />
          </Field>

          <Field label="Importo ricevute (€)">
            <input
              type="text"
              inputMode="decimal"
              value={card.receiptsAmount}
              onChange={(e) => onChange({ receiptsAmount: e.target.value })}
              placeholder="Uguale al lordo"
              className={inputClass}
            />
          </Field>

          <Field label="Data pagamento *">
            <input
              type="date"
              required
              value={card.paymentDate}
              onChange={(e) => onChange({ paymentDate: e.target.value })}
              className={inputClass}
            />
          </Field>
        </div>

        {card.balanceLoading ? (
          <p className="text-xs text-neutral-500">Calcolo saldo ricevute…</p>
        ) : null}

        {showSurplus ? (
          <label className="flex items-start gap-2.5 rounded-lg border border-sky-200/80 bg-sky-50 px-3 py-2 text-sm text-sky-950">
            <input
              type="checkbox"
              checked={card.useSurplus}
              onChange={(e) => onToggleSurplus(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              Usa{" "}
              <strong>{formatEuro(balance!)}</strong> di scontrini precedenti
            </span>
          </label>
        ) : null}

        {showDebt ? (
          <p className="rounded-lg border border-amber-200/80 bg-amber-50 px-3 py-2 text-sm text-amber-950">
            Mancano{" "}
            <strong className="text-red-700">
              {formatEuro(Math.abs(balance!))}
            </strong>{" "}
            di ricevute da rimborsi passati
          </p>
        ) : null}

        {/* Come */}
        <div>
          <p className="mb-2 text-sm font-medium text-neutral-700">Pagamento</p>
          <div className="space-y-2">
            {card.paymentLines.map((line, lineIndex) => (
              <div
                key={line.id}
                className="flex flex-wrap items-end gap-2 rounded-lg bg-neutral-50 px-2 py-2 ring-1 ring-neutral-200/80 sm:px-3"
              >
                <label className="min-w-[160px] flex-1 text-sm">
                  <span className="mb-1 block text-neutral-500">Metodo</span>
                  <select
                    value={line.method}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (value === "__custom__") {
                        const custom = window.prompt(
                          "Nuovo metodo di pagamento:",
                        );
                        if (custom?.trim()) {
                          updateLine(line.id, { method: custom.trim() });
                        }
                        return;
                      }
                      updateLine(line.id, { method: value });
                    }}
                    className={selectClass}
                  >
                    {DEFAULT_PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                    {!DEFAULT_PAYMENT_METHODS.includes(
                      line.method as (typeof DEFAULT_PAYMENT_METHODS)[number],
                    ) ? (
                      <option value={line.method}>{line.method}</option>
                    ) : null}
                    <option value="__custom__">Aggiungi altro…</option>
                  </select>
                </label>
                <label className="w-28 text-sm sm:w-32">
                  <span className="mb-1 block text-neutral-500">Importo</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={line.amount}
                    onChange={(e) =>
                      updateLine(line.id, { amount: e.target.value })
                    }
                    placeholder="0,00"
                    className={inputClass}
                  />
                </label>
                <div className="flex gap-1 pb-0.5">
                  {lineIndex === card.paymentLines.length - 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          paymentLines: [
                            ...card.paymentLines,
                            {
                              id: newId(),
                              method: DEFAULT_PAYMENT_METHODS[0],
                              amount: "",
                            },
                          ],
                        })
                      }
                      className="rounded-md px-2.5 py-2 text-sm font-medium text-neutral-600 hover:bg-white hover:text-[var(--brand)]"
                      title="Aggiungi riga"
                    >
                      +
                    </button>
                  ) : null}
                  {card.paymentLines.length > 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          paymentLines: card.paymentLines.filter(
                            (l) => l.id !== line.id,
                          ),
                        })
                      }
                      className="rounded-md px-2.5 py-2 text-sm text-red-600 hover:bg-red-50"
                      title="Rimuovi riga"
                    >
                      −
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
          {showMismatch ? (
            <p className="mt-2 text-sm font-medium text-red-600">
              La somma dei parziali non corrisponde al totale.
            </p>
          ) : null}
        </div>

        {/* Invia / firma digitale — una riga */}
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-neutral-50 px-3 py-2.5 ring-1 ring-neutral-200/80">
          <label className="flex min-w-0 cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={card.digitalSign || card.sendEmail}
              disabled={card.digitalSign}
              onChange={(e) => onChange({ sendEmail: e.target.checked })}
              className="h-4 w-4 shrink-0 accent-[var(--brand)]"
            />
            <span className="text-sm text-neutral-800">
              {card.digitalSign ? "Invia link firma" : "Invia email notula"}
            </span>
          </label>
          <label className="flex min-w-0 cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={card.digitalSign}
              onChange={(e) =>
                onChange({
                  digitalSign: e.target.checked,
                  sendEmail: e.target.checked ? true : card.sendEmail,
                })
              }
              className="h-4 w-4 shrink-0 accent-[var(--brand)]"
            />
            <span className="text-sm text-neutral-800">
              Fai firmare digitalmente
            </span>
          </label>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({
  status,
}: {
  status: ReimbursementDisplay["receiptsStatus"];
}) {
  const colors = {
    mancante: "bg-red-100 text-red-700",
    parziale: "bg-amber-100 text-amber-800",
    completo: "bg-green-100 text-green-700",
  };

  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${colors[status]}`}
    >
      {RECEIPTS_STATUS_LABELS[status]}
    </span>
  );
}

const inputClass =
  "w-full rounded-xl border border-neutral-200 bg-white px-3 py-2.5 text-sm text-neutral-900 shadow-sm placeholder:text-neutral-400 focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/20";

const selectClass = inputClass;

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block min-w-[140px] flex-1 text-sm">
      <span className="mb-1.5 block font-medium text-neutral-700">{label}</span>
      {children}
    </label>
  );
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
