import { answerBaseline } from "./baseline";
import { answerClaude } from "./claude";
import { loadPolicyText, parseClauses } from "./policy";
import { Answer } from "./types";

const policyText = loadPolicyText();
const clauses = parseClauses(policyText);

export async function answer(question: string): Promise<Answer> {
  if (process.env.ANTHROPIC_API_KEY) return answerClaude(question, policyText);
  return answerBaseline(question, clauses);
}
