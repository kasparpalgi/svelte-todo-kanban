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
