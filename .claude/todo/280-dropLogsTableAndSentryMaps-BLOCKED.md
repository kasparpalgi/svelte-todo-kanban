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

## Results

**Summary** — Did part 2 (hidden source maps on deploy) now; split part 1 (dropping the
`logs` table) into a follow-up Backlog card, since the task itself says to wait until
2027-01-07 (#279, which stopped writing `logs`, merged 2026-12-07; its 30-day rows are
readable until then) — today is 2026-12-18, too early.

`scripts/sentry-sourcemaps.mjs` (new, modelled on the tektok-app sibling project's script
at `mytekdok/tektok-app`) runs after `vite build` + `worker-exports.mjs`: with
`SENTRY_AUTH_TOKEN` set it runs `sentry-cli sourcemaps inject` + `upload` (debug ids, org
`todzz`, project `todzz-app`, `https://sentry.servicehost.eu`) against
`.svelte-kit/cloudflare/_app/immutable`, then always deletes every `.map` so none is ever
served; a failed upload only warns. `vite.config.ts` emits `sourcemap: 'hidden'` only when
`SENTRY_AUTH_TOKEN` is set (and not under vitest) — otherwise `false`, as before, so a build
with no token is unaffected.

**Files changed**
- Created: `scripts/sentry-sourcemaps.mjs`, `.claude/todo/282-dropLogsTable.md` (follow-up
  Backlog card for the `logs`-table drop, no `-TODO` suffix)
- Modified: `vite.config.ts` (hidden source maps gated on `SENTRY_AUTH_TOKEN`), `package.json`
  (`build` script runs the new script; `@sentry/cli` devDependency; version bump),
  `package-lock.json`, `.github/workflows/deploy-cloudflare.yml` (passes
  `secrets.SENTRY_AUTH_TOKEN` to the build step), `scripts/cf-secrets.sh` (excludes
  `SENTRY_AUTH_TOKEN` from the Worker runtime-secret upload — it's build-time only),
  `.env.example` (documents the new var)
- Untouched: `src/lib/server/db/schema/activity.ts` (the `logs` table itself — see #282)

**Verification**
- `npm run check` — passes
- `npm run test:unit:server` — 531/531 passed
- `npm run build` with no `SENTRY_AUTH_TOKEN` — builds clean, no `.map` files produced, no
  script output (unchanged from before this task)
- `npm run build` with a fake `SENTRY_AUTH_TOKEN` — `sourcemaps inject` succeeds, `upload`
  fails on the fake token with a clean 401 warning, build still strips all 129 `.map` files
  and finishes successfully — confirms the "Sentry down must not block a deploy" behaviour
- `npx prettier --check` / `eslint` on the changed files — clean (one pre-existing unrelated
  `vite.config.ts` lint error, not touched by this change)
- Did not apply the real `org:ci` Sentry token end-to-end against the live `todzz-app`
  project — that token does not exist yet (see Deviations)

**Acceptance criteria** — none listed in this file.

**Deviations**
- Part 1 (drop the `logs` table) deliberately not done: split to `.claude/todo/282-dropLogsTable.md`
  for a run on/after 2027-01-07, per the task's own instruction.
- The `org:ci` Sentry token for org `todzz` does not exist yet in the Mac `.env` or the GitHub
  repo secrets — creating it is a human step (sign in to Sentry, mint the token, add it in
  two places). The code path is fully wired and tested against a fake token; it silently
  no-ops until the real token is added. See `## Results` of this run and the human step below.
- Left out the tektok-app script's release/`set-commits` step: this repo's #280 only asked
  for source maps with debug ids, no release tracking, and there is no GitHub-Sentry
  integration configured here to make it useful.
