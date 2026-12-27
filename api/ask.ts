// Vercel serverless function: POST /api/ask
import type { IncomingMessage, ServerResponse } from "node:http";
import { answer } from "../src/answer";

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  res.setHeader("content-type", "application/json");
  if (req.method !== "POST") { res.statusCode = 405; res.end(JSON.stringify({ error: "POST only" })); return; }
  try {
    let data = req.body as { question?: string } | string | undefined;
    if (data === undefined) { let raw = ""; for await (const c of req) raw += c; data = raw; }
    const { question } = (typeof data === "string" ? JSON.parse(data || "{}") : data) as { question?: string };
    if (!question?.trim()) { res.statusCode = 400; res.end(JSON.stringify({ error: "question required" })); return; }
    res.end(JSON.stringify(await answer(question)));
  } catch (err) {
    res.statusCode = 500; res.end(JSON.stringify({ error: String(err) }));
  }
}
