> Run with: Opus 5.5 / medium

# New board with new lists

## Original Requirement

[NEVER REMOVE]

When I create new board then automatically create in this order lists: Backlog, TODO, Blocked and TODO automatically by default the one where agents pick the todo task in the settings dropdown.

_From Kanban card `20ca2696-281e-405e-839b-9950de213229`, moved to the agent list._

_GitHub issue #274 — end the commit subject with `(#274)`._

## Results

**Summary** — Every new board now starts with three lists, in this order: Backlog, TODO, Blocked. TODO is saved as the board's agent list (`settings.agent_list_id`), so the "agent list" dropdown in board settings already points at it. `insertBoard` does this in the same D1 batch as the board and owner rows, so the first board made at sign-up gets the same lists. After `createBoard`, the store reloads the lists so the new board shows them right away.

**Files changed**
- modified `src/lib/server/ops/d1/boards.ts`: `insertBoard` adds the default lists and the agent-list setting
- modified `src/lib/stores/listsBoards.svelte.ts`: `createBoard` reloads the lists
- modified `src/lib/server/ops/d1/__tests__/boards.test.ts`: new test for the default lists and the agent list
- modified `package.json`: 0.53.2 → 0.54.0

**Verification**
- `npm run check`: 0 errors, 0 warnings
- `boards.test.ts` + `auth/__tests__/d1.test.ts` (sign-up path): 17/17 pass
- `npx vitest run` (all unit + server tests): 74 files, 692/692 pass
- `npx playwright test`: not run green here. The auth setup fails with `D1_ERROR: no such table: users`, because this runner worktree's local D1 was never seeded (`npm run db:local`). That is the environment, not this change.

**Acceptance criteria** — none listed in the file (Kanban card).

**Deviations** — None. List names are stored in English, since they are data, not UI strings.
