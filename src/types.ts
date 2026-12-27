export type Verdict = "covered" | "not_covered" | "depends" | "info" | "unsure";
export interface Answer {
  verdict: Verdict;
  clause_id: string | null;
  clause_quote: string | null;
  answer: string;
  mode: "baseline" | "claude";
}
