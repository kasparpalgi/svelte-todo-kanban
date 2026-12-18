> Run with: Opus 5.5 / xhigh

# Move to TODO

## Original Requirement

[NEVER REMOVE]

Tasks in backlog shall have when open in a logical place easy to one click way to move it to TODO list so runner pics up instead drag drop hassle and that would save card, move to TODO and close it. Ideally no need to wait 20dec before the task picks up but it shall happen immediately with some events or we hook call.

_From Kanban card `b53589b4-c47d-4c87-8096-2c95418eac6a`, moved to the agent list._

_GitHub issue #282 — end the commit subject with `(#282)`._

## Results

**Summary** — An open card now has a **Move to TODO** button, next to Save at the top and at the
bottom. One click saves your edits, puts the card last on the TODO list and closes it. The runner
starts on it at once instead of on its next poll.

- **Button**: shown on every list except the agent list itself (so a card in Review or Blocked can
  be sent back too), and not on done cards. It is named after the board's agent list. A board with
  no agent list set in its settings shows no button. The save and the move are one write, so the
  task file holds what you typed last.
- **No more waiting for the poll**: each runner now keeps a connection open to todzz. When a card's
  task file is ready, todzz tells every runner which repo it is in, and that repo goes first.
  Dragging a card to TODO gets the same speed-up. The wait was longer than 20 s: a round over all
  repos takes about 40 s on dell, on top of the 20 s pause.
- **What still takes time**: todzz writing the task file to GitHub (a few seconds), then the
  runner preparing the worktree (`npm ci` and the code index, about a minute for this repo). The card
  shows that a runner has it before that starts.
- **If the connection is down**, the runner polls as before. A busy runner takes the card when its
  current task ends.

**Files changed**
- created `src/lib/components/todo/MoveToAgentList.svelte` (+ test),
  `src/routes/api/runner/live/+server.ts` (+ test)
- modified `CardDetailView.svelte`, `locales/{en,et,cs}/common.json`,
  `src/lib/server/live/{hub,publish}.ts`, `src/routes/api/live/+server.ts`,
  `src/routes/api/github/write-task-file/+server.ts`, `src/lib/server/github/routeCards.ts`,
  tests, `CLAUDE.md`, version 0.59.0 → 0.60.0
- klarity-claude-kit `92670be`: created `runner/src/live.js` (+ test), modified `runner/src/run.js`,
  `README.md`, runner 0.48.1 → 0.49.0
- follow-up `284-staleE2eSpecs.md`

**Verification**
- `npm run check`: 0 errors. Vitest: 630 of 630. Runner tests: 329 of 329
- In a browser against the built Worker (`wrangler dev`, copy of staging data): typed an edit and
  clicked at once; a runner client heard it 0.2 s later, the card closed in 0.6 s with the edit
  saved. The real runner daemon, 18 s into a 600 s wait, started that repo in the same second
- Production after the deploy: the endpoint refuses a request without the token (401), and the
  runner client connects with it
- Runners on the new code: the Mac logs `live: connected`; karel restarted on it and holds an open
  connection to todzz. dell switches when this task ends. windows, tservo and mate not checked
- Not tried on production: a real card from click to agent, which would have started a real task
- e2e on the local Worker: 21 passed, 10 failed, 1 did not run. The failures are not from this
  change: they test things #279 and #281 removed (follow-up 284)

**Deviations** — The AI rewrite of long voice notes, which runs after a normal Save, does not run on
Move to TODO: it would change the task after the agent has started on it.
