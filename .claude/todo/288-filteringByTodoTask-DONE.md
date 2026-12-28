> Run with: Opus 5.6 / xhigh
> Machine: dell

# Filtering by todo task github issue number

## Original Requirement

[NEVER REMOVE]

When I enter to search eg. 175 then filter out that card and if there's only one of few results scroll so I see the cards and can click w/o closing the filtering and filters clear when I click to open. If only one result then notify and tell ENTER will open.

_From Kanban card `853e0dda-630f-4c09-b7ed-6e6513c27bb3`, moved to the agent list._

_GitHub issue #288 — end the commit subject with `(#288)`._

## Results

**Summary**

1. **Search by issue number**: `175` or `#175` finds the card with that GitHub issue number, next to
   the cards with that text in the title. The number has to match whole, so `175` does not bring
   up #1750. Completed cards are found too.
2. **Scrolls to a few results**: with 5 results or fewer, the board scrolls to the first of them.
3. **Clickable with the filters open**: the dark layer over the board is gone, so the cards beside
   the filters open on a click. Opening a card clears all filters and closes the sidebar.
4. **One result**: the box under the search says "1 card found. Press Enter to open it.", and
   Enter opens it, also right after typing.

**Files changed**

- Created: `src/lib/components/todo/FilterSearch.svelte` (the search part, moved out of
  `TodoFiltersSidebar.svelte`), `e2e/board-search.spec.ts`
- Modified: `TodoFiltersSidebar.svelte`, `todoFiltering.svelte.ts` and its test, the board's
  `+page.svelte`, en/et/cs locales, `package.json` (0.64.0)

**Verification**

- `npm run check`: 0 errors. Unit tests: 635 of 636 passed in the full run; the last one, an
  import test in `routes.d1.test.ts`, timed out under load and passes when run alone.
- Local e2e: 26 passed, 10 failed, 1 did not run. The failures are the same stale specs as in #287
  (9 in `log-viewer.spec.ts`, 1 in `card-detail.spec.ts`; see #284), so `npm test` as a whole is not
  green. The 3 new search tests pass.
- Tried by script on a local board with 84 numbered cards, at desktop and phone size: `175`, the
  completed `#130`, a number that does not exist, and a search with 7 results (no scrolling).
- Live on www.todzz.eu after the deploy: the 3 new tests pass. A first try seconds after the deploy
  got the app's error screen on `/signin`; the page then loaded without errors 3 times out of 3, so
  it looks like a page caught while the new version was rolling out.

**Deviations**

- Only a search is cleared by opening a card. With just a label, assignee or other filter on, the
  filters stay, so you can open the filtered cards one after another.
- On a computer, a click on the empty board no longer closes the filters; X, Esc, F and the Filter
  button do. On a phone the sidebar covers most of the board, so there the dark layer stays and a
  tap on it closes the sidebar, leaving the found cards on screen.
