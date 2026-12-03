> Run with: Sonnet 5.5 / medium

# Own types instead of `src/lib/graphql/generated`; drop the `graphql` package

## Original Requirement

[NEVER REMOVE]

Follow-up from #235 (parent #226). Original request: "Backend tables are not most logical maybe everywhere so it is not just a blind one to one Hasura -> Cloudfare. Anyway, want to drop now Hasura and move to Cloudfare D1 SQLight I hink was there free to host. So plan properly each section before just moving if it could be also improved. Each subtask must end with deploy and test that is still works the same way after deploy. Finally confirm that I can dow delete the Hasura from Hetzner."

Run after `273-opsRunOnlyD1.md`. The stores, components and `src/lib/types/` still use the
types codegen made from Hasura's schema: 46 files import `$lib/graphql/generated`
(`graphql.ts` is 21,050 lines). Codegen is gone, so these types can no longer change with the
schema.

1. Write the app's own types for what the stores really use (todo, board, list, label,
   comment, member, invitation, note, expense, invoice…), preferably inferred from the Drizzle
   schema (`src/lib/server/db/schema`) or the ops' return types, not copied by hand.
2. Switch the 46 importers over, delete `src/lib/graphql/`, and remove `graphql` from
   `package.json` (`npm install`, commit the lock file made by npm 10 so CI's `npm ci` passes).
3. Delete the unused `PUBLIC_API_ENV`, `PUBLIC_API_ENDPOINT` and `PUBLIC_API_ENDPOINT_DEV`
   lines from `.github/workflows/deploy-cloudflare.yml`. Pushing a workflow change needs a
   token with the `workflow` scope; the runner's `gh` token has only `repo`. If the push is
   refused, leave that one edit to the owner and say so.
4. Update the `src/lib/graphql/` line in `CLAUDE.md`'s architecture block.
5. `npm run check`, `npm test`, local e2e, deploy, live e2e on `https://www.todzz.eu`.

_GitHub issue #273 — end the commit subject with `(#273)`._

_From Kanban card `1ca72e3d-65fb-4662-8c34-19fe53974113`, moved to the agent list._


## Results

**Summary** — First slice only. `273-opsRunOnlyD1.md` (#272) has not run: the Hasura op
bodies and `documents.ts` are still there, and the 11 server ops (`boards`, `todos`, `lists`,
`comments`, `invitations`, `invoices`, `logs`, `notes`, `members`, `notifications`, `activity`,
`cardAccess`, `op.ts`) still import `Order_By`, `*_Bool_Exp` and `TypedDocumentString` from
`$lib/graphql/generated`. So `src/lib/graphql/` and the `graphql` package cannot be deleted yet.
The client side no longer needs them: new `src/lib/types/models.ts` holds the app's own row
types (`TodoFields`, `BoardFields`, `ListFields`, `BoardMemberFields`, `BoardInvitationFields`,
`CommentFields`, `NoteCoreFields`, `ClientFields`, `InvoiceCompanyFields`, `InvoiceFields`,
`BoardExpenses`, `BoardMembers`, `TodosForInvoicing`), same shapes as before, minus `__typename`.
All 34 stores / components / types / utils / tests that imported the generated file now import it.

**Files changed** — created `src/lib/types/models.ts`; modified 33 client files (imports and
the `…Fragment`/`…Query` names → `…Fields`/`BoardExpenses`/`BoardMembers`); 5 store tests lose
their `__typename` fixture lines.

**Verification** — `npm run check` 0 errors; `npx vitest run` 74 files / 691 tests pass.
`npm test`'s Playwright half fails at `e2e/auth.setup.ts` (no signed-in app in this run's
environment); local e2e, deploy and live e2e were not run — nothing server-side changed.

**Deviations** — Steps 2 (delete `src/lib/graphql/`, drop `graphql`), 3 (workflow lines)
and 4 (`CLAUDE.md` line) are not done: they need #272 first. Left for
`276-ownTypesDropGraphqlRest.md` (Backlog, runs after `273-opsRunOnlyD1.md`).
