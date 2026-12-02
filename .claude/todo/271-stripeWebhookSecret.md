> Run with: Haiku 4.5 / low

# Configure Stripe's webhook for www.todzz.eu

## Original Requirement

[NEVER REMOVE]

Follow-up from #234 (D1 cut-over). The live checklist there had to include a "Stripe test
webhook", and it could not run: `POST https://www.todzz.eu/api/billing/webhook` answers
`503 {"error":"Webhook not configured"}`. `STRIPE_WEBHOOK_SECRET` is in neither the Mac's
`.env` nor the production Worker's secrets. That was already true before D1. Until it is set,
a paid checkout never reaches the app: the user's `plan` stays `free`. On 2026-12-02 no user
had a `stripe_customer_id`, so nobody has been hit yet.

The owner does steps 1 and 2. Only they can open the Stripe dashboard.

1. Stripe dashboard → Developers → Webhooks → *Add endpoint*:
   `https://www.todzz.eu/api/billing/webhook`, with the events the route handles:
   `checkout.session.completed`, `customer.subscription.created`,
   `customer.subscription.updated` and `customer.subscription.deleted`.
2. Copy its signing secret (`whsec_…`) into the Mac's `.env` as `STRIPE_WEBHOOK_SECRET`,
   then run `npx wrangler secret put STRIPE_WEBHOOK_SECRET`.
3. A runner then checks it: *Send test event* in Stripe (or `stripe trigger
   checkout.session.completed`) answers 200, not 503. Also check that an unsigned POST gets
   400 now, not 503.

_GitHub issue #270 — end the commit subject with `(#270)`._
