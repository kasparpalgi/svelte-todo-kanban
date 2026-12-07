> Run with: Opus 5.5 / medium
> Machine: dell

# Sentey

## Original Requirement

[NEVER REMOVE]

See the server repo 2 and implement sentry, self-hosted one in our server, remove the local logging that is doing same, that sentry but leave with some local logging is doing what sentry doesn't

_From Kanban card `e9071ee1-dfe3-444c-bc5d-7ac44f16cfc4`, moved to the agent list._

_GitHub issue #279 — end the commit subject with `(#279)`._

## Results

**Summary** — ToDzz now reports to our self-hosted Sentry on Karel (server repo
`Karel/sentry/README.md`), and the D1 client log that did the same job is gone.

- Sentry: new org `todzz`, team `todzz`, project `todzz-app` (id 14), created through the API with a
  temporary superuser token (all 5 such tokens deleted afterwards). Settings match the other orgs: IP
  scrubbing, default scrubbers, emails masked in every string, key rate limit 600/h, filters for browser
  extensions, crawlers and localhost, subject prefix `ToDzz`. DSN on the `.eu` host, in `wrangler.jsonc`
  vars (`PUBLIC_SENTRY_DSN`, production and staging).
- Browser: `src/lib/sentry.ts` starts the SDK from `hooks.client.ts` `init`, lazily and only with a DSN
  (34 kB gzipped chunk, outside the entry; tracing/debug code stripped in `vite.config.ts`). `handleError`
  and Sentry's own global handlers report errors. `loggingStore.error` → Sentry issue (with the stack when
  the data is or holds an `Error`), `loggingStore.warn` → Sentry log, under the existing per-tab cap.
- Worker: `initCloudflareSentryHandle` first in the `handle` sequence (loaded on the first request with a
  DSN, the bundle uses the SDK's `workerd` entry); a new `handleError` and every `serverLog.error`
  (incl. a failed `/api/data` op, now with its stack) go to Sentry.
- Removed (Sentry does it): the `createLog`/`getLogs` ops and their D1 code, the batched flush/retry
  in `loggingStore`.
- Kept (Sentry does not do it): every level in the tab's memory, now shown at `/[lang]/logs` (filter,
  export, clear; en/et/cs strings); console output (Workers Logs); activity logs.

**Files changed**
- Created: `src/lib/sentry.ts`, `src/lib/sentryClient.ts`, `src/lib/server/sentry.ts`,
  `src/lib/stores/__tests__/loggingReport.test.ts`, `.claude/todo/280-dropLogsTableAndSentryMaps.md` (Backlog follow-up)
- Modified: `src/hooks.client.ts`, `src/hooks.server.ts`, `src/lib/server/log.ts`,
  `src/routes/api/data/[op]/+server.ts`, `src/lib/stores/logging.svelte.ts`, `src/lib/config/logging.ts`,
  `src/lib/types/common.ts`, `src/routes/[lang]/logs/+page.svelte` (rewritten), ops registries
  (`ops/index.ts`, `loaders.ts`, `results.ts`, `d1/index.ts`), `src/lib/api/call.ts` (comment), locales
  en/et/cs, tests (`data.test.ts`, `call.test.ts`, `helpers.test.ts`, `readOnly.test.ts`, `logging.test.ts`),
  `wrangler.jsonc`, `vite.config.ts`, `CLAUDE.md`, `package.json` (0.57.0, `@sentry/sveltekit` ^11.23.0), `package-lock.json`
- Deleted: `src/lib/server/ops/logs.ts`, `src/lib/server/ops/d1/logs.ts`, `src/lib/stores/__tests__/loggingRetry.test.ts`;
  `d1/__tests__/logsPoll.test.ts` → `poll.test.ts` (poll part only)
- Server repo: `Karel/sentry/README.md`, "ToDzz" section (commit b4e7b45, pushed)

**Verification**
- [x] `npm run check`: 0 errors, 0 warnings
- [x] `npm test`: 75 files, 611 tests passed
- [x] `npm run build` + `wrangler deploy --dry-run`: builds, the Worker bundle uses `@sentry/sveltekit`'s `index.workerd.js`, DSN var present
- [x] svelte-autofixer on the logs page: no issues
- [x] A test envelope to the `.eu` DSN was accepted and stored in `todzz-app` (issue 210, environment `verify`; still open because the temporary token could not resolve it, so resolve it in the UI)
- [ ] An event from the deployed app: not seen yet. It shows up after this push deploys and the first real error happens
- ESLint on `logging.svelte.ts` reports 12 `any`/unused-var errors. They were already there; I did not touch those lines

**Deviations**
- The `logs` D1 table is kept but no longer written. Dropping it (data loss on apply) and uploading
  source maps are in Backlog follow-up 280.
- No tracing, replay or feedback: only errors and warning logs, like the other apps on this Sentry.
