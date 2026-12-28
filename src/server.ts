import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { answer } from "./answer";
import { handleClaim } from "./claim";

const PORT = Number(process.env.PORT ?? 3000);
const page = (name: string) => readFileSync(join(process.cwd(), "public", name));

createServer(async (req, res) => {
  try {
    if (req.method === "GET" && (req.url === "/" || req.url === "/index.html")) {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(page("index.html"));
      return;
    }
    if (req.method === "GET" && req.url === "/claim.html") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(page("claim.html"));
      return;
    }
    if (req.method === "POST" && req.url === "/api/claim") {
      let body = "";
      for await (const chunk of req) body += chunk;
      const result = handleClaim(body);
      res.writeHead(result.status, { "content-type": "application/json" }).end(JSON.stringify(result.body));
      return;
    }
    if (req.method === "POST" && req.url === "/api/ask") {
      let body = "";
      for await (const chunk of req) body += chunk;
      const { question } = JSON.parse(body || "{}") as { question?: string };
      if (!question?.trim()) { res.writeHead(400).end(JSON.stringify({ error: "question required" })); return; }
      const result = await answer(question);
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(result));
      return;
    }
    res.writeHead(404).end("Not found");
  } catch (err) {
    res.writeHead(500, { "content-type": "application/json" }).end(JSON.stringify({ error: String(err) }));
  }
}).listen(PORT, () => {
  console.log(`Policy Checker on http://localhost:${PORT} (${process.env.ANTHROPIC_API_KEY ? "Claude API" : "offline baseline"} mode)`);
});
