# CLAUDE.md

## How work happens here

Every request becomes **one markdown file in `.claude/todo/`** holding the original prompt
at the top and the outcome at the bottom. That folder is the prompt history — never rewrite
the top of a file.

| Step                                  | Command            |
| ------------------------------------- | ------------------ |
| Turn a request into a task file       | `/plan <request>`  |
| Execute a task file                   | `/todo <number>`   |
| Check a change                        | `/verify`          |
| Audit auth / secrets / input handling | `/security-review` |

These come from the **`dev-kit` plugin** (`kasparpalgi/klarity-claude-kit`), enabled in
`.claude/settings.json` — the same workflow as every other Klarity repo. Improve it there,
not with a project-level command here. `.claude/context.md` is older reference (GraphQL
examples, MCP usage); where it disagrees with this file, this file wins.

**Svelte MCP** (`.mcp.json`) is mandatory for Svelte work: `list-sections` →
`get-documentation` → write code → `svelte-autofixer` until clean.

## Project

**Svelte ToDo Kanban (ToDzz)** — Kanban task manager  
**Stack**: SvelteKit on Cloudflare Workers + D1 (SQLite, Drizzle) + Auth.js  
**Key features**: Drag-and-drop, rich text (Tiptap), file attachments, multi-user boards with roles, invitations, activity logs, GitHub integration, time tracking, dark mode, i18n, PWA

---

## Architecture

```
src/
├── routes/
│   ├── [lang]/[username]/[boardAlias]/[todoAlias]/  # Main app routes
│   ├── api/                                          # Upload, auth, GitHub webhooks
│   └── signin/
├── lib/
│   ├── components/
│   │   ├── todo/        # Todo detail components
│   │   ├── listBoard/   # Board & list components
│   │   ├── ui/          # shadcn-svelte shared components
│   │   └── ...          # auth, notifications, activity, editor, card, settings, github
│   ├── stores/          # State management (*.svelte.ts factory pattern)
│   ├── api/call.ts      # call('op', input): the browser's only way to data
│   ├── server/
│   │   ├── ops/         # one defineOp per data op (input, auth); ops/d1 = what runs
│   │   ├── db/schema/   # Drizzle schema of the D1 database
│   │   └── access.ts    # board roles, checked in code by every op
│   ├── graphql/         # FROZEN: Hasura documents the server ops still import (#272 deletes them, #275 removes the dir)
│   ├── locales/         # i18n: en.json, et.json
│   └── schemas/         # Zod validation schemas
drizzle/                 # D1 migrations (`drizzle-kit generate`)
```

**Data flow**: Component → Store method → `call('op', input)` → `POST /api/data/<op>` → the op's D1 version (`src/lib/server/ops/d1`) → D1 → reactive `$state` update → re-render

