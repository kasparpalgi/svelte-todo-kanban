> Run with: Opus 5.5 / medium

# Jumping

## Original Requirement

[NEVER REMOVE]

In browser, the herder is still jumping a little bied around anymore, but the dangerously skipped permissions is appearing in the bottom as a red. I don't know in every second or in every half a second, then it's just jumping up and down all the time.t. It looks pretty good and the words are not mess.. I closed it and then reopened that session and then it was not jumping up and down and then new something new appeared What the agent gave me and then it started jumping up and down again So basically if something new is coming in then it's jumping up and down

_From Kanban card `1caf8927-116b-4eea-a1d6-cc2ba514bc59`, moved to the agent list._

_GitHub issue #277 — end the commit subject with `(#277)`._

## Results

**Summary** — Nothing to build in ToDzz. "Herder" is **herdr**, and the view that jumps is the
browser terminal of the third-party relay app (`0cv/herdr-mobile-relay`). That app shows the
Claude Code session, and the red line at the bottom is Claude's "bypass permissions on" footer.
No code in this repo draws it. The card is a follow-up to klarity-claude-kit #41 (text
alignment), which you now say looks good. The machines run relay **0.25.1**
(`~/.local/share/herdr-mobile-relay/current`). Upstream is at 0.28.0.

What the relay code does (read at upstream HEAD `027fb19`, `frontend/src/components/TerminalView.svelte`):

- Every new screen frame from the pane triggers `renderFrame` → `resetVirtualRows`. The rows are
  laid out with *estimated* heights. If the view counted as "at the bottom", it sets
  `scrollTop = scrollHeight`. Afterwards a `ResizeObserver` (`observeVirtualRows` →
  `measureVirtualRows`) measures the real row heights and corrects the scroll.
- While Claude works, its spinner and timer redraw the screen every ~0.1–1 s, so a new frame
  arrives that often. Each frame runs estimate → pin → measure → correct again, and the bottom
  rows (the red footer) move up and down each time. When nothing new arrives, there are no
  frames and nothing moves. That matches what you saw after closing and reopening the session.
- The code's own comments describe the same fight between estimated and real row heights
  (`handleScroll`, "issue #11's missing bottom + flicker", fixed there for Safari). With
  Resize Session off, the view now *wraps* the 119-column lines to the window width
  (`'wrapped'` layout), so row heights vary more and the estimates are wrong more often.

This is a reading of the code, not reproduced: I did not open your relay app in a browser.

**What you need to do** (why BLOCKED)

1. Quick check: in the relay app, switch that agent from **Terminal** to **Conversation** view
   (per pane, or Settings → default agent view). Conversation does not redraw Claude's screen
   frames, so it should not jump. Or make the window wide enough for all 119 columns (or set a
   smaller interface size) so lines don't wrap, and see if the jumping stops.
2. Update the relay on the machines (0.25.1 → 0.28.0) and try again. The changelog has no
   entry for this exact bug, but the terminal view has changed a lot since 0.25.1.
3. If it still jumps, open an upstream issue at https://github.com/0cv/herdr-mobile-relay/issues
   (I did not post it). Draft:
   > **Terminal view bounces up and down on every frame while the agent is working (desktop browser).**
   > Claude Code pane, Resize Session off, desktop Chrome, the 119-column pane wrapped to the window.
   > While the agent works (spinner frames every <1 s), the bottom rows, such as Claude's
   > "bypass permissions" footer, jump up and down on each frame. When the agent is idle it is
   > still. It looks like `resetVirtualRows` pins with estimated row heights, then
   > `measureVirtualRows` corrects them, once per frame. Could row heights from the last frame be
   > kept when the row count doesn't change, or could the correction be skipped when pinned to the bottom?
4. Future herdr cards belong on the klarity-claude-kit board, where the earlier herdr work lives
   (007, 011, 034, 041).

**Files changed** — this file only, renamed to `-BLOCKED.md` with this Results section.

**Verification**

- [x] `grep -riE "xterm|dangerously|bypass" src`: ToDzz has no terminal view (the only match is the Terms page).
- [x] Read `klarity-claude-kit/doc/todo/041-textAlign-BLOCKED.md` and `011-herdrFlickering-BLOCKED.md` for context.
- [x] Read the relay's `TerminalView.svelte` (`renderFrame` path, `resetVirtualRows`, `observeVirtualRows`, `handleScroll`) and its CHANGELOG from 0.25.1 to Unreleased.
- [ ] Not reproduced in a browser.

**Deviations** — No code change, so no `package.json` version bump, and `npm run check`/`npm test` were not run.
