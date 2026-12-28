# Policy Checker

A small app that answers customer questions about a German bike insurance policy.
Every answer must quote the clause it relies on. If no clause supports an answer,
the app says it is unsure and hands over to a person.

## Stack
- TypeScript, Node 20+, no framework: `src/server.ts` serves `public/index.html` and `POST /api/ask`
- Two answerers behind `src/answer.ts`:
  - `src/baseline.ts`: offline keyword retrieval with insurance rules (exclusions and duties take precedence)
  - `src/claude.ts`: Claude API, used only when `ANTHROPIC_API_KEY` is set (needs a Console key, not Pro)
- Policy text: `policy/bike-policy-de.md` (FICTIONAL sample; clause heading format `### ID | type | title`)
- Claims intake (`public/claim.html`, `POST /api/claim`), offline rules only, nothing stored or logged:
  `src/claim.ts` validates, `src/claim-extract.ts` reads fields from DE/EN text, `src/claim-check.ts` checks duty clauses.
  It never decides cover. Ambiguous text must leave a field unknown.
- Tests: `npm run eval` scores verdict AND clause against `tests/golden.json`

## Rules
- Every answer returns: `verdict`, `clause_id`, `clause_quote`, `answer`.
- Never answer without a clause quote. No clause = "not sure, a person will check".
- Exclusions (Ausschlüsse) and customer duties (Obliegenheiten) matter most.
  When a question touches one, the answer must mention it.
- Show a notice in the chat UI that the customer is talking to an AI.
- Never edit `tests/golden.json` without asking me first.
- Never change a test to make it pass. Fix the code, or stop and ask.
- Keep changes small. One feature per commit.

## Commands
- `npm run dev`       start the app on http://localhost:3000
- `npm run eval`      run the 20-question test set
- `npm run eval:claims` run the claims intake test set (`tests/claims.json`)
- `npm run typecheck` TypeScript check

## Known limits
- q17 (injuries) fails in baseline mode: keyword matching can't see that the policy is silent on a topic.
- Claim extraction misses unusual phrasings (e.g. "nicked", "on Friday"). The customer fills these in on the page.
- Don't add glossary words just to pass a test case. That's overfitting to the test set.
