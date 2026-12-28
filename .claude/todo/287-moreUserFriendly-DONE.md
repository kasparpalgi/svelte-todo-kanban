> Run with: Opus 5.6 / medium
> Machine: dell

# More user friendly

## Original Requirement

[NEVER REMOVE]

1. When the list from where you drag the card is way longer than the one to where you move the card and the card is at the bottom part then you have to move the card more up first and then you can drag and drop it to the new list that isn't tall at all. Make slight visual indication below shorter lists that indicates that you can drag straight there and make it work. Or is there better way eg. Trello has solved that?
2. At the moment all cards have the checkbox in the left when card closed that ticked will mark the card done but some users don't like it and want it to be only on the cards in the "Review" list. Leave by default as is but add to the settings option to have that way possible, too.
3. Make it possible to click to open cards also from completed field. At the moment I have to restore it first and then find it and open if I want to see it.

_From Kanban card `1bb9e03f-15ed-42ea-9b61-3e6a39e059d5`, moved to the agent list._

_GitHub issue #287 — end the commit subject with `(#287)`._

## Results

**Summary**

1. **Dragging to a short list**: as in Trello, the whole column now takes the card, not just the
   list's box. While a card is dragged, the space below each shorter list shows a dashed area
   with "Drop here: <list>", kept mid-screen when the top of the list is scrolled away. It
   highlights under the pointer, and the card lands at the end of that list.
2. **Done checkbox only in Review**: new switch in Settings → Appearance, off by default, saved
   per user (`settings.complete_only_in_review`). A Review list is one with "review" in its name,
   the rule the GitHub webhook already used. A board without one keeps the checkbox on every
   card, or its cards could never be completed.
3. **Completed cards open on click**, without restoring them. The restore button got a label.

**Files changed**

- Created: `src/lib/components/todo/ColumnDropZone.svelte`, `src/lib/utils/reviewList.ts` and its
  test, `e2e/board-ease-of-use.spec.ts`
- Modified: `TodoKanban.svelte`, `KanbanColumn.svelte`, `TodoItem.svelte`, `types/todo.ts`,
  settings page, `taskDone.ts` (shared Review rule), en/et/cs locales, `scripts/d1-local.mjs`,
  `package.json` (0.63.0)

**Verification**

- `npm run check`: 0 errors. Unit tests: 635 passed.
- Local e2e: 24 passed, 10 failed, 1 did not run. The failures are the stale specs of #284 (9 in
  `log-viewer.spec.ts`, 1 in `card-detail.spec.ts`), so `npm test` as a whole is not green.
- New e2e covers 1 and 3. The setting was checked on, then off, with a throwaway browser test.
- Live on www.todzz.eu after the deploy: the new spec passes 3 of 3 and `todo-drag-reorder` 2 of 2,
  one spec at a time. Run in parallel there they fail: both edit the one test board, and live
  updates move each other's columns.
- Seen on the way, older than this task: a card dragged within a moment of being created snaps
  back, because it is redrawn when its real id arrives. The new spec waits for that.
- Not tried on a touch device.

**Deviations** — `npm run db:local` failed in a fresh worktree; fixed here (point 4 of #284).
For point 3 of #284: the page only fails to start when the build runs with `NODE_ENV=test`, as
`playwright.config.ts` does; a plain `npm run build` then `npm run preview` works.
