> Run with: Opus 5.5 / high

# uploading images

## Original Requirement

[NEVER REMOVE]

When I click on open card the touch image is then I'd like to have a functionality that I can paste it there. or click a button to select from my device

Also make control S to save and close the card if it's open.

_From Kanban card `d60952bf-4a62-45dd-9397-c7ffcc38d7b8`, moved to the agent list._

_GitHub issue #281 — end the commit subject with `(#281)`._

## Results

**Summary** — An open card now takes images three ways, and each one is stored right away
(no Save needed, so closing the card with Esc/X no longer drops them):

- **Paste**: Ctrl/Cmd+V anywhere in the open card attaches copied images or screenshots
  (only image files are taken from the clipboard, so a normal text paste still goes to the
  editor or comment box).
- **Button**: "Attach images" opens the device's file picker straight away (on a phone this
  offers the camera or gallery). It replaces the old link that first revealed a drop zone.
- **Drop**: dragging images onto the attachments section still works, and the section is
  highlighted while you drag.

While an image uploads, it shows a spinner over its preview. If an upload fails, the preview
is removed and the server's reason is shown (the upsell dialog still opens at the plan limit).
Deleting an image now hides it at once and puts it back if the delete fails. The delete
button is always visible on phones (on wider screens it shows on hover/focus).

**Ctrl/Cmd+S** in an open card now saves and closes it, the same as Ctrl/Cmd+Enter, and stops
the browser's own "Save page as" dialog. On a read-only card it just closes the card.

**Files changed**
- created `src/lib/components/card/uploadCardImage.ts`: filters files to images under 5 MB,
  picks image files out of a paste, and uploads to R2 then calls `createUpload`
- created `src/lib/components/card/CardImageViewer.svelte`: the full-screen zoom/pan viewer,
  moved out of the manager unchanged
- created `src/lib/components/card/__tests__/uploadCardImage.test.ts`
- modified `src/lib/components/card/CardImageManager.svelte` (383 → 167 lines): paste, button,
  immediate upload, one image grid
- modified `src/lib/components/todo/CardDetailView.svelte`: removed the upload-on-save block
- modified `src/routes/[lang]/[username]/[board]/CardModal.svelte`: Ctrl/Cmd+S shortcut
- modified `src/lib/locales/{en,et,cs}/common.json`: 4 new `card.*` keys
- modified `package.json` / `package-lock.json`: 0.57.0 → 0.58.0

**Verification**
- `npm run check`: 0 errors, 0 warnings
- Vitest server project: 64 files, 525 tests passed (6 of them new in `uploadCardImage.test.ts`)
- Vitest browser project: 12 files, 92 tests passed
- Svelte autofixer on `CardImageManager.svelte`: no issues
- Not tried by hand in a running app. That needs a local D1 copy and a signed-in session,
  so please paste a screenshot into a card on production once it deploys.
- Note for the runner: `npm ci` fails on `main` because `package-lock.json` is missing
  `picomatch@4.0.7`, and `--legacy-peer-deps` installs skip
  `@tiptap/extension-bubble-menu`/`-floating-menu`, which the browser tests need. Both
  problems were already on `main`; I left them as they are.

**Deviations** — Images now upload as soon as they are added instead of on Save (notes
already work this way), so a pasted image is never lost by closing the card. Because of
that, `card.card_and_images_updated` and `card.card_saved_upload_failed` are no longer used
by cards.
