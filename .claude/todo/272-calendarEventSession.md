> Run with: Sonnet 5.5 / medium

# `/api/calendar-event` must take the user from the session, not the request body

## Original Requirement

[NEVER REMOVE]

Follow-up from #235 (parent #226). Original request: "Backend tables are not most logical maybe everywhere so it is not just a blind one to one Hasura -> Cloudfare. Anyway, want to drop now Hasura and move to Cloudfare D1 SQLight I hink was there free to host. So plan properly each section before just moving if it could be also improved. Each subtask must end with deploy and test that is still works the same way after deploy. Finally confirm that I can dow delete the Hasura from Hetzner."

**Security.** `src/routes/api/calendar-event/+server.ts` reads `userId` from the JSON body and
then uses that user's stored Google Calendar token. It never checks the session. Anyone who
knows a user id (board members see each other's) can create events in that person's Google
Calendar.

1. Take the user from `await locals.auth()` (`session.user.id`), as
   `src/routes/api/billing/checkout/+server.ts` does. No session → 401. Ignore any `userId`
   in the body.
2. `src/lib/components/todo/CardDetailView.svelte` (~line 288) can stop sending `userId`.
3. Update `src/routes/api/google-calendar/__tests__/calendar.d1.test.ts`: pass `locals.auth`,
   and add a test that a body `userId` for another user is not used (401 without a session).
4. Check the other `/api/*` routes for the same pattern (`userId` from body or query instead
   of the session) and fix any you find the same way.

**Done when:** deployed; a POST with another user's id and no session gets 401; adding a
due date to a card with Google Calendar connected still creates the event.

_GitHub issue #271 — end the commit subject with `(#271)`._
