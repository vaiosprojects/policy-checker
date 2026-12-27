// Scores the answerer against tests/golden.json.
// A case passes only if both the verdict AND the clause match.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { answer } from "../src/answer";

interface Case { id: string; type: string; question: string; verdict: string; clause_id: string | null; }
const { cases } = JSON.parse(readFileSync(join(process.cwd(), "tests", "golden.json"), "utf8")) as { cases: Case[] };

(async () => {
  let pass = 0;
  const fails: string[] = [];
  const byType: Record<string, { pass: number; total: number }> = {};
  for (const c of cases) {
    const a = await answer(c.question);
    const ok = a.verdict === c.verdict && a.clause_id === c.clause_id;
    byType[c.type] ??= { pass: 0, total: 0 };
    byType[c.type].total++;
    if (ok) { pass++; byType[c.type].pass++; }
    else fails.push(`  ${c.id} [${c.type}] "${c.question}"\n      expected ${c.verdict} / ${c.clause_id}, got ${a.verdict} / ${a.clause_id}`);
  }
  console.log(`\nEval: ${pass}/${cases.length} correct (${Math.round((pass / cases.length) * 100)}%)`);
  for (const [t, s] of Object.entries(byType)) console.log(`  ${t.padEnd(10)} ${s.pass}/${s.total}`);
  if (fails.length) console.log(`\nFailures:\n${fails.join("\n")}`);
  if (process.argv.includes("--strict") && pass < cases.length) process.exit(1);
})();
