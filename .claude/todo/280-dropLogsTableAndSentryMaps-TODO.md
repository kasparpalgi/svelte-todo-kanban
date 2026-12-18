> Run with: Sonnet 5 / medium

# Drop the `logs` table; Sentry source maps

## Original Requirement

[NEVER REMOVE]

Follow-up of #279 (Sentry replaced the D1 client logs):

1. Drop the `logs` table (`src/lib/server/db/schema/activity.ts`) with a `drizzle-kit generate`
   migration and apply it to staging and production. Since #279 nothing writes or reads it; its
   rows were 30-day debug logs. Wait until 2027-01-07 if the last month should stay readable.
2. Upload hidden source maps to `todzz-app` on deploy (`sentry-cli sourcemaps inject` + `upload`
   with debug ids, then delete every `.map` from the deploy dir), so browser stacks are readable.
   Needs an `org:ci` token for org `todzz` in the Mac `.env` and the GitHub deploy secrets. The
   tektok-app version is `scripts/sentry-sourcemaps.mjs` and `doc/ErrorLogging.md` → Source maps.

_GitHub issue #280 — end the commit subject with `(#280)`._

_From Kanban card `733a826f-7745-47bc-8c5f-227ecd620f0f`, moved to the agent list._
