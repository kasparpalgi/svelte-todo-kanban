> Run with: Opus 5.5 / medium

# todo list

## Original Requirement

[NEVER REMOVE]

This is not normal that people create a new item in todo list and then start typing there and because it is in todo list then it starts executing even before it is written in full or completed so make it so that there is no todo list where people can create new items or add their just to create a new todo item and then make it aye i do it now

_From Kanban card `5f68b65a-8830-499c-acc7-04907778e7a2`, moved to the agent list._

_GitHub issue #285 — end the commit subject with `(#285)`._

## Results

**Summary** — You can no longer create a card on the agent list (TODO), so an agent can't start on a
half-written one. Write it on another list, then move it with **Move to TODO** or by dragging.
- The list has no add button, menu item or text field any more; a short note says why.
- The phone quick-add page no longer offers that list.
- The server refuses new cards there too, so a tab that is still open on the old version can't add one.
- Only on boards with a repo connected. Without one no agent runs, and the list works as before.

**Files changed**
- modified `KanbanColumn.svelte`, `mobile-add/+page.svelte`, `listsBoards.svelte.ts` (`isAgentList`),
  `ops/d1/{todos,cardAccess}.ts` and `cards.test.ts`, `locales/{en,et,cs}/common.json`,
  version 0.60.0 → 0.61.0
- created `components/todo/__tests__/KanbanColumn.svelte.test.ts`

**Verification**
- `npm run check`: 0 errors. Vitest: 633 of 633
- In Chrome against the built Worker (`wrangler dev`, copy of staging data): the agent list has no add
  controls and shows the note; creating there answers 400, on the other list 200; mobile-add leaves it out
- e2e on `wrangler dev`: 21 passed, 10 failed, 1 did not run, the same counts as in #282 (stale specs, #284)
- `npm test`'s own e2e step (`vite preview`) fails before login. The unauthenticated specs fail the same way
  on `main` without this change: the page throws `Cannot read properties of undefined (reading 'env')`
- Svelte autofixer: no issues; its suggestions are about `$effect`s that were there before

**Deviations** — Importing GitHub issues can still target the agent list: those are already written.
