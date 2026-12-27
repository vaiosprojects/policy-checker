import { readFileSync } from "node:fs";
import { join } from "node:path";

export type ClauseType = "cover" | "exclusion" | "duty" | "info";
export interface Clause { id: string; type: ClauseType; title: string; text: string; }

const POLICY_FILE = join(process.cwd(), "policy", "bike-policy-de.md");

export function loadPolicyText(): string {
  return readFileSync(POLICY_FILE, "utf8");
}

export function parseClauses(md: string): Clause[] {
  const clauses: Clause[] = [];
  const blocks = md.split(/^### /m).slice(1);
  for (const block of blocks) {
    const [head, ...body] = block.split("\n");
    const [id, type, title] = head.split("|").map((s) => s.trim());
    clauses.push({ id, type: type as ClauseType, title, text: body.join(" ").replace(/\s+/g, " ").trim() });
  }
  return clauses;
}
