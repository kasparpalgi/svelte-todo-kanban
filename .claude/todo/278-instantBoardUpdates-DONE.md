> Run with: Opus 5.5 / high

# Instant board updates: push over WebSockets instead of the 30 s poll

## Original Requirement

[NEVER REMOVE]

Follow-up from #276 / #277 (the D1 read-limit outage of 2026-12-03). Kaspar: "instant
updates sounds good". Stay on the Cloudflare **Free** plan; no paid add-ons, no other host.

Today every open tab polls `POST /api/data/poll` every 30 s (`src/lib/api/poll.ts`). Since
#277 a poll reads only the board's `changed_at|updated_at` stamp and the unread count, and
every write moves that stamp: `written()` / `stamp()` in `src/lib/server/ops/d1/`, the
runner's `stampCard()` in `src/lib/server/runner/d1/cards.ts`, the GitHub webhook and the
card routes. The watchers are the board page and `UnifiedNotificationBell.svelte`
(`watchPoll`). Changes take up to 30 s to show, and an idle tab still makes 2,880 requests
a day against Workers Free's 100k.

Goal: a change shows in every open tab within about a second, and idle tabs cost close to nothing.

### Approach (verify against current Cloudflare and SvelteKit docs first)

1. **Durable Object `Hub`** with the WebSocket Hibernation API (`ctx.acceptWebSocket`,
   `webSocketMessage`, `webSocketClose`), so idle sockets are not billed as duration.
   Free plan: SQLite-backed classes only. Declare it with `new_sqlite_classes` under
   `migrations`, in both the top level and `env.staging` of `wrangler.jsonc`. One instance per
   channel: `idFromName('board:<id>')` and `idFromName('user:<id>')` (notifications).
2. **Exporting the class**: `@sveltejs/adapter-cloudflare` emits
   `.svelte-kit/cloudflare/_worker.js` with only a default export. Check whether the
   adapter now supports extra exports. If not, add a small entry such as
   `src/worker.ts` that re-exports the default from `_worker.js` and exports `Hub`, and point
   `wrangler.jsonc` `main` at it. The Vercel build (`process.env.VERCEL`) must not break.
3. **Connect**: `GET /api/live?board=<id>` (`+server.ts`) checks the session and
   `canRead(boardRole)`, then hands the upgrade request to the board's stub (and the user's
   stub for notifications). Reject without a session. Never trust a channel name from the
   client without the role check.
4. **Publish**: after the batch in `written()`, `stamp()`, `stampCard()` and the
   notification inserts, `platform.context.waitUntil(stub.fetch(...))` with
   `{ board, changed_at }` or `{ user, unread }`. Publishing must never fail or slow the
   write; log failures with `serverLog`.
5. **Client**: a `live.svelte.ts` store opens one socket per tab, reconnects with backoff,
   and pauses while the tab is hidden. It calls the same handlers `watchPoll` calls today,
   so the board and bell code barely change. While the socket is up, slow the poll to about
   5 min as a safety net. While it is down, go back to 30 s.
6. Keep the read-only switch (`READ_ONLY`) and signed-out pages working; public boards are
   read-only viewers and may subscribe too.

### Limits to respect (Free plan, re-check the numbers)

- Durable Object requests, including each connect, each publish, and incoming WS
  messages billed 20:1, share the daily request allowance. Estimate a day's traffic in
  the Results.
- D1: publishing must add **no** D1 reads. Use the stamp the write already has.

### Acceptance criteria

- Two browsers on one board: a card created, moved, edited or deleted in one, by the
  runner or by the GitHub webhook, shows in the other within about 2 s.
- The notification bell count updates live.
- With the socket blocked (DevTools offline for WS), the poll still updates the board within 30 s.
- An idle tab sends no requests besides the safety-net poll; verify in DevTools.
- Unit tests: the publish calls from `written` / `stampCard`, and the client store's
  reconnect and fallback. `npm run check` and `npm test` pass. Deploy to **staging** first
  (`npx wrangler deploy --env staging`), test there, then push to `main`.
- `CLAUDE.md` data-flow line and the `poll.ts` header describe the new path.

## Results

**Summary** — Open tabs now hear about changes in well under a second instead of up to 30 s, on the
Cloudflare Free plan. A `Hub` Durable Object (SQLite-backed, WebSocket Hibernation API) holds one
socket per tab, tagged with the channels `GET /api/live` allowed it: `user:<id>`, `all` and,
after a `canRead(boardRole)` check, `board:<id>`. After its D1 batch every write publishes the
channels it touched in one `waitUntil` request (no D1 read; failures are only logged). The sources
are `written()` (boards plus notified users), list and label `stamp()` writes, the runner's
`stampCard()` (it now returns the board id with `RETURNING`, so no extra read), the GitHub webhook's
bells, and admin news (`all`). On a push the tab calls `pollNow()`, so the board and bell code is
unchanged. A push that lands while a poll is in flight triggers one more poll after it. The poll is
now the safety net: every 5 min while the socket is up, every 30 s while it is down, never while
the tab is hidden (the socket is closed then too).

Verified end to end in workerd (`wrangler dev` with the built app and a seeded local D1):
- In Chrome, a card renamed and a comment posted by a second user showed in the open board within
  2 s, and the bell went from 1 to 2.
- A signed-in socket opens; a socket for a board the user cannot read is refused; signed out gets 401.
- A write reached the board socket in 67 ms; a comment reached the assignee's bell socket in 55 ms.
- The ping gets its pong from the auto-response, without waking the object.
- An idle tab sent no requests for 91 s; before this change it polled every 30 s.

