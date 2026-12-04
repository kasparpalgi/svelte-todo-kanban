> Run with: Sonnet 5.5 / medium

# Ops: the D1 version becomes `run`; delete the Hasura op bodies and `documents.ts`

## Original Requirement

[NEVER REMOVE]

Follow-up from #235 (parent #226). Original request: "Backend tables are not most logical maybe everywhere so it is not just a blind one to one Hasura -> Cloudfare. Anyway, want to drop now Hasura and move to Cloudfare D1 SQLight I hink was there free to host. So plan properly each section before just moving if it could be also improved. Each subtask must end with deploy and test that is still works the same way after deploy. Finally confirm that I can dow delete the Hasura from Hetzner."

Hasura is gone (#235), but each op in `src/lib/server/ops/<area>.ts` still has its old Hasura
`run` body. Nothing calls those bodies: `runOp` (`ops/run.ts`) runs the D1 version from
`ops/d1` via `d1Loaders`, and `ctx.db` only throws (`hasuraGone`). They stay only because their
return types type the D1 versions (`ops/d1/types.ts`, `runner/d1/types.ts`). That is about 90
`ctx.db` call sites and 24 importers of `src/lib/graphql/documents.ts` (2,078 lines).

1. Give each op its result type directly (a small type per op, or the D1 function's own
   return type), so `ops/d1/types.ts` and `runner/d1/types.ts` no longer read `Ops[K]['run']`.
2. Delete the Hasura `run` bodies. Either `defineOp` keeps only `input` + `auth` and the D1
   loaders stay the registry, or the D1 function becomes `run`. Pick the simpler one, but keep
   the lazy loading (`d1Loaders` keeps the Worker's cold start small, #236).
3. Remove `Db`, `ctx.db` and `hasuraGone` from `ops/op.ts` and `ops/run.ts`. Delete
   `src/lib/graphql/documents.ts` and its importers' imports (`access.ts`, runner ops,
   github helpers…).
4. `npm run check`, `npm test`, the local e2e on D1 (`npm run db:local` first), deploy, then
   `E2E_BASE_URL=https://www.todzz.eu npx playwright test`.

Split by area across two runs if it doesn't fit one session. `274-ownTypesDropGraphql.md`
comes after this one.

_GitHub issue #272 — end the commit subject with `(#272)`._

_From Kanban card `19712e77-2b0c-497c-8827-e118d13527fd`, moved to the agent list._

## Results

**Summary** — The D1 version of each op is now the only one. `defineOp` keeps just `input` + `auth`; the `d1Loaders` registry stays the lazy-loaded `run` (cold start unchanged, #236). Each op's answer is typed once in `ops/results.ts` (runner ops: `runner/results.ts`), taken from the generated GraphQL types and checked equal to the old `Ops[K]['run']` types before the Hasura bodies were deleted, so the stores see identical types. `Db`, `ctx.db` and `hasuraGone` are gone; `access.ts` reads only D1; `src/lib/graphql/documents.ts` (2,078 lines) is deleted along with every importer's import and the helper code only the Hasura bodies used. `ops/__tests__/{boards,cards,ops,rest}.test.ts` mocked `ctx.db` against the deleted bodies (the D1 tests in `ops/d1/__tests__` cover the same rules on a migrated SQLite); their input-schema, settings and activity checks moved to `ops/__tests__/helpers.test.ts`, and `access.test.ts` now runs on SQLite. Version 0.56.1.

**Files changed** — created: `ops/results.ts`, `runner/results.ts`, `ops/__tests__/helpers.test.ts`. Deleted: `graphql/documents.ts`, four Hasura-mock test files. Modified: `ops/op.ts`, `ops/run.ts`, `ops/d1/types.ts`, `runner/d1/types.ts`, every `ops/<area>.ts`, `runner/{cards,extras}.ts`, `ops/cardAccess.ts` (now only the `Card` type), `access.ts`, `api/call.ts`, `api/runner/[op]/+server.ts`, tests that built a ctx with `db`, `CLAUDE.md` (Data Op Workflow step 3), `package.json`.

**Verification**
- `tsc` on the project: no new errors. The three remaining (`taskfile.ts`, `todoFiltering.svelte.ts`, `cardDrag.svelte.test.ts`) are identical on the base commit. (`npm run check` itself was not run; I ran `tsc -p .svelte-kit/tsconfig.json`.)
- `vitest --run` (all projects): 75 files, 619 tests pass.
- Local e2e on D1: not run. `npm run db:local` exports `todzz-staging` remotely and did not finish on this peer, and the Playwright landing-page test fails to load here before reaching any app code. 
- Production e2e after deploy: not run from this session (the push deploys through CI).

**Acceptance criteria** — the file has no `## Acceptance criteria` section.

**Deviations** — Item 4's local e2e and live e2e were not run (above). Someone should run `E2E_BASE_URL=https://www.todzz.eu npx playwright test` once the Worker deploy from this push is live.
