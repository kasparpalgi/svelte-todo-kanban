> Run with: Sonnet 5 / medium

# Drop the `logs` table

## Original Requirement

[NEVER REMOVE]

Split from #280: dropping the `logs` table has to wait until 2027-01-07 so the last 30-day
window of debug logs (written up to #279's merge on 2026-12-07) stays readable until then.
Do not run this before that date.

Drop the `logs` table (`src/lib/server/db/schema/activity.ts`) with a `drizzle-kit generate`
migration and apply it to staging and production. Since #279 nothing writes or reads it.

_GitHub issue #283 — end the commit subject with `(#283)`._
