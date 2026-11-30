> Run with: Sonnet 5 / medium

# `claude_usage.cost_usd` nullable, and re-cost the Opus 5.5 rows stored as 0

## Original Requirement

[NEVER REMOVE]

Split out of klarity-claude-kit#22 (`unknownCostNotZero`). When a model has no price, the
runner now sends `cost_usd: null` ("cost unknown") instead of the priced floor (often `0`).
Until this Kanban accepts null, the runner falls back to the floor (kanban-runner 0.40.4).

1. Make `claude_usage.cost_usd` nullable on both backends and in the input:
   - Hasura: a new migration `ALTER TABLE claude_usage ALTER COLUMN cost_usd DROP NOT NULL;`
     (down: set nulls to 0, then SET NOT NULL), then regenerate GraphQL types.
   - D1: `src/lib/server/db/schema/extras.ts` `cost_usd: real()` (drop `.notNull()`), plus a
     drizzle migration. SQLite cannot drop NOT NULL in place, so this is a table rebuild.
   - `recordUsage` in `src/lib/server/runner/extras.ts`: `cost_usd: money.nullable()`.
   Sums already treat null as nothing (`?? 0`). Check that the UI shows a null row as
   unknown, not `$0`.
2. Backfill: rows for `claude-opus-5-5` recorded before its price landed (2026-11-20) say
   `0`. Re-cost them from `usage_by_model` × `claude_model_pricing` (per-mtok input, output,
   cache_read, cache_write; tokens / 1e6), on whichever backend is live. One SQL update or
   a one-off script will do.

_GitHub issue #269 — end the commit subject with `(#269)`._
