> Run with: Sonnet 5 / medium

# Local e2e: two stale specs, and `vite preview` does not start the page

## Original Requirement

[NEVER REMOVE]

Found while verifying #282, all older than it. `npm test` cannot go green until they are fixed.

1. `e2e/log-viewer.spec.ts` (9 tests) waits for `POST /api/data/getLogs`, which #279 removed:
   the log page now reads the tab's own memory. Rewrite the spec for that, or delete what no
   longer exists (paging through server logs).
2. `e2e/card-detail.spec.ts:44` expects the "Upload images by dragging" box that #281 replaced
   with the "Attach images" file picker.
3. Under `npm run preview` (the local e2e web server) the browser throws `Cannot read
properties of undefined (reading 'env')` and the page never hydrates, so every spec fails.
   The same build works under `wrangler dev`, with the real Worker and the Hub. Point
   `playwright.config.ts`'s `webServer` there. `wrangler dev` takes the production hostname from
   `routes` in `wrangler.jsonc`, so sign-in redirects to www.todzz.eu: #282 ran it on a copy of
   the config without `routes`, with `E2E_BASE_URL=http://localhost:8799`.
4. `npm run db:local` fails in a fresh checkout, because `.wrangler/` does not exist when the
   export is written: create it in `scripts/d1-local.mjs`.

_GitHub issue #284 — end the commit subject with `(#284)`._
