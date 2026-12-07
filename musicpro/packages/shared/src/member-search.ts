export type MemberSearchFields = {
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  memberNumber?: number | null;
  phone?: string | null;
};

/** Lowercase, trim, strip accents for tolerant matching. */
export function normalizeMemberSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

/** Space-separated query tokens (min length 1 each). */
export function memberSearchTokens(query: string): string[] {
  const normalized = normalizeMemberSearchText(query);
  if (!normalized) return [];
  return normalized.split(/\s+/).filter(Boolean);
}

export function memberSearchHaystack(fields: MemberSearchFields): string {
  const first = String(fields.firstName ?? "").trim();
  const last = String(fields.lastName ?? "").trim();
  const email = String(fields.email ?? "").trim();
  const phone = String(fields.phone ?? "").trim();
  const number =
    fields.memberNumber != null ? String(fields.memberNumber) : "";

  const parts = [
    last,
    first,
    first && last ? `${first} ${last}` : "",
    last && first ? `${last} ${first}` : "",
    email,
    phone,
    number,
    number ? `#${number}` : "",
  ].filter(Boolean);

  return normalizeMemberSearchText(parts.join(" "));
}

/** Every token must appear somewhere in the haystack (order-independent). */
export function matchesMemberSearch(
  haystack: string,
  query: string,
): boolean {
  const tokens = memberSearchTokens(query);
  if (tokens.length === 0) return true;
  const hay = normalizeMemberSearchText(haystack || "");
  return tokens.every((token) => hay.includes(token));
}

export function memberFieldsMatchSearch(
  fields: MemberSearchFields,
  query: string,
): boolean {
  return matchesMemberSearch(memberSearchHaystack(fields), query);
}

/** Escape user input for PostgREST ilike patterns. */
export function escapeIlikePattern(value: string): string {
  return value.replace(/[%_\\]/g, "\\$&");
}