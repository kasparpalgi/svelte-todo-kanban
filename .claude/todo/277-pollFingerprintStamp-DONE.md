> Run with: Opus 5.5 / medium

# Cheaper polling after the D1 read-limit outage

## Original Requirement

[NEVER REMOVE]

maybe something else is possible to implement instead polling? if no then increase a bit
poll seconds... don't want paid but something can be moved also to oracle free

## Results

**Summary** — The polling itself was cheap; two loops read far more than they needed to.
(1) The runner's stranded-card check (klarity-claude-kit #40) sent every draft path on
every tick: 4.25M rows a day. It now asks per repo at most every 15 min (klarity-claude-kit
`3feb33d`, `strandedMinutes`). (2) The app's 30 s poll counted the board's cards and read
their newest stamp (~377 rows a poll, 1.13M a day) only because runner writes skipped
`boards.changed_at`. Runner card and comment writes now stamp the board in their batch, and
the poll reads just the stamp: a handful of rows.

**Files changed**
- modified `src/lib/server/runner/d1/cards.ts`: `stampCard`; create/update/delete/claim/release stamp the board (a move stamps both)
- modified `src/lib/server/runner/d1/extras.ts`: runner comments stamp the board
- modified `src/lib/server/ops/d1/poll.ts`: fingerprint = `changed_at|updated_at`
- modified `src/lib/server/ops/d1/__tests__/logsPoll.test.ts`: new fingerprint
- added `src/lib/server/runner/d1/__tests__/stamp.test.ts`

**Verification**
- `npx vitest run`: 75 files, 696/696 pass
- `npm run check`: only the 2 known errors from this machine's stale `.env`

**Not done** — push instead of polling (Durable Objects WebSockets are on Workers Free)
would remove the 30 s poll, but after these two fixes it reads a few rows a call.
Nothing needs Oracle Free.
