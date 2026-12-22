> Run with: Opus 5.5 / medium
> Machine: karel

# Opus 5.5 to 5.6

## Original Requirement

[NEVER REMOVE]

Replace in dropdown the Opus 5.5 to 5.6 so by default is that model and in klarity-claude-kit repo make sure when 5.6 picked then runner will do it with that model. Same way replace Sonnet 5.5 with 5.6

_From Kanban card `0841d3df-db5d-4eca-a0cf-6993938e93dd`, moved to the agent list._

_GitHub issue #286 — end the commit subject with `(#286)`._

## Results

**Summary** — The card's model dropdown now offers Opus 5.6 and Sonnet 5.6 where 5.5 used to be. A new card defaults to `opus-5.6` / medium. A bare "opus"/"sonnet" in card text now means 5.6 in the task file's `Run with:` line. The `agent_model` enum still accepts `opus-5.5`/`sonnet-5.5`, so existing cards keep validating, and the runner still runs them as 5.5. In klarity-claude-kit (commit `0f42328`, runner 0.51.0), `classify.js` maps `Opus 5.6` → `claude-opus-5-6` and `Sonnet 5.6` → `claude-sonnet-5-6`, and both are each family's latest. So "5.6 picked" runs exactly that model. The runner's own review/rework task files, its README table and its fallback note say 5.6 too.

**Files changed** — modified: `src/lib/components/todo/CardDetailView.svelte`, `src/lib/utils/cardHelpers.ts`, `src/lib/server/taskfile.ts`, `src/lib/server/ops/d1/todos.ts`, `src/lib/locales/{en,et,cs}/common.json`, `src/lib/server/__tests__/taskfile.test.ts`, `src/lib/server/ops/d1/__tests__/cards.test.ts`, `package.json`. klarity-claude-kit: `runner/src/{classify,pr,rework}.js`, `runner/README.md`, `runner/test/classify.test.js`, `runner/package.json`.

**Verification** — `npm run check`: 0 errors. `vitest run src/lib/server`: 254 passed. Full `npm test`: 80 files, 633 tests passed. klarity-claude-kit runner `npm test`: 347/347 passed, including the new test "explicitTier resolves Opus 5.6 and Sonnet 5.6 to their own model ids".

**Deviations** — 5.5 stays a valid stored value and runner version (not in the dropdown), so old cards and old task files don't break.
