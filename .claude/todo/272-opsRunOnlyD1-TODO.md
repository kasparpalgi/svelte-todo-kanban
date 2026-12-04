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
