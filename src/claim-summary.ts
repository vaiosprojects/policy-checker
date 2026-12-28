// Plain-text summary the customer can copy or download.
import { ClaimFields, DutyResult, DutyStatus } from "./types";

const FIELD_LABELS: Record<keyof ClaimFields, string> = {
  incident_type: "What happened", incident_date: "Date of the damage",
  separate_lock: "Locked with a separate lock", fixed_object: "Attached to a fixed object",
  police_reported: "Reported to the police", police_report_date: "Date of the police report",
  items_list: "List of stolen items given to the police", receipt: "Purchase receipt available",
};
const STATUS_LABELS: Record<DutyStatus, string> = {
  met: "Looks met", open: "Still to do", at_risk: "At risk", unclear: "Not sure, a person will check", not_applicable: "Usually does not apply",
};

export function buildSummary(
  fields: ClaimFields, duties: DutyResult[],
  exclusions: { clause_id: string; title: string; clause_quote: string }[], today: string,
): string {
  const lines = [
    `Bike insurance: claim summary (${today})`,
    "Prepared by an automated AI assistant from the customer's own description.",
    "This summary has NOT been sent to the insurer. Please send it yourself.",
    "It checks customer duties only. It does not say whether the damage is covered.",
    "", "CLAIM DETAILS",
  ];
  for (const [name, label] of Object.entries(FIELD_LABELS)) {
    lines.push(`- ${label}: ${fields[name as keyof ClaimFields].value ?? "unknown"}`);
  }
  lines.push("", "DUTIES");
  for (const d of duties) {
    lines.push(`${d.clause_id ?? "-"} ${d.title}: ${STATUS_LABELS[d.status]}${d.deadline ? ` (deadline ${d.deadline})` : ""}`, `  ${d.answer}`);
    if (d.clause_quote) lines.push(`  Clause: "${d.clause_quote}"`);
    lines.push("");
  }
  lines.push("EXCLUSIONS A PERSON WILL CHECK (not assessed here)");
  for (const e of exclusions) lines.push(`- ${e.clause_id} ${e.title}: "${e.clause_quote}"`);
  return lines.join("\n") + "\n";
}
