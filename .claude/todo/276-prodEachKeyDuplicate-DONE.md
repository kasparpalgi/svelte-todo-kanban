> Run with: Opus 5.5 / medium

# todzz.eu: each_key_duplicate, nothing opens

## Original Requirement

[NEVER REMOVE]

todzz.eu gives:

Error Message: https://svelte.dev/e/each_key_duplicate
(stack in `nodes/2` → `children` → keyed `{#each}`)

 - nothing opens

## Results

**Summary** — Two causes, one outage. (1) Production D1 hit the Free plan's daily
row-read limit (5M), so every query fails (`code 7500: exceeded D1's free tier daily row
read limit`) until midnight UTC. `getBoards`, `getLists`, … all answer 500. (2) With no
board loaded, `UserMenu`'s Invoices item falls back to path `/settings`, the same as the
Settings item, and the menu was keyed by `path` → `each_key_duplicate` crashes the page.
Also, the notification bell's effect retried `getMyInvitations` in a tight loop when it
failed (several calls a second per open tab).

D1 insights (last 24 h, by rows read): runner `cards` lookup by `task_file_path`
(`src/lib/server/runner/d1/cards.ts`) — 42,855 runs, 4.25M rows (~85 % of the limit); the
30 s poll — 3,004 runs, 1.13M rows. The query uses `todos_task_file_path_idx`; the volume
is the runner's call rate (one call every ~2 s across the machines), not a missing index.

**Files changed**
- modified `src/lib/components/auth/UserMenu.svelte`: items keyed by a fixed `id`
- modified `src/lib/components/notifications/UnifiedNotificationBell.svelte`: load invitations once per user, untracked
- modified `src/routes/[lang]/[username]/[board]/+page.svelte`: invitations load untracked (it re-ran on the store's `loading`)

**Verification**
- `npx vitest run`: server 602/602, client 90/90 pass
- `npm run check`: 2 errors, both in untouched files (`admin.ts`, `push.ts`) from this
  machine's stale `.env` lacking `ADMIN_EMAILS` / `VAPID_*`
- e2e not run: production D1 is over its limit

**Follow-up** — the runner's `cards` poll rate (dev-kit runner, `pollSeconds` × machines)
needs to drop or be cached, or D1 moves to Workers Paid; otherwise the limit is hit again.