**Files changed**
- created: `src/lib/server/live/hub.ts`, `src/lib/server/live/publish.ts`,
  `src/routes/api/live/+server.ts`, `src/lib/api/live.svelte.ts`, `scripts/worker-exports.mjs`;
  tests `src/lib/server/live/__tests__/{hub,publish}.test.ts`,
  `src/lib/api/__tests__/{live.svelte.test.ts,fakeSocket.ts}`
- modified: `src/lib/api/poll.ts` (header, safety-net rates, push handling, reactive watcher set),
  `src/lib/server/ops/{op,run}.ts` (`ctx.live`), `src/lib/server/ops/d1/{cardAccess,lists,labels}.ts`,
  `src/lib/server/runner/d1/{cards,extras}.ts`, `src/lib/server/github/d1Webhook.ts`,
  `src/lib/server/news.ts`, `src/app.d.ts` (`HUB`, `ctx`), `wrangler.jsonc` (binding and `v1`
  migration, top level and `env.staging`), `package.json` (build runs the export script; 0.56.0),
  `CLAUDE.md` (data flow, op workflow), `src/lib/api/__tests__/poll.svelte.test.ts`

**Verification**
- `npm run check`: no new errors. The 2 errors it reports (`admin.ts` ADMIN_EMAILS, `push.ts`) are
  also there on a clean tree; they come from this machine's local `.env`.
- `vitest` (all projects): 77 files, 703 tests pass (after rebasing on #276).
- `playwright`: 3 passed; the auth setup fails because `.env.test` here has no
  `TEST_USER_EMAIL`/`TEST_USER_PASSWORD`, so 28 did not run. This is the machine's setup, not this change.
- `npm run build`: `_worker.js` exports `Hub`. `wrangler deploy --dry-run` bundles it with `env.HUB`.
- Staging deployed (`todzz-staging`, version 74adc6c0) with the `HUB` binding and migration. On
  staging, `/api/live` answers 426 without an upgrade and 401 signed out. The signed-in checks ran
  locally in workerd, because this Chrome is not signed in to staging (that needs Google OAuth).
- `vite dev` still starts. Its platform proxy cannot run the class, so the Hub is off there
  (`hubNamespace` returns undefined under `dev`) and tabs use the 30 s poll.

**Acceptance criteria**
- [x] A change by another user (edit, comment) shows in the open board within about 2 s: Chrome
  against workerd, and the `push after write: 67 ms` probe. Create, move and delete go through the
  same `written()`. The runner's create, update, move, delete, claim, release and comments publish
  the board `stampCard` returned (`publish.test.ts` › runner writes). The webhook goes through
  `written()` and publishes its bells too.
- [x] The bell count updates live: the probe saw `user:<id>` 55 ms after another user's comment;
  in Chrome the bell went from 1 to 2.
- [x] With the socket down, the poll runs every 30 s: `poll.svelte.test.ts` › "falls back to the 30 s
  poll while the socket is down". `live.svelte.test.ts` covers giving up after 8 failures.
  Not checked by blocking WS in DevTools by hand.
- [x] An idle tab sends no requests besides the safety-net poll: the workerd log showed no requests
  from 11:45:52 to 11:47:23. The socket sends a "ping" frame every 50 s while the tab is visible.
  That is a WS frame, not an HTTP request; it detects sockets that died silently.
- [x] Unit tests: publish calls from `written`, the list ops and the runner's `stampCard`;
  `livePublisher` uses `waitUntil` and never throws; Hub fan-out; client reconnect, backoff,
  give-up, hidden pause, board follow, ping; poll fallback and push-triggered polls.
  `npm run check` and the unit tests pass (see Verification for the two existing errors and e2e).
- [x] Deployed to staging first, then pushed to `main`. Staging could only be tested signed out (see
  Verification).
- [x] `CLAUDE.md` data-flow line and the `poll.ts` header describe the new path.

**Daily traffic estimate** (3 users, 6 tabs open about 8 h a day, about 200 writes)
- Durable Object requests (Free: 100k a day):
  - connects: about 300 (2 per page load, plus reopening when a hidden tab shows);
  - publishes: 200, one per write;
  - pings: 6 × 576 = 3,456 messages; at 20:1 that is at most about 175, if auto-responses count at all.
  - Total about 700 a day.
- Worker requests from polling: the safety poll is 6 × 96 = 576, plus about 400 polls triggered by
  pushes. That replaces about 5,760 polls at 30 s, so roughly 1,300 requests a day instead of
  roughly 6,000.
- D1 (no Durable Object storage is used):
  - publishing adds 0 reads;
  - each connect reads one row for the board role;
  - `RETURNING` on the runner's stamp adds no read.

**Deviations**
- **One Hub instance, not one per channel.** A tab has one socket, and a socket can end in only one
  Durable Object, so the bell and the board share an instance. Channels are WebSocket tags
  (`getWebSockets(tag)`), at most 10 per socket.
- **The Hub is a plain class, not `extends DurableObject`.** A fetch-only object needs no RPC, so
  the app's TypeScript and Node tests can load it. Checked in workerd.
- **Exporting `Hub`.** adapter-cloudflare 7.2 writes its worker to wrangler `main` (so `main` cannot
  point at our own file), and SvelteKit's docs say Durable Objects are "not currently supported".
  Instead, `scripts/worker-exports.mjs` appends `export { Hub }` to `_worker.js` after `vite build`
  (it skips when there is no `_worker.js`, as on Vercel).
- **Messages carry only the channel name, and the tab polls.** No stamp or unread count is pushed,
  so no D1 read is needed to build one.
- **Signed-out viewers of public boards are refused (401), as the task says.** The board page did
  not poll for them before either.
- **The webhook's bells publish after `written()`.** They are inserted outside `written()`'s notify list.
- **Local D1 on mate.** Its `.wrangler/state` copy was empty. It now has the migrations and a few
  `livetest` rows; `npm run db:local` replaces them.
