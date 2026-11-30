> Run with: Opus 5.5 / high
> Machine: mac (D1 credentials in .env; the live migration is run from here)

# Kaspar's MateBook in the agent machine dropdown

## Original Requirement

[NEVER REMOVE]

From kasparpalgi/klarity-claude-kit task 031 (2026-11-30):

> Add (only for me) the MateBook to the dropdown as an option to pick as the runner on the Kanban board.

The MateBook (`mate`, Omarchy) runs a runner with `"machine": ["mate", "matebook"]` and `"auto": false`.

## Results

**Summary** — `mate` ("Kaspar MateBook") is in the agent machine dropdown, before Cloud, and only
`kaspar@e-stonia.co.uk` sees it (`machinesFor(email)` in `agentMachine.ts`, a `PRIVATE` machine → owner map).
Karel and Tambet stay pinned to their own machines. D1's `todos.agent_machine` CHECK takes `mate`, using
migration `0005`, the same move-the-ids rebuild as `0004` (#268). That rebuild loses no child rows.

**Production D1 Time Travel bookmark (taken before the migration):**
`00000558-00000138-00005133-98a501da1ebf2d35358019b013411afc`
(restore: `npx wrangler d1 time-travel restore todzz --bookmark=00000558-00000138-00005133-98a501da1ebf2d35358019b013411afc`).

**Files changed**
- created `drizzle/0005_todos_agent_machine_mate.sql` (0004 with `'mate'`), `drizzle/meta/0005_snapshot.json`,
  `hasura/migrations/default/1816000000000_add_mate_to_agent_machine/{up,down}.sql` (frozen Postgres, not applied)
- modified `src/lib/utils/agentMachine.ts`, `src/lib/components/todo/CardDetailView.svelte`,
  `src/lib/server/db/schema/cards.ts`, `drizzle/meta/_journal.json`, locales `en`/`et`/`cs`, tests
  `agentMachine.test.ts` and `schema.test.ts` (the rebuild test now runs for 0004 and 0005), `package.json` 0.50.0 → 0.51.0

**Verification**
- [x] vitest 712 passed / 21 skipped, e2e 32 passed, `svelte-check` 0 errors
- [x] copy of prod (`wrangler d1 export` → sqlite): todos 1975, comments 2269, assignees 1059, labels 37,
  uploads 17, activity_logs 12284, notifications 61, claude_usage 1182: same after. todos digest equal, indexes
  equal, `foreign_key_check` empty, `mate` saves, `pi` refused
- [x] staging: todos 1829, comments 2008, … all 10 counts equal, `foreign_key_check` empty, CHECK has `'mate'`
- [x] production: bookmark above, all 10 counts equal, `foreign_key_check` empty, 6 indexes, CHECK has `'mate'`

**Deviations** — none from #268's recipe. `mate` is hidden in the dropdown only; the server accepts it from anyone,
as it accepts every listed machine (only Kaspar's runner on the MateBook answers to it).
