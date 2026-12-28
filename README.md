# Policy Checker

A small web app for customers of a German bike insurance policy. It does two things:

1. **Ask a question** (`/`): answers questions about the policy and quotes the clause each answer relies on.
2. **Check my claim** (`/claim.html`): reads a description of a theft or damage, in German or English, and checks it against the customer's duties, with deadlines.

If the app isn't sure, it says so and hands over to a person.

> **Demo only.** The policy in `policy/` is fictional. The app does not decide cover, does not report damage to an insurer and is not legal advice.

## Quick start

You need [Node.js](https://nodejs.org) 20 or newer.

```sh
git clone https://github.com/vaiosprojects/policy-checker.git
cd policy-checker
npm ci
npm run dev
```

Open http://localhost:3000. To use another port: `PORT=3001 npm run dev`.

No API key is needed. Without one, questions are answered by offline keyword rules.

## How to use it

### Ask a question

Type a question in English, for example:

- "My bike was stolen but not locked. Am I covered?"
- "How quickly do I need to tell the police about a theft?"
- "How much is the deductible?"

Each answer shows a result and the clause it relies on:

| Label | Meaning |
|---|---|
| Covered / Not covered | What the quoted clause says |
| Depends on your duties | A customer duty decides, e.g. locking the bike |
| Information | A factual answer, e.g. the deductible |
| Not sure – a person will check | No clause supports an answer |

### Check a claim

1. Open **Check your claim** from the start page.
2. Pick one of the examples, or describe what happened in German or English. **Help: what should I write?** lists what to include.
3. Press **Check my claim**.
4. Check the details the app found. Each one shows the words it came from. Correct mistakes and fill in the highlighted gaps.
5. Press **Check again** after any change.
6. Read the result for each duty, then copy or download the summary.
7. **Send the summary to the insurer yourself.** The app does not send anything.

Example: *"My bike was stolen yesterday. It was locked to a bike rack. I reported it to the police today. I still have the receipt."*

| Label | Meaning |
|---|---|
| Looks met | The duty looks met, going by the customer's own details |
| Still to do | Something is left to do, with the deadline if there is one |
| At risk | The duty looks missed; a person decides what that means |
| Not sure – a person will check | A detail is missing or needs a person's judgement |
| Usually does not apply | The duty is normally not relevant to this kind of damage |

The duties checked are locking the bike (A4.1), reporting a theft to the police within 3 days (A4.2), reporting damage to the insurer within a week (A4.3) and the purchase receipt (A4.4). Deadlines count calendar days from the date of the damage, last day included. Exclusions are listed with the result but not assessed.

## Using Claude for questions (optional)

Set `ANTHROPIC_API_KEY` to answer questions with the Claude API instead of the offline rules. You need a key from the [Claude Console](https://platform.claude.com); a Claude Pro subscription does not include API use.

```sh
ANTHROPIC_API_KEY=your-key npm run dev
```

- `CLAUDE_MODEL` changes the model (the default is in `src/claude.ts`).
- A quote that isn't literally in the policy is rejected and becomes "a person will check".
- The claim check always uses offline rules, even with a key.

Never commit your key. `.env*` files are ignored by git, but the app does not load them by itself.

## Privacy

- The app does not store or log questions or claim descriptions.
- With an API key set, **questions** are sent to the Claude API. **Claim descriptions** never are.
- Claim descriptions are sent to the server running the app, so on Vercel they pass through Vercel.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app on port 3000 |
| `npm run typecheck` | Checks the TypeScript |
| `npm run eval` | Scores answers against 20 questions; verdict and clause must both match |
| `npm run eval:claims` | Scores the claim check against `tests/claims.json` |

Add `-- --strict` to either eval to make it fail on any miss. `npm run eval` scores 19/20 offline; q17 is a known miss (see below).

## API

Both endpoints take and return JSON.

**`POST /api/ask`**

```sh
curl -X POST http://localhost:3000/api/ask \
  -H 'content-type: application/json' \
  -d '{"question":"How much is the deductible?"}'
```

Returns `verdict`, `clause_id`, `clause_quote`, `answer` and `mode`.

**`POST /api/claim`**

```sh
curl -X POST http://localhost:3000/api/claim \
  -H 'content-type: application/json' \
  -d "{\"text\":\"My bike was stolen yesterday.\",\"today\":\"$(date +%F)\"}"
```

Returns `fields`, `duties`, `exclusions` and `summary`. `today` is the customer's local date and must be within a day of the server's. To check corrected details, send `fields` instead of `text`, in the shape the API returned them.

## Deploying to Vercel

`public/` is the website and `api/` holds the two serverless functions. `vercel.json` includes the policy file with both, so no extra settings are needed.

1. In Vercel, import this GitHub repository, or run `vercel link` and `vercel git connect` in the project folder.
2. Optional: add `ANTHROPIC_API_KEY` under **Settings → Environment Variables**. Anyone who can open the site can then use up your API credit.
3. Once connected, pushing a branch creates a preview, and pushing to `main` updates the live site.

## Project structure

```
public/index.html      Question page
public/claim.html      Claim page, with examples and help
api/                   Vercel functions: ask.ts, claim.ts
policy/                Policy text
src/server.ts          Local web server
src/policy.ts          Reads the policy into clauses
src/answer.ts          Picks the answerer: claude.ts with a key, otherwise baseline.ts
src/claim.ts           Validates a claim request and runs the steps below
src/claim-extract.ts   Finds claim details in German and English text
src/claim-check.ts     Checks the details against the duty clauses
src/claim-summary.ts   Builds the text summary
tests/                 Test cases and scoring scripts
```

## Changing the policy

Edit `policy/bike-policy-de.md`. Every clause needs this heading, followed by its text:

```
### A4.2 | duty | Anzeige bei der Polizei
```

The type is `cover`, `exclusion`, `duty` or `info`. The claim rules in `src/claim-check.ts` depend on specific wording and deadlines. If that wording changes, the duty shows "Not sure" until its rule is updated. The offline question glossary in `src/baseline.ts` and the test cases are also written for this policy.

## Known limits

- **Offline answers match keywords.** They can't tell when the policy is silent on a topic: "Does it pay for my injuries after a crash?" (q17) wrongly gets the accident clause.
- **Unusual phrasing is missed in claims**, such as "nicked" or "on Friday". The customer fills in those details.
- **Claim details can be wrong**, for example when the text also mentions a neighbour's bike. That is why every detail can be checked and corrected.
- The pages are in English. Clause quotes and duty titles stay in German.
