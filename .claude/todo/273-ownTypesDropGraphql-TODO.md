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
