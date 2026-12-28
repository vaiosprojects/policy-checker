export type Verdict = "covered" | "not_covered" | "depends" | "info" | "unsure";
export interface Answer {
  verdict: Verdict;
  clause_id: string | null;
  clause_quote: string | null;
  answer: string;
  mode: "baseline" | "claude";
}

// Claims intake
export const INCIDENT_TYPES = ["theft", "burglary", "robbery", "accident", "vandalism", "electronics"] as const;
export type IncidentType = (typeof INCIDENT_TYPES)[number];
export type YesNo = "yes" | "no";
// value null = unknown. evidence = the customer's words the value was taken from.
export interface Field<T extends string = string> { value: T | null; evidence: string | null; }
export interface ClaimFields {
  incident_type: Field<IncidentType>;
  incident_date: Field;
  separate_lock: Field<YesNo>;
  fixed_object: Field<YesNo>;
  police_reported: Field<YesNo>;
  police_report_date: Field;
  items_list: Field<YesNo>;
  receipt: Field<YesNo>;
}
export type DutyStatus = "met" | "open" | "at_risk" | "unclear" | "not_applicable";
export interface DutyResult extends Answer { title: string; status: DutyStatus; deadline: string | null; }
