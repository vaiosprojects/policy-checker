# Policy Checker

Answers customer questions about a bike insurance policy, quoting the clause each answer relies on.
When no clause supports an answer, it says so and hands over to a person.

- `npm install`, then `npm run dev` and open http://localhost:3000 (needs Node 20+)
- Deploys to Vercel as is: `public/` is the page, `api/ask.ts` is the API
- `/claim.html` checks a claim described in German or English against the customer duties (offline rules, nothing stored)
- `npm run eval:claims` scores the claim check against `tests/claims.json`
- `npm run eval` scores answers against 20 test questions (verdict and clause must both match)
- Set `ANTHROPIC_API_KEY` to switch from the offline baseline to Claude. A quote that isn't
  literally in the policy is rejected and turned into "a person will check".

The policy in `policy/` is a fictional sample written for this demo.
