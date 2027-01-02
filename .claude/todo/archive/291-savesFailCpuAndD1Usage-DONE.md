> Run with: Opus 5.6 / low

# Saving and creating cards often fails; cheaper D1 usage

## Original Requirement

[NEVER REMOVE]

See the century and the rare logs and try to understand why saving and creating a new card is
failing recently very often sometimes works but very often it's failing. Id D1 usage - make more
economic.

("century" = Sentry, "rare logs" = Worker logs.)

## Results

**Summary**: saves failed because Cloudflare stopped the Worker for using too much CPU (Workers Free:
10 ms a request). On 2026-12-29, 18:00-19:30 UTC, it stopped 133 requests; none in the two weeks before.
Two causes fed each other:
1. Every GitHub sync derived the token key again with scrypt: `/api/github/update-issue` averaged 62 ms
   of CPU, and it runs after each save of a card with an issue.
2. Each save, and then each sync, told every open tab to reload the board (cards twice, lists, boards),
   the saving tab too.

The same reloads took D1 to 6.04M rows read that day, over the free 5M. No D1 error was found in the logs.
Sentry had nothing: a stopped Worker cannot report itself.

**Changes**
- `utils/crypto.ts`: the key is derived once per isolate. Stored tokens are unchanged.
- `written()` returns each board's fingerprint before and after; `api/ownWrites.ts` lets a tab skip the reload
  when only its own card creates and updates changed the board. Anyone else's write still reloads it.
- `update-issue` no longer stamps the board.
- Full safety refresh every 30 min, was 5.
- The runner's `cards` lookup, the biggest reader, binds its values instead of `json_each`: 100 missing paths
  read 100 rows, was 200 (measured on production).
- `call()` repeats a read or `updateTodo` once after a 503, never a create. 5xx answers go to Sentry.

**Verification**
- `npm run check` 0 errors; server tests 549 of 549, client 97 of 97.
- Local e2e: 26 passed, 11 failed: the 10 known stale ones (#289) and `logout`, which passed alone.
- Live as the test user: 3 creates and 5 updates caused polls only, no board reload.
- Not verified live: CPU of a GitHub sync after the deploy, and a full day's D1 total.

**Left**
- `/api/ai/plan` fails: OpenAI rejects the Worker's `OPENAI_API_KEY` (401, invalid key). Needs a new key.
- The runners' sweep for stranded cards still reads D1 around the clock. `strandedMinutes` 15 to 60 in
  klarity-claude-kit would cut it to about a quarter, but a stranded card would wait up to an hour.
- Opening a board still loads its cards twice (first load, then the first poll).
