> Run with: Sonnet 5.5 / medium

# Finish dropping `src/lib/graphql` and the `graphql` package

## Original Requirement

[NEVER REMOVE]

Follow-up from #273 (parent #235). Run **after** `273-opsRunOnlyD1.md` (#272).

#273 moved every client-side importer (stores, components, `src/lib/types`) onto
`src/lib/types/models.ts`. What is left:

1. Once #272 has deleted the Hasura op bodies and `documents.ts`, make sure nothing under
   `src/lib/server` still imports `$lib/graphql/generated` (`Order_By`, `*_Bool_Exp`,
   `TypedDocumentString` in the ops and `op.ts`).
2. Delete `src/lib/graphql/`, remove `graphql` from `package.json` (`npm install`, commit the npm 10 lock file).
3. Delete `PUBLIC_API_ENV`, `PUBLIC_API_ENDPOINT`, `PUBLIC_API_ENDPOINT_DEV` from `.github/workflows/deploy-cloudflare.yml` (push needs a `workflow`-scope token; if refused, leave it to the owner and say so).
4. Update the `src/lib/graphql/` line in `CLAUDE.md`'s architecture block.
5. `npm run check`, `npm test`, local e2e, deploy, live e2e on `https://www.todzz.eu`.

_GitHub issue #275 — end the commit subject with `(#275)`._

_From Kanban card `50ff3665-7706-41fd-be97-83e0f4c3cbb0`, moved to the agent list._

## Results

**Summary** — Did the parts that do not depend on #272: removed `PUBLIC_API_ENV`, `PUBLIC_API_ENDPOINT`, `PUBLIC_API_ENDPOINT_DEV` from `.github/workflows/deploy-cloudflare.yml` (nothing in `src` reads them) and updated the `src/lib/graphql/` line in `CLAUDE.md`. Steps 1, 2 and the rest of 5 are NOT done: `272-opsRunOnlyD1-TODO.md` has not run, so 24 files under `src/lib/server` (ops, `access.ts`, runner) still import `$lib/graphql/documents` and `$lib/graphql/generated` (`Order_By`, `*_Bool_Exp`, `TypedDocumentString`), and `src/lib/graphql/` and the `graphql` package cannot be deleted yet.
**Files changed** — modified `.github/workflows/deploy-cloudflare.yml`, `CLAUDE.md`.
**Verification** — `npm run check`: 0 errors. `npm test`, local e2e, deploy and live e2e not run (nothing functional changed). The workflow edit is pushed only if the token has `workflow` scope; if the push is refused, the owner must apply it.
**Deviations** — Blocked on #272. Needed from a human: run #272 (queue `272-opsRunOnlyD1`), then re-queue this task for steps 1, 2 and 5 (delete `src/lib/graphql/`, drop `graphql` from `package.json` with npm 10 lock file, check/test/e2e/deploy/live e2e). Note two files are numbered 272 (`272-calendarEventSession.md` and `272-opsRunOnlyD1-TODO.md`).
