// Claude API answerer. Used only when ANTHROPIC_API_KEY is set.
// Note: a Claude Pro subscription does not include API usage; this needs a Console API key.
import { Answer, Verdict } from "./types";

const MODEL = process.env.CLAUDE_MODEL ?? "claude-sonnet-5-6";

const SYSTEM = `You answer customer questions about a German bike insurance policy.
Rules:
- Answer only from the policy text. Never use outside knowledge.
- Always name the single most relevant clause id and copy one sentence from it word for word as clause_quote.
- If an exclusion (exclusion) or a customer duty (duty) applies, it decides the verdict, even if a cover clause also matches.
- verdict is one of: covered, not_covered, depends (a duty must be met), info (factual question), unsure.
- If no clause answers the question, verdict is unsure and clause_id is null.
- Reply in English, max 2 sentences in "answer".
Return only JSON: {"verdict": "...", "clause_id": "...", "clause_quote": "...", "answer": "..."}`;

export async function answerClaude(question: string, policyText: string): Promise<Answer> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY ?? "",
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 400,
      system: SYSTEM,
      messages: [{ role: "user", content: `POLICY:\n${policyText}\n\nQUESTION: ${question}` }],
    }),
  });
  if (!res.ok) throw new Error(`Claude API ${res.status}: ${await res.text()}`);
  const data = (await res.json()) as { content: { type: string; text?: string }[] };
  const raw = data.content.find((b) => b.type === "text")?.text ?? "{}";
  const parsed = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)) as {
    verdict: Verdict; clause_id: string | null; clause_quote: string | null; answer: string;
  };

  // Guardrail: a quote that is not literally in the policy is treated as made up.
  const norm = (s: string) => s.replace(/\s+/g, " ").trim();
  if (parsed.clause_quote && !norm(policyText).includes(norm(parsed.clause_quote))) {
    return { verdict: "unsure", clause_id: null, clause_quote: null, mode: "claude",
      answer: "I couldn't match my answer to the policy wording, so a person will check this for you." };
  }
  return { ...parsed, mode: "claude" };
}
