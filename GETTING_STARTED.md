# Getting started

## 1. Install Claude Code (in your Mac Terminal)
See https://docs.claude.com/en/docs/claude-code/setup for the current command.
Then: `cd ~/CascadeProjects/policy-checker && claude` and log in with your Pro account.

## 2. First session, in plan mode (Shift+Tab until it says plan mode)
Paste:

> Read CLAUDE.md. Plan a minimal version of this app: a chat page where a customer
> asks a question about the policy in policy/, and the API answers with a clause
> quote. Also plan the eval script that scores answers against tests/golden.json.
> Don't write code yet. Tell me what you'd build first and what you'd leave out.

Push back on the plan, then let it build.

## 3. Later sessions
- Ask it to run the policy-reviewer subagent before each commit.
- Ask it to open the app in the browser (Playwright MCP) and try 3 questions.
- Try a second worktree: `git worktree add ../policy-checker-ui -b ui`
