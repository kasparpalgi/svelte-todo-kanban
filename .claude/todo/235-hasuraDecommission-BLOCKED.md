> Run with: Opus 5.5 / medium
> Machine: windows

# Remove Hasura and confirm it can be deleted from Hetzner

## Original Requirement

[NEVER REMOVE]

> Run with: Sonnet 5.5 / medium

# Remove Hasura and confirm it can be deleted from Hetzner

## Original Requirement

\[NEVER REMOVE\]

Follow-up from #226. Original request: "Backend tables are not most logical maybe everywhere so it is not just a blind one to one Hasura -&gt; Cloudfare. Anyway, want to drop now Hasura and move to Cloudfare D1 SQLight I hink was there free to host. So plan properly each section before just moving if it could be also improved. Each subtask must end with deploy and test that is still works the same way after deploy. Finally confirm that I can dow delete the Hasura from Hetzner."

Plan: `.claude/todo/226-backend-DONE.md`. Run 7 days after `d1CutOver`.

1. Confirm that nothing still calls Hasura: CapRover/Hasura request logs for 7 days, and `grep -r "servicehost\|HASURA\|graphql"` over this repo, the runner and the extension.
2. Final `pg_dump` of the todzz Postgres, gzip, to R2 (`R2_BUCKET_NAME`, a private prefix). Write down its size and SHA-256.
3. Delete the `hasura/` folder, `codegen.ts`, `src/lib/graphql/`, `@auth/hasura-adapter`, `graphql`, `graphql-request`, `@graphql-codegen/*`, the `DATA_BACKEND` switch and the Hasura env vars (Worker secrets, `.env.example`, `scripts/cf-secrets.sh`). Update `CLAUDE.md` (stack, GraphQL workflow, schema section) and the memory notes that point at Hasura.
4. Deploy, run the live checklist from `d1CutOver` once more.

**Done when:** the Results say, in so many words, **"You can now delete the todzz Hasura and Postgres apps from CapRover on Hetzner"**, with the dump's location. Leave the box's other apps alone. Rename `-BLOCKED.md` if the deletion itself is left for the owner, and say so.

*GitHub issue #235 — end the commit subject with* `(#235)`*.*

_From Kanban card `62839889-d610-4589-9f1d-59bb1f9890ee`, moved to the agent list._

_GitHub issue #235 — end the commit subject with `(#235)`._

## Card comments

_Oldest first. On a card sent back for rework, the latest say what to change._

**Kaspar Palgi** · 2026-11-13 19:48

## Results

