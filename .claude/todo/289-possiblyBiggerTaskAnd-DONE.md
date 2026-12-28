> Run with: Opus 5.6 / xhigh
> Machine: dell

# Possibly bigger task and bigger task

## Original Requirement

[NEVER REMOVE]

At AI section where is also "Plan" checkbox have a dropdown by default "One session" but also "Multi session" and "Possibly multi-session" and on muti session shall know that it is a bigger task that needs to be done as much as sensible for one session and create followup todo task(s) and tell what to run next once complete. If possibly then LLM decides if to do in one session or create follow up. Idea is to keep the LLM not going to dumb zone by going context percentage too high. Search internet what context % is not yet dumb zone for latest opus 5.6.

_From Kanban card `57329bf3-23af-45f7-a4f0-cbc340db2433`, moved to the agent list._

_GitHub issue #289 — end the commit subject with `(#289)`._

## Results

**Summary**: cards have an **Agent Sessions** dropdown above "Plan first": One session (default),
Multi session, Possibly multi-session. The choice goes into the task file as `> Sessions: multi` or
`> Sessions: possibly multi` (one session writes no line), and dev-kit's `/todo` acts on it:

- **Multi**: builds a first part that works and ships by itself, writes the rest as follow-up files
  (Backlog cards), and ends Results with **Next**: which one to run next. Results is posted on the card.
- **Possibly multi**: reads the code first, then decides, and says which and why in Results.

**What context % is safe on Opus 5.6**: plan a session for about **20% of the 1M window (200k tokens)**
and start nothing new past **25% (250k)**. This is a judgement from older models: Opus 5.6 came out on
21 December 2026, and I found no accuracy-by-length figures for it yet.

| Source | Model | Finding |
| --- | --- | --- |
| [Boolean](https://www.boolean.ai/blog/context-rot-quantified) | Opus 5 | coding tasks passed: 50% with empty context, 40% with 250k tokens of related context |
| [Codi-E](https://www.dashecorp.com/codi-e/context-rot-opus-5-5/), quoting Google's figures | Opus 5.5 | multi-hop reasoning: 90.6% up to 128k tokens, 66.8% from 256k to 1M |
| Codi-E's own test | Opus 5.5 | simple look-ups stay near perfect to 928k; they compact at 400k, or 250–300k for multi-hop work |
| [G. Moraru](https://gabrielmoraru.com/opus-5-1m-context-window/) | Opus 5 / 5.5 | one of five rules broken in 17% of cases below 150k and 39% above 300k |
| [Anthropic](https://platform.claude.com/docs/en/build-with-claude/context-windows) | all | "as token count grows, accuracy and recall degrade"; gives no percentage |

The popular "40%" comes from models with a 200k window, where it meant 80k tokens. Opus 5.6 is not told
how full its context is, so the skill has a command that reads it from the session's transcript.

**Files changed**
- created `drizzle/0006_todos_agent_sessions.sql` (one `ADD COLUMN`) and its snapshot
- modified `CardDetailView.svelte`, en/et/cs locales, `taskfile.ts`, `taskSync/write.ts`, the card schema,
  ops, types and store, their tests, `e2e/card-detail.spec.ts`, `package.json` (0.65.0)
- klarity-claude-kit `f7e238b`: `/todo` skill, `requeue.js` and its test, README (plugin 0.27.0, runner 0.52.1)

**Verification**
- `npm run check`: 0 errors. Unit tests: server 546 of 546, client 95 of 95. Kit: 357 of 357, plugin validates.
- Local e2e: the new test (all three choices survive save and reload) passes. 10 known stale tests fail, as in
  #287 and #288 (9 in `log-viewer.spec.ts`, 1 in `card-detail.spec.ts`), so `npm test` as a whole is not green.
  `logout` and the mouse-drag test also failed once with two suites running together. `logout` then passed alone;
  the drag test failed once more, then passed 4 of 4. It measures cards while a save is still landing.
- Looked at in the browser at desktop and phone width. Dark mode not looked at; same classes as its neighbours.
- D1: staging and production migrated, 2471 production cards before and after. Restore bookmark from before:
  `00001248-00000114-0000514f-02249c6098472c2be82bf8e11de2f27b`.
- Live on www.todzz.eu after the deploy: the new test passes. The first two tries, right after the deploy, got a
  sign-in page with no texts on it; 12 of 12 loads were fine shortly after. #288 saw an error screen at the same
  moment, so each deploy seems to break sign-in briefly. Cause not looked into.
- Not tried: a real agent run on a `> Sessions:` card. The first such card will be the test.

**Deviations**
- The agent's behaviour is in the dev-kit plugin (klarity-claude-kit), as `CLAUDE.md` asks, not in this repo.
- Dell's installed plugin was 0.20.0, too old even for "Plan first"; updated to 0.27.0. The other machines were
  not checked. Until theirs is updated they see the line but not the new rules or the budget. Follow-up in
  klarity-claude-kit: `064-pluginUpdatesItself.md`.
- Gemini cards run through aider, which has no `/todo` skill, so the dropdown does nothing for them.
