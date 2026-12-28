// Vercel serverless function: POST /api/claim
import type { IncomingMessage, ServerResponse } from "node:http";
import { handleClaim } from "../src/claim";

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  res.setHeader("content-type", "application/json");
  if (req.method !== "POST") { res.statusCode = 405; res.end(JSON.stringify({ error: "POST only" })); return; }
  try {
    let data = req.body;
    if (data === undefined) { let raw = ""; for await (const c of req) raw += c; data = raw; }
    const result = handleClaim(data);
    res.statusCode = result.status; res.end(JSON.stringify(result.body));
  } catch {
    res.statusCode = 500; res.end(JSON.stringify({ error: "something went wrong" }));
  }
}