**Summary** — Nothing was deleted, on purpose. This task runs 7 days after `d1CutOver` (#234), and the prerequisites are not done:
`231-runnerAndExtensionApi-TODO.md`, `233-d1Ops-TODO.md` and `234-d1CutOver-TODO.md` are all still `-TODO`. Production still reads from Hasura/Postgres, and `src/`, `hasura/`, `codegen.ts` and the `graphql` deps are still live. Removing them, or telling the owner the Hetzner apps can go, would break the app. No `pg_dump` was taken, because Postgres is still the live database.

**Files changed** — only this task file (Results appended, renamed to `-BLOCKED.md`).

**Verification** — Repo grep confirms Hasura/GraphQL is still referenced in `src/`, `CLAUDE.md`, `codegen.ts` and `package.json`. Nothing else to verify.

**Deviations** — The required statement "You can now delete the todzz Hasura and Postgres apps from CapRover on Hetzner" is deliberately NOT made: it is false today.

**What's needed from the owner** — Finish and run #231, #233 and #234 (the cut-over to D1). Watch for 7 days. Then re-queue this task as `235-hasuraDecommission-TODO.md`. The steps are: check the request logs, `pg_dump` to R2, delete the Hasura code and deps, deploy, rerun the live checklist.

## Chain off Hetzner (owner, 2026-11-25)

The owner asked (during #263): "once done make the next TODO task to be picked up by runner and
instruct all the following tasks to do the same so one by one all done until everything away
from Hetzner". So when this task ends, **queue the next one yourself** in the same commit as your
rename, by renaming its file to `-TODO.md` (a suffixless `NNN-slug.md` or a `-BLOCKED.md` alike).
The order:

1. `263-d1GithubWebhook` — the webhook on D1 (done 2026-11-25)
2. `264-d1GithubRoutes` — the other GitHub routes on D1
3. `265-d1BillingKeysCalendar` — Stripe, API keys and Google Calendar on D1 (runs beside 264)
4. `234-d1CutOver` — after **both** 264 and 265 are `-DONE`. The owner's chain request is the
   go-ahead for the cut-over moment that file asks for.
5. `252-dropHasuraJwt` — needs Chrome extension 1.3.0 live in the Web Store
6. `235-hasuraDecommission` — 7 days after the cut-over; the owner deletes the Hetzner apps

Rules:
- Queue the first unfinished task in the list whose prerequisites are all met. 264 and 265
  run side by side: whichever finishes second queues 234. If the other one isn't `-DONE`
  yet, queue nothing.
- If the next step needs something only a person can give (the extension in the Web Store,
  the 7 days after the cut-over), don't queue it. Finish `-BLOCKED.md`, and give the exact
  date or action in the Results.
- Copy this whole section into any follow-up file you split off, so the chain carries on.

## Notes from #234 (cut-over, 2026-11-25)

- **Production moved to D1 on 2026-11-25 at 20:09 UTC.** Read-only window 20:08:49–20:09:41
  UTC. So this task can run **on or after 2026-12-02**.
- Start with #234's 7-day watch: D1 rows read and written per day against Free (5M / 100k;
  `d1AnalyticsAdaptiveGroups` in Cloudflare's GraphQL API), Worker outcomes (no
  `exceededCpu` = no error 1102; Workers Observability), and errors on the logs page.
- Postgres has been frozen since the switch: no row there is newer than 20:09:41 UTC. A newer
  row means a client still writes to Hasura (extension 1.2.0 saves notes there, until 1.3.0
  is in the Web Store, #252).
- `DATA_BACKEND=d1` is a **Worker secret** on production, not a wrangler var. Delete the
  secret only after the deploy whose code no longer reads it. Deleted earlier, production
  goes back to Hasura.
- `copy-from-postgres.mjs` now refuses `--prod --remote` without `--check` (or
  `--overwrite-live`). Delete the script with the rest of the Hasura code.

_The two sections above were in this file until the Kanban re-queue on 2026-12-02 rebuilt it
from the card and dropped them. #234's re-run put them back. The `## Results` further up are
from the 2026-11-13 run and are out of date: #231, #233 and #234 are all done now._

## Notes from #234's re-run (2026-12-02)

The 7-day watch from #234 is done. Measured 2026-12-02 ~15:00 UTC:
- **D1 `todzz`, per day (Free: 5M read / 100k written):** 11-26 1.25M / 1,353;
  11-27 0.92M / 709; 11-28 1.55M / 19,982; 11-29 0.42M / 371; 11-30 2.28M / 23,672;
  12-01 1.47M / 2,010. The highest day reads 46% of the limit. (11-25: 0.68M / 79,934,
  the copy itself.)
- **Worker `todzz` since 20:09 UTC on 11-25:** 61,376 requests `success`, 28
  `clientDisconnected`, **0 `exceededCpu` (no 1102)**, 0 exceptions. CPU p50 4.5 ms,
  p99 84 ms.
- **Postgres is still frozen:** no `notes`, `todos`, `comments` or `logs` row is newer than
  20:09:41 UTC on 11-25. Nothing has written to Hasura since the switch.
- **Invitations work on D1 in real use:** 3 sent and accepted between 11-27 and 11-28.
- **Google sign-in has not run on D1 yet.** Workers Logs since the switch show only 2
  sign-ins, both by password. Add one Google sign-in to step 4's live checklist. If no browser
  is connected, leave it to the owner.
- Stripe's webhook was never configured. That is separate from Hasura; see
  `271-stripeWebhookSecret.md`.

## Results (2026-12-02, mac; cut short by the usage limit)

**Summary** — Steps 1–3 are done; step 4 (deploy and live checklist) is NOT finished. **Do not
delete the Hetzner apps yet.**

1. **Callers:** production doesn't call Hasura. The nginx logs on `sh` go back to 29 Nov
   06:48 (rotation). Since then the only GraphQL POSTs came from team machines (UA `node`, 30 Nov:
   522 from this Mac `84.50.53.83`, 484 from `88.196.28.142`), plus #234's 2 checks today. That was
   local dev / local e2e, which read Hasura because `.env` had no `DATA_BACKEND`. Everything else is
   `/healthz` and scanners. Postgres is still frozen: the newest row is 2026-11-25 20:02 UTC. The
   runner (klarity-claude-kit `origin/main`) and the extension code have no Hasura calls.
2. **Dump:** `pg_dumpall` of the todzz Postgres, gzip -9, **3,367,377 bytes, SHA-256
   `d5a388732ba5670190a1e8dc1427fd51afe0609eec5b5336dc23b6bee24068f9`**, verified by reading it back.
   It's in a **new private R2 bucket `todzz-backups` (EU), key
   `hasura/todzz-postgres-final-2026-12-02.sql.gz`**. It isn't in `R2_BUCKET_NAME` (`todzz`), because
   that bucket has public r2.dev access and the dump holds OAuth tokens and password hashes.
3. **Code (`e07ee5e`):** the `DATA_BACKEND` switch is gone, every server path is D1-only, and these
   are deleted: `hasura/`, `codegen.ts`, `fix-imports.cjs`, the Hasura client, the webhook and password
   paths, `@auth/hasura-adapter`, `graphql-request`, `@graphql-codegen/*`, `scripts/d1`, and the
   contract tests. New `npm run db:local` fills the local D1 from staging, so local dev and e2e use D1.
   `CLAUDE.md` and `.env.example` are updated. `npm run check` 0/0; vitest 74 files, 690 passed; local
   e2e on D1 31/32 (the log-viewer "reset filters" test is flaky: it failed 1 of 3 repeats).
4. **Deploy:** the first deploy of `e07ee5e` failed at `npm ci` (lock file out of sync for npm 10).
   It's fixed in the next commit. Production still runs the previous build (on D1).

**Left for the next run (re-queue this file):**
- Confirm `deploy-cloudflare.yml` is green for the lock-fix commit. Then delete the Worker secrets
  `DATA_BACKEND`, `HASURA_ADMIN_SECRET`, `API_ENDPOINT` and `API_ENDPOINT_DEV` (production only;
  staging has none). After this deploy the code no longer reads them.
- Run the live checklist: `E2E_BASE_URL=https://www.todzz.eu npx playwright test`, plus one Google
  sign-in (needs a browser).
- Remove the Hasura keys from the Mac's `.env`. Write follow-ups: (a) the D1 runs become the ops'
  `run` and the old Hasura op bodies plus `documents.ts` go; (b) swap the `src/lib/graphql/generated`
  types for own types, drop `graphql`, and drop the `PUBLIC_API_*` lines in the deploy workflow
  (needs a token with `workflow` scope); (c) **security:** `/api/calendar-event` trusts `userId` from
  the body without checking the session. Update the memory notes.
- Then write "You can now delete the todzz Hasura and Postgres apps from CapRover on Hetzner".

**Files changed** — see `e07ee5e` (63 files plus `hasura/`) and the lock-file commit. Outside git:
R2 bucket `todzz-backups` and the dump in it.
**Verification** — as in items 1–4 above; the production deploy is not yet verified.
**Deviations** — the dump is in its own private bucket, not `R2_BUCKET_NAME`; the run was cut short
by the usage limit.

## Results (2026-12-03, mac)

**You can now delete the todzz Hasura and Postgres apps from CapRover on Hetzner**
(`srv-captain--todzz` and `srv-captain--todzz-db` on `sh`). Leave the box's other apps alone,
including `iot.todzz.eu`. The final dump is in the private R2 bucket **`todzz-backups`** (EU
jurisdiction), key **`hasura/todzz-postgres-final-2026-12-02.sql.gz`**: 3,367,377 bytes,
SHA-256 `d5a388732ba5670190a1e8dc1427fd51afe0609eec5b5336dc23b6bee24068f9`. The deletion
itself is left to the owner, so this file stays `-BLOCKED.md`.

**Summary** — this run finished step 4 and the open items from the 2026-12-02 run:
- **Deploy:** `deploy-cloudflare.yml` was green for `df4a0b3` (the lock-file fix plus the
  Hasura removal). That build went live on production at 2026-12-02 15:26 UTC.
- **Worker secrets:** deleted `DATA_BACKEND`, `HASURA_ADMIN_SECRET`, `API_ENDPOINT` and
  `API_ENDPOINT_DEV` from the production Worker `todzz` (2026-12-03 11:40 UTC; three new
  versions). The deployed code reads none of them. Staging never had them.
- **Mac `.env` and `.env.test`:** removed `PUBLIC_API_ENV`, `PUBLIC_API_ENDPOINT`,
  `PUBLIC_API_ENDPOINT_DEV`, `API_ENDPOINT`, `API_ENDPOINT_DEV`, `HASURA_ADMIN_SECRET` and the
  "Hasura Configuration" heading. The runner's `.env` sync carries this to the other machines,
  and `scripts/cf-secrets.sh` can't upload them again. The admin secret is still in the
  CapRover app's env (`HASURA_GRAPHQL_ADMIN_SECRET`) until the app is deleted.
- **Callers, re-checked:** the nginx logs on `sh` show no GraphQL request to Hasura (either host)
  from 2026-12-02 15:30 to 2026-12-03 11:45 UTC. They show 1,136 `/healthz` checks, scanners
  hitting `/console`, and one `POST /v1/metadata` refused with 401. Postgres is still frozen:
  newest `todos` 2026-11-25 20:01, `comments` 20:02, `notes` 11-22, `logs` 11-21 UTC.
- **Dump re-checked:** read back from R2 today, same size and SHA-256. The bucket's r2.dev URL
  is disabled and it has no custom domain.
- **Follow-ups (Backlog, suffixless):** `272-calendarEventSession.md` (**security:**
  `/api/calendar-event` takes `userId` from the request body, not the session, so anyone who
  knows a user id can create events in that user's Google Calendar), `273-opsRunOnlyD1.md` (the
  ops' dead Hasura `run` bodies and `documents.ts`), `274-ownTypesDropGraphql.md` (own types
  instead of `src/lib/graphql/generated`, drop `graphql`, drop the `PUBLIC_API_*` lines from
  the deploy workflow). Added a "Notes from #235" section to `252-dropHasuraJwt.md`.
- **Memory:** deleted the two Hasura-only notes (migration target, JWT tell). Updated the
  deploy, D1-plan, chain, test-login, GitHub-token and Vercel notes.

**Chain off Hetzner** — queued nothing. 252 is the only unfinished link, and it needs a person:
**publish Chrome extension 1.3.0 in the Web Store, then queue `252-dropHasuraJwt.md`.** I
couldn't confirm the store version (the extension's store id isn't in the repo). Until 1.3.0 is
live, anyone on 1.2.0 loses the extension's board list and note saving when Hasura is deleted.
No such call reached Hasura in the window above.

**What's needed from the owner**
1. Delete `srv-captain--todzz` and `srv-captain--todzz-db` in CapRover on Hetzner (with their
   volumes, if you want the disk back). The dump above is the backup.
2. Sign in once with Google on https://www.todzz.eu. No browser was connected, so I could only
   check the first half: `POST /auth/signin/google` answers 302 to Google with
   `redirect_uri=https://www.todzz.eu/auth/callback/google`, PKCE and `access_type=offline`, and
   Google shows its sign-in page (no `redirect_uri_mismatch`). The D1 adapter's Google account link and
   lookup are tested (`src/lib/server/auth/__tests__/d1.test.ts`), but a Google sign-in hasn't run
   in production since the switch.
3. When extension 1.3.0 is in the Web Store, queue `252-dropHasuraJwt.md`.
4. Triage `272-calendarEventSession.md` first: it is a live security hole.

**Files changed** — `.claude/todo/235-hasuraDecommission-BLOCKED.md` (this Results section),
`.claude/todo/252-dropHasuraJwt.md` (notes appended), new `.claude/todo/272-calendarEventSession.md`,
`273-opsRunOnlyD1.md`, `274-ownTypesDropGraphql.md`. Outside git: four Worker secrets deleted;
`.env` and `.env.test` on the Mac edited; memory notes.

**Verification**
- `E2E_BASE_URL=https://www.todzz.eu npx playwright test`, run after the secrets were deleted:
  **32/32 passed** (password sign-in, board load and poll, quick add, card detail, upload area,
  drag and keyboard reorder, logs, logout).
- `npm run check`: 0 errors, 0 warnings. `vitest`: 74 files, 690 tests passed. `npm run build`
  passed, all three with the trimmed `.env`.
- Google sign-in: first half verified as above; the full sign-in is left to the owner.

**Deviations** — The three new follow-ups don't carry the "Chain off Hetzner" section: they are
not links in the chain, which ends with 252 (now noted in 252's file). No `package.json` bump:
this run changed no code, and `e07ee5e` already bumped to 0.52.0 for #235.