**Other tabs** (#278): after its batch a write publishes the boards and bells it touched (`ctx.live`, `src/lib/server/live/publish.ts`) to the `Hub` Durable Object; every open tab holds one WebSocket there (`GET /api/live`, `src/lib/api/live.svelte.ts`) and polls when it hears its channel. The poll (`src/lib/api/poll.ts`) is the safety net: 5 min with the socket up, 30 s without. `Hub` is exported from `_worker.js` by `scripts/worker-exports.mjs` after `vite build`; under `vite dev` there is no Hub, only the poll. A new write path that stamps `boards.changed_at` must publish too.

**Runners** (#282): each Kanban runner holds a socket on the same Hub (`GET /api/runner/live`, bearer `RUNNER_API_TOKEN`). Once `writeTaskFile` (`$lib/server/taskSync`, run by `updateTodo` in `waitUntil`) has queued a card it calls `wakeRunners(ctx, repo)`, and the runner starts that repo at once instead of on its next poll (klarity-claude-kit `runner/src/live.js`).

**Stuck cards** (#292): an hourly cron (`17 * * * *`, handler added by `scripts/worker-exports.mjs`) writes the task file of an agent-list card that never got one (`src/lib/server/taskSync/stuck.ts`); the runners no longer ask.

**AI** (#292): `completeAi` (`src/lib/server/ai.ts`) serves every `/api/ai` route. `ADMIN_EMAILS` accounts get Opus 5.6 / medium on Karel's Claude subscription, with the board's repo to read, through `claude-gateway` (server repo, `Karel/claude-gateway/README.md`; Worker secret `CLAUDE_GATEWAY_TOKEN`, its value in `~/.config/claude-gateway.json` on Karel). Never open it to other users. They use OpenAI (`aiKey.ts`).

**URLs**: `/[lang]/[username]/[boardAlias]/[todoAlias]` — aliases picked by the ops (`src/lib/server/db/rules.ts`: lowercase-hyphenated, globally unique for boards, user-scoped for todos)

---

## Database Schema

**Core tables**:
- `users` — id, name, username, email, image
- `boards` — id, name, alias, user_id, sort_order, settings, github
- `lists` — id, name, board_id, sort_order
- `todos` — id, title, content, list_id, assigned_to, due_on, has_time, priority, completed_at, sort_order, min_hours, max_hours, actual_hours, github_issue_number, github_issue_id, github_synced_at
- `comments` — id, todo_id, user_id, content
- `uploads` — id, todo_id, url
- `labels` — id, user_id, name, color
- `todo_labels` — todo_id, label_id
- `board_members` — id, board_id, user_id, role (owner/editor/viewer)
- `board_invitations` — id, board_id, inviter_id, invitee_email, status
- `notifications` — id, user_id, type, todo_id, read_at
- `activity_logs` — id, user_id, todo_id, action, changes
- `logs` — no longer written since #279 (Sentry); dropped by a follow-up
- `notes` — id, user_id, title, content

**Permissions**: checked in code by each op (`requireRole` in `src/lib/server/access.ts`) — users can only access their own boards, boards they're members of, and public boards (read only). The schema itself is `src/lib/server/db/schema`.

---

## Store Pattern (Svelte 5)

```typescript
import { browser } from '$app/environment';
import { call } from '$lib/api/call';

function createStore() {
  const state = $state({ items: [], loading: false, error: null });

  async function loadItems() {
    if (!browser) return;
    state.loading = true;
    state.error = null;
    try {
      state.items = await call('getItems', {});
    } catch (e) {
      state.error = e.message;
    } finally {
      state.loading = false;
    }
  }

  async function updateItem(id, updates) {
    const idx = state.items.findIndex(i => i.id === id);
    const original = { ...state.items[idx] };
    state.items[idx] = { ...original, ...updates }; // optimistic
    try {
      state.items[idx] = await call('updateItem', { id, set: updates });
      return { success: true, message: 'Updated' };
    } catch (e) {
      state.items[idx] = original; // rollback
      return { success: false, message: e.message };
    }
  }

  return {
    get items() { return state.items; },
    get loading() { return state.loading; },
    get error() { return state.error; },
    loadItems, updateItem
  };
}

export const myStore = createStore();
```

---

## Key Rules

- **Branch**: commit straight to `main`. A task branch stalls the card until someone
  merges it by hand. Branch only when a human asked you to, and name it after the task
  file — `039-featureName`.
- **Push your commits**: after committing to `main`, run `git push origin main` yourself
  — do not rely on the runner. A push deploys production: `.github/workflows/deploy-cloudflare.yml`
  builds and `wrangler deploy`s the `todzz` Worker, which serves `www.todzz.eu` (#254). Vercel
  still builds too, but it is no rollback: it has no D1, and Hasura is gone (#235). An unpushed
  commit means the production deploy never gets your change. If the push is rejected
  because `main` moved, `git pull --rebase origin main` then push again.
- **Line endings = LF**: the repo is all-LF (`.gitattributes` enforces it). Never
  introduce CRLF. The local `.env` is LF too — if you extract env values, strip any
  stray `\r`/quotes, since CRLF once silently corrupted a VAPID key sent to Vercel.
- **`.env` lives on the Mac**: the runner copies the Mac's `.env` over every peer's, so a
  key added on karel or dell is gone by the next sync. Add new keys there. Worker
  secrets: `scripts/cf-secrets.sh <env-file>` (all) or `npx wrangler secret put NAME` (one).
- **Mutations**: always return `{ success: boolean, message: string, data? }`
- **Browser guard**: `if (!browser) return;` before any client-side API call
- **Optimistic updates**: always include rollback on error
- **Svelte 5 only**: use `$state`, `$derived`, `$effect`, `$props` — never legacy `$:` or `export let`
- **State**: single `$state({})` object per store, expose via getters only
- **Files**: 200–300 lines max per file; extract when larger
- **i18n**: `$t('key')` for all user-facing strings (locales in `src/lib/locales/`)
- **Logging**: `loggingStore.error/warn/info/debug('Component', 'msg', {data})`; on the server
  `serverLog` (`$lib/server/log`). Errors become issues and browser warnings logs in our own
  **Sentry** (#279: org `todzz`, project `todzz-app`, `https://sentry.servicehost.eu`; DSN is
  `PUBLIC_SENTRY_DSN` in `wrangler.jsonc` vars; ops: server repo `Karel/sentry/README.md`).
  Every level stays in the tab's memory at `/[lang]/logs`; the console goes to Workers Logs.
  Pass the `Error` itself as data (or `{ error }`), so Sentry gets its stack
- **User feedback**: `displayMessage('msg', durationMs?, isSuccess?)` from `$lib/stores/errorSuccess.svelte`
- **No `prettier --write .`** — never format the entire codebase at once
- **All data access is a server op** (see Data Op Workflow); never a new GraphQL document

---

## Commands

```bash
# Development
npm run dev              # Dev server at localhost:5173
npm run check            # TypeScript check — MUST PASS before commit
npm test                 # All tests — MUST PASS before commit
npm run db:local         # once per machine: local D1 (.wrangler/state) ← copy of todzz-staging;
                         # `vite dev`, `vite preview` and the local e2e run read it

# D1: all data since 2026-11-25 (#234); Hasura and Postgres removed (#235). The final
# Postgres dump is in the private R2 bucket todzz-backups (eu): hasura/todzz-postgres-final-2026-12-02.sql.gz.
# Wrangler wants CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID; .env spells them CLOUDFARE_*.
# D1 Free: 5M rows read and 100k written a day.
npx drizzle-kit generate --name <change>           # after editing src/lib/server/db/schema
npx wrangler d1 migrations apply todzz --remote    # todzz-staging: add --env staging; local: --local
npm run build && npx wrangler deploy --env staging      # todzz-staging, workers.dev only ("routes": [] — never the prod domains)
npx wrangler versions upload --env staging   # no deploy: probe https://<version id[:8]>-todzz-staging.svelte-todo-kanban.workers.dev (other runs share staging)
E2E_BASE_URL=https://www.todzz.eu npx playwright test   # live check (production Worker)
echo 1 | npx wrangler secret put READ_ONLY       # read-only switch (#234); `secret delete READ_ONLY` ends it
```

---

## Data Op Workflow

1. Define the op (zod `input`, `auth: 'user' | 'public'`) with `defineOp` in `src/lib/server/ops/<area>.ts`
2. Write what it does on D1 in `src/lib/server/ops/d1/<area>.ts`: check access with `requireRole`, write with `written()` (it publishes too), or `stamp()` plus `publishBoards(ctx, ids)`, so open tabs see the change
3. Type its answer in `ops/results.ts`, and register it in `ops/index.ts`, `ops/loaders.ts` and `ops/d1/index.ts` (`npm run check` and `ops/d1/__tests__/boards.test.ts` catch a missing one)
4. Call it from a store with `call('opName', input)` from `$lib/api/call`
5. Test it on a migrated SQLite (`migratedSqlite()` / `sqliteD1()` in `src/lib/server/db/__tests__/sqliteD1.ts`)

---

## Common Patterns

**New store**: `src/lib/stores/feature.svelte.ts` → factory pattern → browser guards → optimistic updates → write tests  
**New data op**: see Data Op Workflow; a schema change is `drizzle-kit generate` + `wrangler d1 migrations apply`  
**New component**: `src/lib/components/{todo|listBoard|ui|...}/Name.svelte` → import stores → `$t()` for strings → Tailwind only → write tests

---

## Agent Quality Checklist

Before finalizing any task:
- [ ] TypeScript types defined
- [ ] Error handling included
- [ ] Loading states handled
- [ ] Browser guards (`if (!browser)`)
- [ ] Optimistic updates with rollback
- [ ] Tests written and passing
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] Accessible UI
- [ ] Mobile responsive
- [ ] Dark mode support
- [ ] i18n translations added

---

## Versions

Svelte 5 (runes), SvelteKit 2, TypeScript strict, Cloudflare Workers + D1 (Drizzle), Node 22+ (`node:sqlite` in the tests)
