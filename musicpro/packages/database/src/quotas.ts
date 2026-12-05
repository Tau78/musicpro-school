import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "./types/database";

type QuotasClient = SupabaseClient<Database>;

export interface AnnualQuotaSetting {
  id: string;
  fiscalYear: number;
  amountEur: number;
  createdAt: string;
  updatedAt: string;
}

export type AnnualQuotaSettingInput = {
  fiscalYear: number;
  amountEur: number;
};

export interface MemberAnnualQuota {
  id: string;
  memberId: string;
  fiscalYear: number;
  paidAt: string | null;
  amountPaidEur: number | null;
  amountDueEur: number | null;
  notes: string | null;
  lastDunningAt: string | null;
  dunningCount: number;
  createdAt: string;
  updatedAt: string;
}

export type MemberAnnualQuotaInput = {
  memberId: string;
  fiscalYear: number;
  paidAt: string;
  amountPaidEur?: number | null;
  amountDueEur?: number | null;
  notes?: string | null;
};

export interface QuotaMutationResult {
  success: boolean;
  id?: string;
  errorMessage?: string;
}

export interface BulkQuotaUpsertResult {
  success: boolean;
  upsertedCount?: number;
  errorMessage?: string;
}

type SettingRow = {
  id: string;
  fiscal_year: number;
  amount_eur: number;
  created_at: string;
  updated_at: string;
};

type QuotaRow = {
  id: string;
  member_id: string;
  fiscal_year: number;
  paid_at: string | null;
  amount_paid_eur: number | null;
  amount_due_eur: number | null;
  notes: string | null;
  last_dunning_at: string | null;
  dunning_count: number | null;
  created_at: string;
  updated_at: string;
};

const SETTING_COLUMNS =
  "id, fiscal_year, amount_eur, created_at, updated_at";

const QUOTA_COLUMNS =
  "id, member_id, fiscal_year, paid_at, amount_paid_eur, amount_due_eur, notes, last_dunning_at, dunning_count, created_at, updated_at";

