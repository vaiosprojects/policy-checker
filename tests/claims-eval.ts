// Scores the claims intake against tests/claims.json.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkDuties } from "../src/claim-check";
import { extractFields } from "../src/claim-extract";
import { loadPolicyText, parseClauses } from "../src/policy";
import { ClaimFields } from "../src/types";

type Values = Record<string, string | null>;
interface CheckCase { id: string; name: string; fields: Values; status: Values; deadline?: Values; }
interface TextCase { id: string; lang: string; text: string; fields: Values; }
const data = JSON.parse(readFileSync(join(process.cwd(), "tests", "claims.json"), "utf8")) as {
  today: string; check_cases: CheckCase[]; text_cases: TextCase[];
};

const FIELD_NAMES = ["incident_type", "incident_date", "separate_lock", "fixed_object", "police_reported", "police_report_date", "items_list", "receipt"];
const toFields = (v: Values) =>
  Object.fromEntries(FIELD_NAMES.map((n) => [n, { value: v[n] ?? null, evidence: null }])) as unknown as ClaimFields;

const policyText = loadPolicyText();
const clauses = parseClauses(policyText);
const fails: string[] = [];
const score: Record<string, { pass: number; total: number }> = {};
function expect(group: string, label: string, got: unknown, want: unknown) {
  score[group] ??= { pass: 0, total: 0 };
  score[group].total++;
  if (got === want) score[group].pass++;
  else fails.push(`  ${label}: expected ${want}, got ${got}`);
}

const norm = (s: string) => s.replace(/\s+/g, " ").trim();
for (const c of data.check_cases) {
  const duties = checkDuties(toFields(c.fields), clauses, data.today);
  for (const [id, want] of Object.entries(c.status)) {
    expect("duties", `${c.id} ${id} status (${c.name})`, duties.find((d) => d.clause_id === id)?.status, want);
  }
  for (const [id, want] of Object.entries(c.deadline ?? {})) {
    expect("deadlines", `${c.id} ${id} deadline`, duties.find((d) => d.clause_id === id)?.deadline, want);
  }
  for (const d of duties) {
    expect("quotes", `${c.id} ${d.clause_id} quote is in the policy`, !!d.clause_quote && norm(policyText).includes(norm(d.clause_quote)), true);
    expect("no promises", `${c.id} ${d.clause_id} verdict`, d.verdict !== "covered" && d.verdict !== "not_covered", true);
  }
}

// Changed policy wording, or a duty we have no rule for, must not reuse the old rules.
const all = data.check_cases[0];
const changed = parseClauses(policyText.replace("innerhalb von 3 Tagen", "innerhalb von 24 Stunden") + "\n### A4.9 | duty | Neu\nNeue Pflicht.\n");
const changedDuties = checkDuties(toFields(all.fields), changed, data.today);
for (const id of ["A4.2", "A4.9"]) {
  const d = changedDuties.find((x) => x.clause_id === id);
  expect("changed policy", `${id} verdict after policy change`, d?.verdict, "unsure");
  expect("changed policy", `${id} deadline after policy change`, d?.deadline, null);
}

// Every field is scored, so a value that should have stayed unknown counts as a miss.
for (const c of data.text_cases) {
  const fields = extractFields(c.text, data.today);
  for (const n of FIELD_NAMES) {
    const got = fields[n as keyof ClaimFields];
    expect(`fields (${c.lang})`, `${c.id} ${n} "${c.text}"`, got.value, c.fields[n] ?? null);
    if (got.value) expect("evidence", `${c.id} ${n} evidence is in the text`, !!got.evidence && c.text.includes(got.evidence), true);
  }
}

const pass = Object.values(score).reduce((n, s) => n + s.pass, 0);
const total = Object.values(score).reduce((n, s) => n + s.total, 0);
console.log(`\nClaims eval: ${pass}/${total} checks correct`);
for (const [g, s] of Object.entries(score)) console.log(`  ${g.padEnd(15)} ${s.pass}/${s.total}`);
if (fails.length) console.log(`\nFailures:\n${fails.join("\n")}`);
if (process.argv.includes("--strict") && fails.length) process.exit(1);
