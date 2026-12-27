# Policy Checker

A small app that answers customer questions about a German bike insurance policy.
Every answer must quote the clause it relies on. If no clause supports an answer,
the app says it is unsure and hands over to a person.

## Stack
- TypeScript everywhere (Next.js app router, Node 20+)
- Claude API for answers; the policy text lives in `policy/`
- Tests: `npm run eval` scores the app against `tests/golden.json`

## Rules
- Every answer returns: `answer`, `clause_quote`, `clause_id`, `confidence`.
- Never answer without a clause quote. No clause = "not sure, a person will check".
- Exclusions (Ausschlüsse) and customer duties (Obliegenheiten) matter most.
  When a question touches one, the answer must mention it.
- Show a notice in the chat UI that the customer is talking to an AI.
- Never edit `tests/golden.json` without asking me first.
- Never change a test to make it pass. Fix the code, or stop and ask.
- Keep changes small. One feature per commit.

## Commands
- `npm run dev`  start the app
- `npm run eval` run the 20-question test set
- `npm run lint` lint