function mapSetting(row: SettingRow): AnnualQuotaSetting {
  return {
    id: row.id,
    fiscalYear: row.fiscal_year,
    amountEur: Number(row.amount_eur),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapQuota(row: QuotaRow): MemberAnnualQuota {
  return {
    id: row.id,
    memberId: row.member_id,
    fiscalYear: row.fiscal_year,
    paidAt: row.paid_at,
    amountPaidEur:
      row.amount_paid_eur == null ? null : Number(row.amount_paid_eur),
    amountDueEur:
      row.amount_due_eur == null ? null : Number(row.amount_due_eur),
    notes: row.notes,
    lastDunningAt: row.last_dunning_at,
    dunningCount: row.dunning_count ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function validateSettingInput(input: AnnualQuotaSettingInput): string | null {
  if (!Number.isInteger(input.fiscalYear) || input.fiscalYear < 2000) {
    return "Anno fiscale non valido.";
  }
  if (!Number.isFinite(input.amountEur) || input.amountEur < 0) {
    return "Importo non valido.";
  }
  return null;
}

function paidAtToIso(paidAt: string): string {
  if (paidAt.includes("T")) {
    return paidAt;
  }
  return `${paidAt}T12:00:00.000Z`;
}

export function currentFiscalYear(): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
  }).formatToParts(new Date());
  const year = parts.find((p) => p.type === "year")?.value;
  return year ? Number(year) : new Date().getFullYear();
}

/**
 * Anno da addebitare per rinnovo/pagamento online.
 * Se l'anno corrente è già versato e esiste l'importo per l'anno successivo,
 * si passa all'anno successivo (es. 2026 versata → rinnovo online su 2027).
 */
export function resolveOnlineQuotaFiscalYearFromState(input: {
  currentYear: number;
  currentYearPaid: boolean;
  nextYearConfigured: boolean;
  nextYearPaid: boolean;
}): { fiscalYear: number; alreadyPaid: boolean } {
  const currentYear = input.currentYear;
  if (!input.currentYearPaid) {
    return { fiscalYear: currentYear, alreadyPaid: false };
  }
  if (!input.nextYearConfigured) {
    return { fiscalYear: currentYear, alreadyPaid: true };
  }
  const nextYear = currentYear + 1;
  return {
    fiscalYear: nextYear,
    alreadyPaid: input.nextYearPaid,
  };
}

export async function isMemberQuotaPaidForYear(
  client: QuotasClient,
  memberId: string,
  fiscalYear: number,
): Promise<boolean> {
  const id = String(memberId || "").trim();
  if (!id || !Number.isInteger(fiscalYear)) return false;

  const { data, error } = await client
    .from("member_annual_quotas")
    .select("paid_at")
    .eq("member_id", id)
    .eq("fiscal_year", fiscalYear)
    .maybeSingle();

  if (error) {
    throw new Error(
      `Impossibile verificare la quota ${fiscalYear}: ${error.message}`,
    );
  }

  return Boolean(data?.paid_at);
}

/** Anno target + se risulta già pagato, per rinnovo/iscrizione online. */
export async function resolveOnlineQuotaFiscalYear(
  client: QuotasClient,
  memberId: string | null | undefined,
): Promise<{ fiscalYear: number; alreadyPaid: boolean }> {
  const currentYear = currentFiscalYear();
  const id = String(memberId || "").trim();
  if (!id) {
    return { fiscalYear: currentYear, alreadyPaid: false };
  }

  const settings = await listAnnualQuotaSettings(client);
  const nextYear = currentYear + 1;
  const nextYearConfigured = settings.some(
    (row) => row.fiscalYear === nextYear,
  );
  const [currentYearPaid, nextYearPaid] = await Promise.all([
    isMemberQuotaPaidForYear(client, id, currentYear),
    nextYearConfigured
      ? isMemberQuotaPaidForYear(client, id, nextYear)
      : Promise.resolve(false),
  ]);

  return resolveOnlineQuotaFiscalYearFromState({
    currentYear,
    currentYearPaid,
    nextYearConfigured,
    nextYearPaid,
  });
}

export function formatQuotaEuro(amount: number): string {
  return new Intl.NumberFormat("it-IT", {
    style: "currency",
    currency: "EUR",
  }).format(amount);
}

export function formatQuotaDateItalian(isoDate: string): string {
  return new Intl.DateTimeFormat("it-IT", {
    timeZone: "Europe/Rome",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(isoDate));
}

export type MemberQuotaYearStatus = {
  fiscalYear: number;
  /** ISO date if versata */
  paidAt: string | null;
  amountEur: number | null;
  status: "versata" | "non_versata";
  lastDunningAt: string | null;
  dunningCount: number;
};

function yearFromIso(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const y = Number(String(iso).slice(0, 4));
  return Number.isInteger(y) && y >= 2000 ? y : null;
}

/**
 * Storico quote per anagrafica: ogni anno da iscrizione (o prima quota)
 * fino all'anno fiscale corrente, con data versamento o «non versata».
 */
export function buildMemberQuotaHistory(params: {
  quotas: MemberAnnualQuota[];
  enrolledAt?: string | null;
  settings?: AnnualQuotaSetting[];
  throughYear?: number;
}): MemberQuotaYearStatus[] {
  const through = params.throughYear ?? currentFiscalYear();
  const byYear = new Map<number, MemberAnnualQuota>();
  for (const q of params.quotas) {
    byYear.set(q.fiscalYear, q);
  }

  const settingByYear = new Map<number, number>();
  for (const s of params.settings ?? []) {
    settingByYear.set(s.fiscalYear, s.amountEur);
  }

  const enrolledYear = yearFromIso(params.enrolledAt);
  const quotaYears = params.quotas.map((q) => q.fiscalYear);
  const settingYears = [...settingByYear.keys()].filter((y) => y <= through);

  const startCandidates: number[] = [through];
  if (enrolledYear != null) startCandidates.push(enrolledYear);
  if (quotaYears.length) startCandidates.push(Math.min(...quotaYears));
  if (settingYears.length) startCandidates.push(Math.min(...settingYears));

  let start = Math.min(...startCandidates);
  if (start > through) start = through;

  const rows: MemberQuotaYearStatus[] = [];
  for (let year = through; year >= start; year--) {
    const quota = byYear.get(year);
    const paidAt = quota?.paidAt ?? null;
    const amount =
      quota?.amountPaidEur ??
      quota?.amountDueEur ??
      settingByYear.get(year) ??
      null;
    rows.push({
      fiscalYear: year,
      paidAt,
      amountEur: amount,
      status: paidAt ? "versata" : "non_versata",
      lastDunningAt: quota?.lastDunningAt ?? null,
      dunningCount: quota?.dunningCount ?? 0,
    });
  }
  return rows;
}

export async function listAnnualQuotaSettings(
  client: QuotasClient,
): Promise<AnnualQuotaSetting[]> {
  const { data, error } = await client
    .from("annual_quota_settings")
    .select(SETTING_COLUMNS)
    .order("fiscal_year", { ascending: false });

  if (error) {
    throw new Error(
      `Impossibile caricare le impostazioni quote: ${error.message}`,
    );
  }

  return (data ?? []).map((row) => mapSetting(row as SettingRow));
}

export async function createAnnualQuotaSetting(
  client: QuotasClient,
  input: AnnualQuotaSettingInput,
): Promise<QuotaMutationResult> {
  const validationError = validateSettingInput(input);
  if (validationError) {
    return { success: false, errorMessage: validationError };
  }

  const { data, error } = await client
    .from("annual_quota_settings")
    .insert({
      fiscal_year: input.fiscalYear,
      amount_eur: input.amountEur,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      return {
        success: false,
        errorMessage: `Esiste già un importo per l'anno ${input.fiscalYear}.`,
      };
    }
    return {
      success: false,
      errorMessage: error.message || "Impossibile creare l'impostazione.",
    };
  }

  return { success: true, id: data.id };
}

export async function updateAnnualQuotaSetting(
  client: QuotasClient,
  settingId: string,
  input: AnnualQuotaSettingInput,
): Promise<QuotaMutationResult> {
  const validationError = validateSettingInput(input);
  if (validationError) {
    return { success: false, errorMessage: validationError };
  }

  const { error } = await client
    .from("annual_quota_settings")
    .update({
      fiscal_year: input.fiscalYear,
      amount_eur: input.amountEur,
    })
    .eq("id", settingId);

  if (error) {
    if (error.code === "23505") {
      return {
        success: false,
        errorMessage: `Esiste già un importo per l'anno ${input.fiscalYear}.`,
      };
    }
    return {
      success: false,
      errorMessage: error.message || "Impossibile aggiornare l'impostazione.",
    };
  }

  return { success: true, id: settingId };
}

export async function deleteAnnualQuotaSetting(
  client: QuotasClient,
  settingId: string,
): Promise<QuotaMutationResult> {
  const { error } = await client
    .from("annual_quota_settings")
    .delete()
    .eq("id", settingId);

  if (error) {
    return {
      success: false,
      errorMessage: error.message || "Impossibile eliminare l'impostazione.",
    };
  }

  return { success: true };
}

export async function listMemberAnnualQuotas(
  client: QuotasClient,
  options?: { fiscalYear?: number; memberId?: string },
): Promise<MemberAnnualQuota[]> {
  let query = client
    .from("member_annual_quotas")
    .select(QUOTA_COLUMNS)
    .order("fiscal_year", { ascending: false });

  if (options?.fiscalYear != null) {
    query = query.eq("fiscal_year", options.fiscalYear);
  }
  if (options?.memberId) {
    query = query.eq("member_id", options.memberId);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Impossibile caricare le quote: ${error.message}`);
  }

  return (data ?? []).map((row) => mapQuota(row as QuotaRow));
}

export async function upsertMemberAnnualQuotas(
  client: QuotasClient,
  rows: MemberAnnualQuotaInput[],
): Promise<BulkQuotaUpsertResult> {
  if (rows.length === 0) {
    return { success: false, errorMessage: "Nessuna riga da salvare." };
  }

  for (const row of rows) {
    if (!row.memberId) {
      return { success: false, errorMessage: "Seleziona un associato per ogni riga." };
    }
    if (!Number.isInteger(row.fiscalYear) || row.fiscalYear < 2000) {
      return { success: false, errorMessage: "Anno fiscale non valido." };
    }
    if (!row.paidAt) {
      return {
        success: false,
        errorMessage: "Inserisci la data di pagamento per ogni riga.",
      };
    }
  }

  const payload = rows.map((row) => ({
    member_id: row.memberId,
    fiscal_year: row.fiscalYear,
    paid_at: paidAtToIso(row.paidAt),
    amount_paid_eur: row.amountPaidEur ?? null,
    amount_due_eur: row.amountDueEur ?? null,
    notes: row.notes ?? null,
  }));

  const { data, error } = await client
    .from("member_annual_quotas")
    .upsert(payload, { onConflict: "member_id,fiscal_year" })
    .select("id");

  if (error) {
    return {
      success: false,
      errorMessage: error.message || "Impossibile salvare le quote.",
    };
  }

  return { success: true, upsertedCount: data?.length ?? rows.length };
}

/**
 * Annulla un versamento: elimina la riga così l'anno torna «non versata»
 * (allineato a member_quota_ok, che richiede paid_at valorizzato).
 */
export async function clearMemberAnnualQuota(
  client: QuotasClient,
  memberId: string,
  fiscalYear: number,
): Promise<QuotaMutationResult> {
  if (!memberId) {
    return { success: false, errorMessage: "Associato mancante." };
  }
  if (!Number.isInteger(fiscalYear) || fiscalYear < 2000) {
    return { success: false, errorMessage: "Anno fiscale non valido." };
  }

  const { error } = await client
    .from("member_annual_quotas")
    .delete()
    .eq("member_id", memberId)
    .eq("fiscal_year", fiscalYear);

  if (error) {
    return {
      success: false,
      errorMessage: error.message || "Impossibile annullare il versamento.",
    };
  }

  return { success: true };
}

/** Testo sollecito quota da anagrafica / messaggi. */
export function buildQuotaDunningMessage(params: {
  firstName: string;
  fiscalYear: number;
  amountEur: number | null;
  paymentUrl?: string | null;
}): { subject: string; body: string } {
  const amount =
    params.amountEur != null ? formatQuotaEuro(params.amountEur) : null;
  const paymentUrl = params.paymentUrl?.trim() || null;
  return {
    subject: `Sollecito quota associativa ${params.fiscalYear} — MusicPro School`,
    body: [
      `Ciao ${params.firstName.trim() || "associato"},`,
      "",
      `ti ricordiamo che la quota associativa ${params.fiscalYear} risulta ancora da saldare.`,
      amount ? `Importo: ${amount}` : null,
      "",
      paymentUrl
        ? `Puoi pagare online qui:\n${paymentUrl}`
        : "Puoi saldare in segreteria (bonifico o altro).",
      paymentUrl ? "" : null,
      paymentUrl ? "In alternativa, puoi saldare anche in segreteria." : null,
      "",
      "Grazie,",
      "MusicPro School",
    ]
      .filter((line): line is string => line != null)
      .join("\n"),
  };
}

/**
 * Registra un sollecito: crea riga unpaid se manca e incrementa il contatore.
 */
export async function recordMemberQuotaDunning(
  client: QuotasClient,
  params: {
    memberId: string;
    fiscalYear: number;
    amountDueEur?: number | null;
  },
): Promise<QuotaMutationResult> {
  const { memberId, fiscalYear } = params;
  if (!memberId) {
    return { success: false, errorMessage: "Associato mancante." };
  }
  if (!Number.isInteger(fiscalYear) || fiscalYear < 2000) {
    return { success: false, errorMessage: "Anno fiscale non valido." };
  }

  const existing = (
    await listMemberAnnualQuotas(client, { memberId, fiscalYear })
  )[0];
  const now = new Date().toISOString();

  if (existing) {
    const { error } = await client
      .from("member_annual_quotas")
      .update({
        last_dunning_at: now,
        dunning_count: (existing.dunningCount ?? 0) + 1,
      })
      .eq("id", existing.id);

    if (error) {
      return {
        success: false,
        errorMessage: error.message || "Impossibile aggiornare il sollecito.",
      };
    }
    return { success: true, id: existing.id };
  }

  const { data, error } = await client
    .from("member_annual_quotas")
    .insert({
      member_id: memberId,
      fiscal_year: fiscalYear,
      paid_at: null,
      amount_due_eur: params.amountDueEur ?? null,
      last_dunning_at: now,
      dunning_count: 1,
    })
    .select("id")
    .single();

  if (error) {
    return {
      success: false,
      errorMessage: error.message || "Impossibile registrare il sollecito.",
    };
  }

  return { success: true, id: data.id };
}
