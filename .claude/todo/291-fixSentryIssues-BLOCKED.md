> Run with: Opus 5.6 / xhigh
> Machine: dell

# Fix Sentry issues

## Original Requirement

[NEVER REMOVE]

#### **Top Issues**

360

[**Object.capture**](https://sentry.servicehost.io/organizations/todzz/issues/238/?referrer=weekly_report&notification_uuid=65ef64bd-3369-4989-8135-1478d1cc9ce1)

\[GithubSync\] Failed to create GitHub issue

todzz-app

Escalating

25

[**Error**](https://sentry.servicehost.io/organizations/todzz/issues/239/?referrer=weekly_report&notification_uuid=65ef64bd-3369-4989-8135-1478d1cc9ce1)

Failed query: select "boards"."user_id", "boards"."is_public", "board_members"."role" from "boards" left join "board_members" on ("board_members"."board_id" = "boards"."id" and "board_members"."user_id" = ?) where "boards"."id" = ? params: 87130678-bfc1-421d-9c40-7724a3cb13cb,feb759cb-f5c4-40ca-b452-cb16706b27c9

todzz-app

Escalating

22

[**Error**](https://sentry.servicehost.io/organizations/todzz/issues/218/?referrer=weekly_report&notification_uuid=65ef64bd-3369-4989-8135-1478d1cc9ce1)

POST method not allowed. No form actions exist for this page

todzz-app

Ongoing

17

[**Module.Bf**](http://Module.Bf)

\[api/call\] getMe failed (500)

todzz-app

Escalating

15

[**RangeError**](https://sentry.servicehost.io/organizations/todzz/issues/224/?referrer=weekly_report&notification_uuid=65ef64bd-3369-4989-8135-1478d1cc9ce1)

Invalid language tag: \[object Object\]

todzz-app

_From Kanban card `42d81757-aa0e-4916-b057-f7e11dcc882f`, moved to the agent list._

_GitHub issue #291 — end the commit subject with `(#291)`._

## Results

**Needed from you** — AI planning of long voice notes still fails, for two reasons:
- #292 gave Claude to the accounts in `ADMIN_EMAILS`, but no ToDzz account has the address listed there. The
  `kaspar` account signs in with another one, so it falls back to OpenAI.
- OpenAI rejects the app's key (401), both the one in `.env` and the Worker's.

**May I add the `kaspar` account's sign-in address to `ADMIN_EMAILS`?** It turns on Claude for that account, and
also the admin page that sends news to all users. I did not do it unasked because it grants admin rights. Other
paid users still need a new `OPENAI_API_KEY`. Answer in a comment and move the card back.

**Summary** — what each of the five issues was

| Sentry issue | Cause | Now |
| --- | --- | --- |
| 238 Failed to create GitHub issue (360) | Unrelated errors in one issue: 347 runner calls over D1's daily limit, 11 OpenAI 401s, 1 GitHub outage, 1 duplicate card name | Grouped by what failed. D1 usage was fixed on 12-29: 6.3M rows read that day, 0.6-0.8M a day since (limit 5M). OpenAI: see above |
| 239 Failed query … boards (25) | The same D1 limit | The limit is now one issue, not one per query |
| 218 POST method not allowed (26) | Bots posting to `/xmlrpc.php`; an old open tab calling a removed address | Bad requests (4xx) are no longer reported |
| 246 getMe failed (17) | The same D1 limit, reported a second time by the browser | The browser reports only what the server could not |
| 224 Invalid language tag (15) | After a dropped connection, the error page's button led to `/[object Object]`, where every date crashed | The button goes to your board; an unknown language in a link opens the page in English |

Also: dropped connections are no longer reported, and a crash is reported once, not twice. In Sentry I resolved
21 issues (these, their duplicates and test events); one reopens if its error returns.

**Files changed**
- Modified: `src/lib/components/{NothingHere,ErrorBoundary}.svelte`, `src/routes/+error.svelte`,
  `src/routes/[lang]/+layout.server.ts`, `src/hooks.server.ts`, `src/lib/sentry.ts`, `src/lib/server/sentry.ts`,
  `src/lib/api/call.ts`, `src/routes/api/runner/[op]/+server.ts`, `src/lib/api/__tests__/call.test.ts`,
  `package.json` and `package-lock.json` (0.66.1)
- Created: tests `src/lib/__tests__/sentry.test.ts`, `src/lib/server/__tests__/sentry.test.ts`,
  `src/lib/components/__tests__/NothingHere.svelte.test.ts`, `src/routes/[lang]/layout.server.test.ts`

**Verification**
- `npm run check`: 0 errors. Server tests 567/567, client 98/98.
- Staging, signed in: a broken link opened the right board; a connection that dropped once sent 0 events and the
  button led to the board; one crash sent 1 event.
- Staging browser tests: 17 passed, 9 failed, all in `log-viewer.spec.ts`. They wait for `getLogs`, removed in #279.
- Production after the deploy: 13 browser tests passed, and a POST to `/xmlrpc.php` added nothing to Sentry.
- The new grouping of server errors is covered by unit tests only; no such error has happened live since.

**Deviations** — None

**Left**
- Sentry issue 228 (6 events, "Failed to fetch dynamically imported module") stays open. The two events I could
  date came minutes after a deploy; reloading the page should fix it.
- The card "Supabase security" (komponent-app) has no GitHub issue, because GitHub answered 500 on 1 January.
- `CLAUDE.md` suggests testing on a staging preview address. That address answered 404, most likely because
  Cloudflare makes none for Workers with a Durable Object (ours since #278). I deployed to staging instead.
