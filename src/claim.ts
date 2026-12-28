// Shared by src/server.ts and api/claim.ts: validates the request, extracts, checks.
// Claim text is personal data: it is not stored or logged.
import { addDays, checkDuties, isIsoDate } from "./claim-check";
import { extractFields } from "./claim-extract";
import { buildSummary } from "./claim-summary";
import { loadPolicyText, parseClauses } from "./policy";
import { ClaimFields, INCIDENT_TYPES } from "./types";

const clauses = parseClauses(loadPolicyText());
const MAX_TEXT = 5000;

const YES_NO = ["yes", "no"];
const ALLOWED: Record<keyof ClaimFields, readonly string[] | "date"> = {
  incident_type: INCIDENT_TYPES, incident_date: "date", separate_lock: YES_NO, fixed_object: YES_NO,
  police_reported: YES_NO, police_report_date: "date", items_list: YES_NO, receipt: YES_NO,
};

// Returns an error message, or the fields with only known keys and valid values.
function readFields(input: unknown, today: string): ClaimFields | string {
  if (typeof input !== "object" || input === null) return "fields must be an object";
  const out: Record<string, { value: string | null; evidence: string | null }> = {};
  for (const [name, allowed] of Object.entries(ALLOWED)) {
    const field = (input as Record<string, { value?: unknown; evidence?: unknown } | undefined>)[name];
    const value = field?.value ?? null;
    if (value !== null) {
      if (typeof value !== "string") return `${name} is not valid`;
      if (allowed === "date" ? !isIsoDate(value) : !allowed.includes(value)) return `${name} is not valid`;
      if (allowed === "date" && value > today) return `${name} is in the future`;
    }
    out[name] = { value, evidence: typeof field?.evidence === "string" ? field.evidence.slice(0, MAX_TEXT) : null };
  }
  return out as unknown as ClaimFields;
}

export function handleClaim(body: unknown): { status: number; body: unknown } {
  const bad = (error: string) => ({ status: 400, body: { error } });
  let data = body;
  if (typeof data === "string") {
    try { data = JSON.parse(data || "{}"); } catch { return bad("invalid JSON"); }
  }
  if (typeof data !== "object" || data === null) return bad("invalid request");
  const { text, fields: input, today } = data as { text?: unknown; fields?: unknown; today?: unknown };

  // The browser sends its own date. No time zone is more than a day away from UTC.
  const utc = new Date().toISOString().slice(0, 10);
  if (typeof today !== "string" || !isIsoDate(today)) return bad("today must be a date (YYYY-MM-DD)");
  if (today < addDays(utc, -1) || today > addDays(utc, 1)) return bad("today does not match the current date; check your device clock");

  let fields: ClaimFields;
  if (input !== undefined) {
    const read = readFields(input, today);
    if (typeof read === "string") return bad(read);
    fields = read;
  } else {
    if (typeof text !== "string" || !text.trim()) return bad("text required");
    if (text.length > MAX_TEXT) return bad(`text is too long (max ${MAX_TEXT} characters)`);
    fields = extractFields(text, today);
  }

  const duties = checkDuties(fields, clauses, today);
  const exclusions = clauses.filter((c) => c.type === "exclusion")
    .map((c) => ({ clause_id: c.id, title: c.title, clause_quote: c.text }));
  return { status: 200, body: { fields, duties, exclusions, summary: buildSummary(fields, duties, exclusions, today) } };
}
