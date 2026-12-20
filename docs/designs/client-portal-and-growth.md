# Payments that deliver, weekly AI newsletter and client portal

**Status:** Approved implementation direction, 2026-12-18  
**Owner:** Giancarlo  
**Company:** Red Oak Tech LLC  
**Repository:** `redoaktechllc/website`  
**Production:** `https://www.redoakllc.tech`

> **Change 2026-12-20 (D24):** the portal starts now, before the first live payment, on `feat/portal-foundation`. **Free accounts** replace "paying clients only": anyone can sign up by email link and use lessons marked `access='free'`; paid purchases unlock member lessons, intake and sign-offs. Purchases bind to an account through a confirmed email. Order: schema and RLS (done, `npm run test:db`), then #1 Astro upgrade, then #6 login. Where this note conflicts with §2, §5 or §7, this note wins.

## 1. Goal and owner direction

Make it possible to sell and reliably deliver AI coaching, then build the paid client experience around real customers.

The first milestone is a live payment followed by a welcome email and a booked first session.

### Priorities

1. Establish a test harness for the existing checkout and webhook.
2. Finish legal coverage and reliable one-time payment delivery.
3. Have the owner switch Stripe to live.
4. Publish a weekly AI newsletter from day one.
5. Start portal development after the first live payment is delivered.
6. Add subscription checkout once the portal can support subscribers.
7. Bring eligible earlier buyers into the portal.

### Business direction

- The free 20-minute AI Clarity Call is the main marketing conversion.
- The call builds trust and explains the recommended offer, intake and portal.
- The owner sends a personalized buy link after the call.
- Checkout collects the authoritative buyer email.
- Payment establishes the client's identity without a separate account-creation step.
- Only eligible paying clients receive portal accounts.
- Program and subscription clients complete intake before accessing lessons.
- The AI Journey roadmap is the main paid learning experience.
- The owner delivers coaching, recaps and scheduling support manually while the portal is being built.
- Track days accepting live payments from the owner's Stripe launch date.
- Maintain a weekly sales ledger in the company vault.
- Review further portal investment on 2027-02-24 against the three-paid-session threshold.

### Operating constraints

- Keep the existing website design locked.
- Reuse `src/styles/global.css`, `src/components/ui/`, Archivo, Inter and the red/black/white palette.
- Design for 390px first.
- Prices come exclusively from `02 Offers/Offer Ladder & Pricing.md`, mirrored in `src/lib/offers.ts`.
- Customer-facing copy requires an approved deck in `09 Agent Inbox/`.
- Mark unresolved copy `TODO(copy)`.
- Never invent proof, credentials, client results or launch dates.
- Stripe development and verification use test mode.
- The owner alone authorizes live payments and production changes.
- Payments, authentication, environment, legal and database changes require `feat/*` branches and owner approval.
- Claude Code owns application code and documentation.
- Hermes owns `.claude/` tooling. Send requested tooling changes through `09 Agent Inbox/`.
- Remove Will Ryan from the business-model documentation through a vault review note.
- Delete the unused `src/components/sections/About.astro` in a separate owner-approved commit.

## 2. Decisions

The owner approved the build order and weekly cadence. The product and implementation choices below are provisionally adopted.

| Decision | Choice | Why |
|---|---|---|
| Release order | Payments first | Start collecting revenue promptly |
| Portal start | After the first delivered live payment | Validate demand before investing |
| Framework | Ship one-time delivery on existing Astro, upgrade before portal work | Keep authentication behind the security upgrade |
| Portal route | `/portal` | Clear, consistent destination |
| Booking | Existing Cal.com embed and hidden paid events | Keep scheduling simple |
| Buy-link identity | Owner supplies `#email=` | Keep email out of HTTP URLs |
| Account creation | Server-controlled, tied to payment | Eliminate public registration |
| Transactional email | One provider for application mail and Supabase SMTP | Consistent deliverability |
| Buyer emails | Stripe receipt and one welcome email carrying the login link when available | Reduce inbox friction |
| Single session | $75 light path | Keep a one-hour purchase simple |
| Program access | Lifetime for eligible programs and released gifts | Preserve the program commitment |
| Intake | Required once for learning access, owner-waivable | Support personalized coaching |
| Session-one status | Owner-controlled toggle | Reflect whether the session actually happened |
| Roadmap | Four levels, Level 1 content at launch | Deliver a usable first curriculum |
| Gamification | Defer badges and streaks | Validate roadmap usage first |
| Recurring offer | `weekly-coaching` only | Match launch readiness |
| Billing | Stripe's hosted Customer Portal | Avoid custom billing infrastructure |
| Delivery ownership | One `orders` row per checkout | Centralize retries and stamps |
| Runtime configuration | `app_config` in one Supabase project | Keep access rules consistent |
| Payment exceptions | Dedicated `payment_exceptions` table | Preserve valid order constraints |
| Email shutdown | `PAYMENTS_EMAIL_ENABLED` | Stop sends and recover later |
| Newsletter | Weekly from day one | Establish a regular publishing rhythm |
| Design approval | HTML mockups, state screenshots and keyboard checks | Make approval reproducible |

## 3. Client journey

```text
Ad / video / search / weekly newsletter
                |
                v
     Free AI Clarity Call (/book)
                |
                v
     Owner explains the offer,
     intake and client experience
                |
                v
     Owner sends personalized buy link
     /ai/coaching#email=<encoded email>
                |
                v
     Buy form -> Stripe Checkout
                |
                +------------------------------+
                |                              |
                v                              v
     /checkout/success                 Signed Stripe webhook
     Server verifies session                    |
                |                              v
                |                       Record paid order
                |                              |
                |                    +---------+---------+
                |                    |         |         |
                |                    v         v         v
                |                 Welcome    Owner    Optional
                |                  email     alert    Kit tag
                |                    |
                v                    v
     Correct paid booking event or scheduling instructions
                |
                v
     Owner verifies payment before the session
                |
        +-------+----------------------+
        |                              |
        v                              v
  Portal closed                   Portal open
  Concierge delivery              Login link in welcome
  Later login backfill                   |
                                         v
                              /portal/auth/callback
                                         |
                   +---------------------+------------------+
                   |                     |                  |
                   v                     v                  v
            Single session         Program / Weekly     Gift buyer
            Account + booking      Required intake      Gift status
            Recap by email                |                  |
                                          v                  v
                                    AI Journey         Owner releases
                                    Level 1            recipient access
```

An audit purchase goes directly to audit scheduling and owner delivery.

## 4. Architecture

### Application structure

- Keep Astro's static output and `@astrojs/vercel`.
- Use `prerender = false` only for the server entry points below.
- Keep public marketing pages static.
- Use React islands for interactive portal surfaces.
- Load the browser Supabase client exclusively within `/portal`.
- Use the existing server Supabase client for privileged operations.
- Keep protected lesson bodies, video URLs and intake answers out of prerendered HTML.
- Use Postgres row-level security for browser data access.
- Reuse `src/lib/server/fulfill.ts` for payment delivery.
- Reuse `src/lib/checkout.ts` for pricing and checkout planning.
- Reuse `src/lib/education.ts` for curriculum titles, identifiers and ordering.
- Record the server entry points and authentication architecture in the vault Decision Log.

### Routes

| Route | Rendering | Purpose |
|---|---|---|
| `/book` | Static | Free Clarity Call |
| `/ai/coaching` | Static | Single-session and weekly offer forms |
| `/ai/jumpstart` | Static | Jumpstart purchase |
| `/ai/build-it` | Static | Build It purchase |
| `/ai/gift` | Static | Gift purchase |
| `/ai/business` | Static | Audit purchase |
| `/checkout/success` | Server | Verified payment status and next action |
| `/checkout/cancelled` | Static | Checkout recovery |
| `/portal` | Static shell | Journey and access state |
| `/portal/login` | Static shell | Request a login link |
| `/portal/auth/callback` | Static shell | Verify a login token |
| `/portal/welcome` | Static shell | Intake |
| `/portal/level/<n>/<lesson>` | Static shell | Protected lesson |
| `/portal/account` | Static shell | Service, orders, billing and profile |
| `/portal/admin` | Static shell | Owner administration |
| `/newsletter` | Static | Signup and weekly archive |
| `/newsletter/<slug>` | Static | Published issue |

### Server routes

| Method | Route | Responsibility |
|---|---|---|
| POST | `/api/checkout` | Validate the offer and create a Stripe Checkout Session |
| POST | `/api/stripe-webhook` | Verify Stripe events, record payments and deliver purchases |
| POST | `/api/admin` | Execute authenticated owner actions |
| GET | `/checkout/success` | Retrieve and verify the Checkout Session |

- Keep the existing GET redirect from `/api/checkout` to `/ai`.
- Use Stripe's no-code Customer Portal login link for billing management.
- Keep newsletter signup as a direct HTML form POST to Kit.
- Keep the existing `/book` embed and `book_confirmed` analytics.

### Security headers and browser boundaries

- Configure `vercel.json` for `/portal` and `/portal/(.*)`.
- Set `Referrer-Policy: no-referrer`.
- Set `Cache-Control: no-store`.
- Set a Content Security Policy restricted to self, the configured Supabase origin and required Vercel Analytics resources.
- Add `<meta name="referrer" content="no-referrer">` as a fallback.
- Set `noindex` on every portal page.
- Exclude the entire portal prefix from `src/pages/sitemap.xml.ts`.
- Send `Cache-Control: no-store` on the server-rendered success page.
- Prevent authentication tokens and email addresses from entering analytics or application logs.
- Install `window.webAnalyticsBeforeSend` before `<Analytics />` in `src/layouts/Base.astro`.
- Apply equivalent redaction before analytics loads in the portal layout.
- Strip `email`, `token_hash` and `type` from event URLs.
- Remove sensitive fragments and callback parameters with `history.replaceState`.

### Server error contract

- Reuse `missing()` and `requireSecrets()` in `src/lib/server/env.ts`.
- Report every missing required variable by name.
- Return safe RFC 9457 problem responses with a short error reference.
- Use stable API codes including `checkout_offer_closed` and `checkout_cross_site`.
- Log structured JSON using allowlisted fields only.
- Include `code`, `step`, `event_id`, `session_id`, `offer`, `retryable`, `fix` and `recovery`.
- Use stable `SCREAMING_SNAKE_CASE` diagnostic codes.
- Exclude raw payloads, complete error objects, customer data, login links, token hashes, authorization headers and keys.
- Show `Error ref <id>` in portal errors.
- Keep raw PostgREST and provider errors server-side.

### Framework upgrade

- Upgrade Astro 5 → 6 → 7 with matching adapters and integrations.
- Run build, check, payment fixtures and screenshot comparisons at each major.
- Preserve `neutralClientChunks` and verify `_astro/c.*.js` naming.
- Review the language-server override for compatibility.
- Record Node, framework, adapter and integration versions in the PR or commit.
- Record before-and-after fixture results and a preview function invocation, including the SSR success page.
- Require an audit result with no open Astro advisories before portal authentication ships.

## 5. Data model

### Migration strategy

Use additive SQL migrations under `supabase/migrations/`.

Ship the payment-critical subset with #3a. Complete the portal schema with #4 through the same migration list.

1. Extend `orders` with delivery claims, failure handling and payment-intent uniqueness.
2. Create `pending_refunds` and transactional payment/refund functions.
3. Create `payment_exceptions` and its recovery fields.
4. Create and seed the singleton `app_config`.
5. Add portal identity, gift and login-link fields to `orders`.
6. Create `profiles` and the `auth.users` insertion trigger.
7. Create `subscriptions` and lifecycle indexes.
8. Create `intake_responses`, `lessons`, `progress` and `level_signoffs`.
9. Add access functions, intake submission, grants and RLS policies.
10. Add Level 1 seed content and generate Supabase TypeScript types.
11. Supply down-SQL for the authenticated `orders` grant and policy.

Use `supabase db push` during approved deployments.

Set `auto_expose_new_tables` to `false` in `supabase/config.jsonc`.

Enable RLS on every application table. Revoke implicit public access and grant each role only the operations it needs.

### `orders`

One row per Checkout Session, including subscription checkouts.

| Columns | Definition |
|---|---|
| `id` | UUID primary key |
| `stripe_session_id` | Unique, required |
| `stripe_payment_intent` | Nullable, unique when present |
| `stripe_subscription`, `stripe_customer` | Stripe identifiers |
| `livemode` | Required Boolean |
| `offer` | Required offer slug |
| `price_kind` | `full`, `founding`, `installment` |
| `amount_total`, `currency` | Actual charged cents and currency |
| `status` | `paid`, `refunded`, `payment_failed` |
| `email`, `name`, `phone` | Checkout customer details |
| `user_id` | Buyer identity linked to `auth.users` |
| `gift_recipient_name`, `gift_recipient_email`, `gift_message` | Gift checkout fields |
| `gift_recipient_user_id` | Recipient identity established on release |
| `gift_released_at`, `gift_invited_at` | Owner release and completed recipient invitation |
| `gift_certificate_sent_at` | Owner-recorded certificate delivery |
| `welcome_email_at`, `owner_alerted_at`, `kit_tagged_at` | Successful delivery stamps |
| `invited_at` | Successful buyer login-link delivery |
| `payment_failed_email_at` | Successful failed-payment notification |
| `login_link_issued_at`, `login_link_expires_at` | Login-link issuance and expiry |
| `login_link_hash`, `login_link_payload` | Protected retry material |
| `<step>_started_at` | Lease timestamp for each external delivery step |
| `created_at` | Creation timestamp |

- Preserve the existing `lower(email)` and descending `created_at` indexes.
- Add indexes for `user_id`, recipient identity and subscription lookup.
- Add a unique partial index on non-null `stripe_payment_intent`.
- Grant authenticated clients read access to their own safe order fields.
- Match the authenticated UID first, with verified email fallback only before identity binding.
- Apply the configured live-mode filter.
- Permit owner reads through `is_owner()`.
- Restrict writes and login-link material to privileged server operations.
- Keep buyer order visibility separate from gift-recipient learning access.

### `pending_refunds`

- Columns: `payment_intent` primary key, `received_at`.
- Store refunds received before their corresponding order exists.
- Restrict all operations to the service role and payment functions.
- Consume matching records transactionally during order creation.

### `payment_exceptions`

- Columns: `stripe_session_id` unique, `reason`, `metadata jsonb`, `livemode`, `created_at`, `resolved_at`, `resolution`.
- Store only allowlisted metadata.
- Keep malformed paid sessions available for owner recovery.
- Use idempotent owner-alert delivery for each exception.
- Restrict direct access to privileged server operations.

### `app_config`

- Singleton row with `require_livemode boolean` and `members_open boolean`.
- Default both values to `false` locally and on preview.
- Set `require_livemode=true` for live production payments.
- Keep `members_open=false` until the approved portal opening.
- Allow controlled access through security-definer functions and the service role.
- Treat `members_open` as the runtime authority for invitations and portal access.
- Mirror its value into `PUBLIC_MEMBERS_OPEN` for static link visibility.
- Redeploy when changing the static mirror.

### `profiles`

- Columns: `id uuid` referencing `auth.users`, `email`, `display_name`, `role`, `session_one_held_at`.
- Roles: `client`, `owner`.
- Default new profiles to `client`.
- Create profiles through an `auth.users` insert trigger.
- Use `security definer set search_path = ''` and `on conflict do nothing`.
- Index `lower(email)`.
- Clients read their own profile and update only `display_name`.
- Prevent client changes to `role`, `email` and session-one status.
- Owners read all profiles.
- Set the owner role manually using documented SQL.

### `subscriptions`

- Columns: `id`, `user_id`, `email`, `stripe_customer_id`, `stripe_subscription_id`, `offer`, `livemode`.
- Lifecycle columns: `status`, `current_period_end`, `cancel_at_period_end`, `paid_through`, `updated_from_event_created`.
- Preserve available `utm_source`, `utm_medium`, `utm_campaign`, `utm_term` and `utm_content`.
- Make `stripe_subscription_id` unique.
- Index `user_id` and `lower(email)`.
- Preserve Stripe status spelling, including `active`, `trialing`, `past_due`, `canceled`, `unpaid`, `incomplete`, `incomplete_expired` and `paused`.
- Clients read their own eligible-mode rows.
- Owners read all applicable rows.
- Restrict lifecycle writes to the service role.
- Store all checkout delivery stamps on `orders`.

### `intake_responses`

- Columns: `user_id` primary key, `answers jsonb`, `version`, `submitted_at`, `intake_waived_at`.
- Maintain one response per user.
- Clients read their own response.
- Clients insert and update their own draft answers while submission and waiver timestamps are null.
- Protect submission and waiver timestamps against direct client writes.
- Make completed responses read-only to clients.
- Owners read all responses and can waive intake through the admin endpoint.

### `lessons`

- Columns: `slug` primary key, `level`, `title`, `body`, `video_url`, `order`, homework checklist data.
- Match lesson slugs to topic IDs in `src/lib/education.ts`.
- Seed Level 1 from `supabase/seed/lessons_level1.sql`.
- Generate lesson content from the approved copy deck.
- Keep placeholder content marked `TODO(copy)` until approved.
- Require active member access and submitted or waived intake for client reads.
- Restrict content writes to privileged operations.

### `progress`

- Columns: `user_id`, `lesson_slug`, `item`, `completed_at`.
- Unique key on `(user_id, lesson_slug, item)`.
- Index `progress(user_id)`.
- Clients read and maintain their own permitted checklist progress.
- Require applicable lesson access for progress writes.
- Owners read all progress.

### `level_signoffs`

- Columns: `user_id`, `level`, `signed_by`, `signed_at`.
- Unique key on `(user_id, level)`.
- Clients read their own sign-offs.
- Owners read all sign-offs.
- Perform sign-off and undo through authorized admin operations.

### Database functions and access rules

| Function | Responsibility |
|---|---|
| `is_owner()` | Check the authenticated user's protected profile role |
| `has_member_access(at timestamptz default now())` | Calculate learning entitlement at a supplied time |
| `submit_intake(answers)` | Validate and finalize the caller's intake |
| `record_paid_order(...)` | Serialize order creation and pending-refund consumption |
| `record_refund(...)` | Serialize refund updates and pending-refund registration |
| Profile insertion trigger | Create a protected client profile from `auth.users` |

- Use `auth.uid()` for entitlement checks, owner joins and personal data policies.
- Limit email matching to verified identities before initial binding.
- Require released gift entitlement to belong to the recipient.
- Exclude refunded and failed purchases from entitlement.
- Grant lifetime access for paid `jumpstart`, `build-it` and released recipient gifts.
- Grant weekly access according to the paid-through rules in Section 6.
- Require the appropriate runtime configuration and payment mode.
- Keep intake enforcement in the lesson read policy.
- Validate required intake keys and cap each answer at 500 characters.
- Restrict privileged payment functions to the service role.
- Document and test every role × table × function grant.

## 6. Payments and delivery

### Offer policies

| Offer ID | Checkout | Delivery | Portal |
|---|---|---|---|
| `coaching-session` | One-time, $75 | Welcome, 60-minute booking, emailed recap | Account only |
| `weekly-coaching` | Monthly, $260 | Welcome, subscriber booking, four sessions per billing month | Intake and roadmap |
| `jumpstart` | One-time | Welcome and Jumpstart booking | Lifetime |
| `build-it` | One-time | Welcome and appropriate program booking | Lifetime |
| `gift` | One-time | Buyer welcome and owner-issued certificate | Buyer account, recipient lifetime after release |
| `audit` | One-time | Welcome, owner alert and audit booking | None |

- `audit` is currently `start: "buy"` in `src/lib/offers.ts`. Verify this remains true before #3a ships.
- Keep `weekly-coaching` call-first until #3b is ready.
- Keep `circle` and `cohort` waitlist-only.
- Keep `sprint-starter`, `sprint-pro`, `partner`, `partner-pro` and `teams` call-first.
- Keep online installments disabled.
- Give every purchasable offer an explicit delivery policy and fixture.

### Checkout

- Use a shared eligibility function for buy forms and `/api/checkout`.
- Apply it to both forms on `/ai/coaching`.
- Require an enabled offer, current pricing, approved accurate copy and configured delivery.
- Keep an offer unavailable while its page promises undelivered features.
- Request approved corrections for Weekly Coaching's My Playbook and Levels 2–4 promises.
- Request approved corrections for Build It With AI's Levels 3–4 portal promises.
- Publish corrections before activating the affected purchase buttons.

### Email prefill

- Use `/ai/coaching#email=<encoded email>` and the equivalent offer-page URLs.
- Read the fragment in a small inline script.
- Populate the hidden `email` field on every applicable buy form.
- Clear the fragment with `history.replaceState` before analytics starts.
- Show “Paying as E · Use a different email” above the buy button.
- Clear the field and displayed identity when the buyer chooses another email.
- Keep the plain HTML POST functional with JavaScript disabled.
- Accept valid email addresses up to 254 characters in `/api/checkout`.
- Ignore invalid prefill values and allow Stripe to collect the address.
- Pass valid values as `customer_email`.
- Use the completed Checkout Session's customer details as the purchase identity.

### Checkout Session creation

- Preserve the existing Origin allowlist and trusted production return origins.
- Validate the submitted offer and `price_kind` with `planCheckout`.
- Calculate amounts server-side using `src/lib/offers.ts`.
- Reject stale price kinds and show a refreshed-price message.
- Preserve `productIdFor()` and stable Stripe Product IDs.
- Set `metadata.site="redoakllc.tech"`, `division="ai"`, `offer` and `price_kind`.
- Keep required terms acceptance, refund-policy links and phone collection.
- Disable promotional codes.
- Preserve gift fields `recipient_name`, `recipient_email` and `gift_message`.
- Use `mode: "payment"` with `customer_creation` and `payment_intent_data` for one-time purchases.
- Use `mode: "subscription"` with monthly recurring price data for Weekly Coaching.
- Put recurring metadata in `subscription_data.metadata`.
- Omit `customer_creation` and `payment_intent_data` in subscription mode.
- Return a 303 redirect to Stripe.
- Use `/checkout/success?session_id={CHECKOUT_SESSION_ID}` and `/checkout/cancelled?offer=<slug>`.

### Founding pricing

- Apply `foundingOpen` and the 2027-01-31 cutoff.
- Close founding pricing when the ten available spots are filled.
- Require owner approval for price changes.
- Redeploy whenever `foundingOpen` changes.
- Schedule a production redeploy for 2027-02-01.
- Verify that static prices and server checkout agree at the boundary.

### Webhook events

| Event | Handling |
|---|---|
| `checkout.session.completed` | Deliver a confirmed paid purchase or wait for delayed settlement |
| `checkout.session.async_payment_succeeded` | Record and deliver the settled purchase |
| `checkout.session.async_payment_failed` | Record `payment_failed`, notify buyer and owner |
| `charge.refunded` | Process full refunds and related subscription cancellation |
| `invoice.paid` | Advance paid-through access and refresh lifecycle state |
| `invoice.payment_failed` | Refresh failed-renewal state without advancing paid access |
| `customer.subscription.updated` | Refresh status, cancellation, resume and period information |
| `customer.subscription.deleted` | Record termination and recalculate access |

- Construct the Stripe client before entering signature verification.
- Verify the signature against the raw request body.
- Return 400 for a bad signature and 500 for configuration or retryable processing failures.
- Ignore clearly foreign-site events.
- Validate the expected live mode.
- Treat malformed paid sessions intended for this site as payment exceptions.
- Wait when a completed session is still unpaid.
- Preserve the existing handling of legitimate `no_payment_required` sessions where an eligible checkout permits it.
- Make every event safe to replay.

### Delivery ownership and claims

- Create exactly one `orders` row for each valid checkout.
- Use `stripe_session_id` as the checkout idempotency key.
- Run first-purchase delivery only from confirmed Checkout Session events.
- Keep lifecycle events free of first-purchase sends.
- Implement each external step as claim → execute → stamp.
- Obtain claims through conditional database updates.
- Recheck `status='paid'` before claiming paid delivery work.
- Skip a step with a completed stamp.
- Return 500 for a busy, unstamped claim younger than five minutes.
- Reclaim expired, unstamped leases after five minutes.
- Set the webhook function `maxDuration` to 60 seconds.
- Apply a six-second timeout to each external call.
- Run independent steps with `Promise.allSettled`.
- Attempt all independent work before reporting failures.
- Use provider idempotency keys based on `orders.id:<step>`.
- Stamp successful work immediately.
- Preserve completed steps when another step fails.
- Return 500 on unfinished retryable work so Stripe retries.

### Delivery steps

| Step | Action | Completion stamp |
|---|---|---|
| Welcome | Send offer-specific welcome and next action | `welcome_email_at` |
| Buyer access | Establish identity and deliver the login link | `invited_at` |
| Owner alert | Send purchase details and required owner action | `owner_alerted_at` |
| Kit | Apply the configured client tag | `kit_tagged_at` |
| Gift release | Send the owner-authorized recipient invitation | `gift_invited_at` |
| Failed payment | Send recovery instructions to the buyer | `payment_failed_email_at` |

- Treat the welcome and its included buyer login link as one email operation.
- Stamp both applicable results after successful delivery.
- While the portal is closed, send the welcome and leave `invited_at` null.
- Skip ineligible portal actions deliberately.
- Log deliberate skips as `skipped_by_policy`.
- Leave skipped steps unstamped.
- Keep Kit tagging optional.
- Treat missing required email or owner-alert configuration as an error.
- Require the Stripe webhook secret and delivery configuration in `checkoutEnabled`.
- Prevent new sales when required delivery infrastructure is unavailable.
- When `PAYMENTS_EMAIL_ENABLED=false`, suppress sends and retain recovery eligibility.

### Login-link idempotency

- Use Supabase admin `generateLink` for paid-client onboarding.
- Create the eligible account or generate a login link for an existing account.
- Bind `user_id` on the applicable order and subscription at issuance.
- Store protected link retry material, issuance time and expiry before sending.
- Use `orders.id:welcome:<link_issued_at>` for a welcome containing a login link.
- Reuse the same stored payload and idempotency key for retries within one hour.
- Generate a fresh link and key after expiry.
- Always generate a fresh link for an explicit owner resend.
- Keep previously completed welcome messages out of the invitation backfill.

### Refunds

- Preserve partial refunds as paid orders.
- Serialize full-refund processing and checkout creation on `stripe_payment_intent`.
- Perform the order insert and matching pending-refund check in `record_paid_order`.
- Have `onChargeRefunded` call the transactional refund function and inspect affected rows.
- When no order exists, store the pending refund and alert the owner.
- When checkout arrives later, create the order in its refunded state.
- Prevent all further paid delivery claims on a refunded order.
- Remove entitlement from the refunded purchase.
- For a subscription refund, resolve `charge.invoice` to the corresponding subscription.
- Cancel the subscription immediately through Stripe.
- Handle both first-invoice and renewal refunds.
- Preserve independently earned lifetime access from other valid purchases.

### Payment exceptions and failed payments

- Catch missing or malformed metadata, unknown offers and missing customer email.
- Upsert one exception per affected Stripe Session.
- Store an actionable reason and safe metadata.
- Alert the owner before returning 200.
- Retry if exception persistence or required alert delivery fails.
- Recover through `scripts/payments/resolve-exception.ts`.
- Accept `--session <id> --offer <slug> --kind <full|founding|installment>`.
- Verify the Stripe payment, create the valid order, run normal delivery and record the resolution.
- Keep resolution safe to repeat.
- Store asynchronous payment failures as `orders.status='payment_failed'`.
- Send one idempotent “Your payment didn't go through” email with the offer link.
- Alert the owner and grant no access.

### Subscriptions

- Support `weekly-coaching` only.
- Check `metadata.site`, `productIdFor(offer)`, supported recurring offer and payment mode on every lifecycle event.
- Retrieve the current subscription through `stripe.subscriptions.retrieve`.
- Upsert by `stripe_subscription_id`.
- Skip stale lifecycle writes when `updated_from_event_created` is newer.
- Preserve the latest valid `paid_through` across reversed or concurrent invoice events.
- Advance `paid_through` only from paid invoices.
- Keep `current_period_end` for billing display and cancellation management.
- Grant active and eligible trialing access through the paid entitlement.
- Allow `past_due` access through `paid_through + 7 days`.
- End grace when the subscription reaches a terminal status.
- Preserve access during scheduled cancellation through the paid period.
- Support resume when `cancel_at_period_end` becomes false.
- End access after the applicable paid period or immediate refund cancellation.
- Keep `unpaid`, `incomplete`, `incomplete_expired` and `paused` from granting new learning access.
- Configure Customer Portal cancellation at period end.
- Require the owner to maintain a four-session billing-month ledger with no rollover.
- Configure subscriber booking limits per period.
- Publish the owner-approved subscriber capacity on `/ai/coaching`.

### Success page

Implement `src/pages/checkout/success.astro` as a server-rendered route.

Retrieve the session from `session_id` and validate site metadata, payment mode and payment status.

| State | Display and action |
|---|---|
| Paid | Correct offer-specific paid booking button |
| Processing | “Your payment is processing. We'll email you when it clears. Please don't pay again.” |
| Unpaid, expired, missing or invalid | “We couldn't confirm a payment”, support email and offer recovery link |
| Paid gift | “Gift purchased. Giancarlo will email your certificate within 1 business day.” |
| Paid offer without an event | “Giancarlo will email you within 1 business day to schedule”, plus support email |

- Show booking actions only for confirmed eligible payments.
- Keep the customer's name and email out of the response.
- Define paid scheduling destinations in `src/lib/offers.ts`.
- Give Jumpstart and the single coaching session distinct booking events.
- Keep paid Cal.com events hidden.
- Route missing-event purchases to personal scheduling assistance.
- During concierge delivery, explain that session one starts the service and portal access follows by email.
- Leave the portal opening date `TODO(copy)` until confirmed.

### Emails and manual delivery

- Choose a transactional provider through the Vercel Marketplace.
- Configure the same provider as Supabase Auth custom SMTP.
- Send from `mail.redoakllc.tech`, preserving the existing Proton SPF setup.
- Verify SPF, DKIM and DMARC before launch.
- Test delivery to Gmail, Outlook and iCloud.
- Verify a login email reaches a non-team address.
- Enable Stripe receipts.
- Send the welcome from “Giancarlo at Red Oak”.
- Include the offer name in the subject, a purchase summary and the matching next action.
- Include the login link when portal access is open and applicable.
- Request approved subject lines and email bodies in the copy deck.
- Include a secure resend path in the owner alert.
- For gifts, tell the owner to issue the certificate and wait for the buyer's release request.
- Alert the owner when the recipient email is missing.
- Verify a paid, unrefunded order before every paid session.
- Cancel bookings without a matching valid purchase.

## 7. Portal

### Shell

- Create `src/layouts/Portal.astro`.
- Use the existing logo, design tokens, typography and components.
- Show Journey, Account and Log out as text links.
- Show Admin only to the owner.
- Fit the logo and links in one top bar at 390px.
- Omit the marketing navigation, CallBar, marketing footer and hamburger menu.
- Include a support `mailto:` in the footer.
- Show “Member access opens soon” when portal access is closed.
- Hide public portal links while `membersOpen=false`.

### Authentication

- Disable public signup in Supabase.
- Enable Secure email change.
- Keep email changes owner-managed.
- Set explicit OTP rate limits.
- Use `signInWithOtp` with `shouldCreateUser: false`.
- Use custom email templates under `supabase/templates/`.
- Build callback links with `token_hash={{ .TokenHash }}` and `type=email` or `type=invite`.
- Verify links in the browser with `supabase.auth.verifyOtp({ token_hash, type })`.
- Support links opened in a different browser.
- Allowlist the www and apex production callbacks, the project preview wildcard and `http://localhost:4321/portal/auth/callback`.
- Return users to the requested safe portal path after verification.
- Default to `/portal`.

### Login and callback states

| State | Behavior |
|---|---|
| Sending | Disabled “Sending…” button |
| Sent or unknown email | Same neutral confirmation, sender information and spam-folder guidance |
| Resend | Visible 60-second countdown and “Use a different email” |
| Verifying | “Signing you in…” |
| Expired or reused token | “That link expired”, available email prefill and Resend |
| Different active account | Confirm “You're signed in as A. Continue as B?” before switching |
| Network failure | Try again with a safe error reference |

- Map `otp_expired` and `user_not_found` to the appropriate safe states.
- Prevent unknown login attempts from creating users.
- Remove callback tokens from the URL before analytics starts.

### Home and access states

Implement a pure, table-tested `portalState()` function. React islands render its result.

Show the status line with name, plan and next step, then one primary action, then the roadmap.

Choose the first applicable primary action.

1. `past_due` → “Update card”.
2. Required intake outstanding → “Start intake”.
3. Session one outstanding → “Book session one”.
4. Level 1 completed → “Book a session to go over Level 1”.
5. Otherwise → “Continue: <lesson title>”.

Keep booking available as a secondary text link on home and account.

| State | Behavior |
|---|---|
| Checking access | Status skeleton and three roadmap rows |
| Lookup failure | “We couldn't load your account” and Try again |
| No eligible plan | Clear account status and available next action |
| `past_due` within grace | Payment-failed banner, billing link and continued roadmap access |
| Cancellation scheduled | “Access until <date> · Resume” |
| Ended without lifetime access | Renewal block linking to `/ai/coaching` |
| Ended with lifetime access | Roadmap and quiet coaching-renewal line |
| Refunded | Refund shown on account, affected access removed |
| Gift buyer only | Account with certificate sent, invite pending or recipient joined status |
| Unreleased gift recipient | Neutral login response unless independently eligible |
| Single-session buyer | Account, booking and quiet `/ai/coaching` link |

The $75 path skips intake, roadmap previews and upgrade cards. The owner emails the recap.

### Intake

- Gate learning access for eligible program, released gift recipient and subscription clients.
- Route unfinished clients to `/portal/welcome`.
- Keep Account and Manage billing accessible throughout intake.
- Use at most eight approved questions covering goals, role, AI use, tools, confidence and available time.
- Show a Level 1 teaser and “About 2 minutes” on the introduction.
- Present one question per screen using RadioGroup, Checkbox and Textarea.
- Mark required questions and provide Skip for optional questions.
- Show progress text such as “3 of 8” alongside a progress bar.
- At 390px, keep Next at the bottom and Back as a text link.
- Let Enter advance outside textareas.
- Autosave each Next action.
- Announce “Saved” or “Couldn't save, retrying” through a polite live region.
- Resume at the first unanswered question.
- Show all answers with Edit links before final submission.
- Preserve answers and offer Retry after submission failure.
- Finalize through `submit_intake(answers)`.
- Show “Your path starts at <lesson>” and continue to the roadmap.
- Allow the owner to waive intake through `intake_waived_at`.

### Roadmap

- Read the same four levels and 20 topic definitions as `/education`.
- Use one ordered list at every width and `aria-current="step"`.
- Show “You are here” on the current lesson.
- Use a vertical path on phones.
- At 1440px, show four level summaries in one row with the selected level's lessons below.
- Display completed-item counts and progress per level.
- Publish Level 1 lessons and show outlines for future levels.

| State | Visual and text treatment |
|---|---|
| Coming later | Dashed outline, noninteractive |
| Locked | Outline and explicit label |
| Available | Actionable lesson |
| In progress | Half ring and progress count |
| Done | Ink fill and check |
| Waiting for Giancarlo | Explicit sign-off status |
| Signed off | `--brand` fill, Giancarlo's name and date |

### Lesson

- Show a back-to-roadmap link, title, accessible video, lesson body and homework checklist.
- Require captions or a transcript for every video.
- Use `.article-prose` for the body.
- Place the checklist at the bottom in normal document flow.
- Save each checked or unchecked item immediately.
- Restore the previous state and announce “Couldn't save” after a failed write.
- Derive completion from the checklist.
- Show “Lesson done · Next: <lesson>” on the final tick.
- Animate node completion over 200ms and use a static transition under reduced motion.
- Provide previous and next lesson links.

### Account

Display sections in this order.

1. Active service and next action.
2. Renewal or end dates and Manage billing.
3. “Ask Giancarlo for your session balance” where applicable.
4. Order history, including refunds and an empty state.
5. Profile with editable display name and protected email.

### Owner administration

- Protect `/portal/admin` through `is_owner()`.
- Show a 404-style state to unauthorized visitors.
- Show a client list with name, email, offer and last activity.
- Prioritize pending gift invitations, sign-offs, unfinished intake and payment failures.
- Sort remaining clients by recent activity.
- Provide an empty state.
- Open client details with intake, progress and actions stacked at 390px.
- Confirm sign-off in a dialog naming the client and level.
- Timestamp sign-offs and allow owner undo.
- Show inline success or failure for login-link resends.
- Provide a “Session one held” toggle that controls the home action.
- Permit gift release only following the buyer's request.
- Permit intake waiver for clients who need assistance.

`POST /api/admin` supports `resend_link`, `release_gift`, `waive_intake`, `signoff`, `undo_signoff` and `session_one_held`.

- Verify the Supabase JWT server-side.
- Check `profiles.role='owner'` through the service role.
- Apply the checkout Origin check.
- Return 401 without authentication and 403 for unauthorized clients.
- Limit login resends to three per client per hour.

### Accessibility floor

- Use targets at least 44px tall through `lg`, `xl` or `h-11`.
- Preserve visible focus indicators.
- Use `--brand-300` only on char or oxblood.
- Use ink for body-size text on sand.
- Announce validation and save feedback through live regions.
- Support keyboard-only login, intake, lessons, billing and sign-off.
- Check 320, 390, 768 and 1440px.
- Respect reduced-motion preferences.

### Design lock and approval

Only the following changes to existing pages are permitted.

- Footer newsletter signup.
- Footer “Client login” text link while membership is open.
- Conditional checkout email identity line.
- Verified checkout success states.
- Owner-approved offer-copy corrections.

Before #8a, build free HTML mockups under `src/pages/_drafts/` on a `feat/*` branch.

Obtain owner approval for home, intake, lesson and account at 390 and 1440px.

Use approved mockups, state screenshots and keyboard checks as the design acceptance gate. Reviewer scores are advisory.

## 8. Newsletter

### Publishing workflow

- Publish one AI newsletter issue each week from day one.
- StarNet drafts each issue into `09 Agent Inbox/`.
- The owner approves the issue.
- Claude publishes the approved Markdown.
- The owner distributes the same approved text through Kit.
- Use real audience problems and approved examples.
- Keep research and drafting automation outside this release.

### Website implementation

- Use `Base.astro`, `PageHero`, existing typography and `.article-prose`.
- Create `/newsletter` with a signup form and newest-first archive.
- Show date, title and a one-line summary per issue.
- Create `/newsletter/<slug>` with the issue date, archive link and one closing signup block.
- Keep article width near 68ch.
- Add `pubDate` to the content schema in `src/content.config.ts`.
- Include canonical URLs, OG images and Article JSON-LD.
- Include every published issue in `src/pages/sitemap.xml.ts`.
- Retire `src/pages/_insights/` and the three Build-era articles.
- Redirect retired insights URLs to `/newsletter` through `vercel.json`.

### Signup

- Use a plain HTML `<form method="post">` targeting Kit's form endpoint.
- Provide signup on the newsletter archive, issue pages and marketing footer.
- Include the signup destination in appropriate owner-approved follow-up messages.
- Keep Kit JavaScript off the site.
- Redirect successful submissions to `/newsletter?subscribed=1`.
- Show “Check your inbox to confirm”.
- Verify double opt-in and preserve the homepage mobile Lighthouse target of 90 or higher.

## 9. Env inventory

Existing variable names are retained. New integration names below are the proposed implementation contract pending provider setup.

| Name | Visibility | Environments |
|---|---|---|
| `STRIPE_SECRET_KEY` | Server | Development and Preview test keys, Production live key after owner activation |
| `STRIPE_WEBHOOK_SECRET` | Server | Development CLI secret, Preview test endpoint, Production live endpoint |
| `SUPABASE_URL` | Server | Development, Preview, Production |
| `SUPABASE_SECRET_KEY` | Server | Development, Preview, Production |
| `VERCEL_ENV` | Server, platform-provided | Development, Preview, Production |
| `PAYMENTS_EMAIL_ENABLED` | Server | Development, Preview, Production |
| `EMAIL_PROVIDER_API_KEY` | Server | Stub locally, configured Preview and Production |
| `EMAIL_FROM` | Server | Development, Preview, Production |
| `OWNER_ALERT_EMAIL` | Server | Development test destination, Preview test destination, Production owner |
| `KIT_API_KEY` | Server | Optional Preview and Production tagging |
| `PUBLIC_SUPABASE_URL` | PUBLIC | Development, Preview, Production portal builds |
| `PUBLIC_SUPABASE_ANON_KEY` | PUBLIC | Development, Preview, Production portal builds |
| `PUBLIC_MEMBERS_OPEN` | PUBLIC | All builds, initially false |
| `PUBLIC_STRIPE_CUSTOMER_PORTAL_URL` | PUBLIC | Development and Preview test portal, Production live portal |
| `PUBLIC_KIT_FORM_URL` | PUBLIC | Development, Preview and Production newsletter forms |

- Keep all secret values in Vercel's environment management.
- Use stub credentials and local service configuration for offline tests.
- Keep local environment exports git-ignored and restricted to required variables.
- Never expose service-role or provider credentials through `PUBLIC_` variables.
- Configure SMTP credentials inside Supabase Auth through the approved provider.
- Store offer-specific scheduling URLs in `src/lib/offers.ts`.
- Store runtime membership and payment-mode controls in `app_config`.
- Make `PUBLIC_MEMBERS_OPEN` override the `site.ts` build-time default.
- Validate runtime and build-time membership settings before backfill.
- Require explicit environment selection and a matching project reference for production scripts.

## 10. Issue table in build order

Effort is estimated in development days. Owner setup and approval time are separate.

| ID | Title | Effort | Ships via | Depends | Done when |
|---|---|---:|---|---|---|
| #2 | Test harness and CI (Vitest part done 2026-12-18, a904464; CI and test:db remain) | 0.5d | `main`, Hermes handoff for ship tooling | Existing checkout | Fresh clone passes offline fixtures in under five minutes |
| #9 | Legal coverage | 0.5d | `feat/*` + owner OK | Approved legal copy | Privacy, terms and refunds cover the planned services |
| #3a | Reliable one-time payment delivery | 1d | `feat/*` + owner OK | #2, #9, provider and DNS | Test purchases deliver once, refund and exception recovery pass |
| Go-live | Activate live one-time payments | Owner milestone | Owner only | #3a, #9 acceptance | Live checkout works and the first paid client receives delivery |
| #10 | Weekly newsletter | 1d | Branch + approved copy | Kit account and form | Archive, first issue, signup, redirects and sitemap pass |
| #1 | Astro upgrade | 2d | `feat/portal-foundation` + owner OK | First delivered live payment, #2 | Astro 7, adapter, fixtures, audit and visual checks pass |
| #4 | Portal database, grants and RLS | 1d | `feat/portal-foundation` + owner OK | #1, #2, payment migrations | Complete schema, functions and real-role tests pass |
| #6 | Authentication and account | 1.5d | `feat/*` + owner OK | #4 | Secure login, account, billing and access states work |
| #7 | Intake gate | 1d | Branch, owner OK for protected changes | #6 | Draft, resume, submit, waiver and lesson enforcement pass |
| #8a | Roadmap, Level 1 and owner admin | 2.5d | Branch, owner OK for admin/auth | #6, #7, approved mockups | Checklist, sign-off, admin actions and responsive states work |
| #3b | Weekly subscriptions and paid onboarding | 1.5d | `feat/*` + owner OK | #3a, #4, #6, #7, #8a | Weekly checkout, lifecycle, access and integrated welcome pass |
| #11 | Open portal and backfill | 0.25d | `feat/*` + owner OK, owner execution | #3b, #6, approved opening | Eligible earlier buyers receive one login link each |

- Land the test harness early enough to protect #3a.
- Carry it into `feat/portal-foundation` for the combined upgrade and database review.
- Start email-provider and DNS preparation immediately.
- Keep weekly publishing independent of portal readiness.
- Include payment-critical migrations in #3a.
- Include the complete migration inventory and grants review in #4.
- Submit the Hermes tooling request through `09 Agent Inbox/`.
- Require owner approval before opening each protected production capability.

## 11. Acceptance matrix

Record **Pass** or **Fail** for each check at its corresponding release gate.

| # | Issue | Pass condition | Result |
|---:|---|---|---|
| 1 | #2 | `nvm use`, `npm ci`, `npm test` succeed from a fresh clone in under five minutes | Pending |
| 2 | #2 | `npm test` runs without credentials or network access | Pending |
| 3 | #2 | Signed fixtures exercise the actual webhook handler with stubbed delivery | Pending |
| 4 | #2 | CI runs unit tests on push and database tests on `feat/*` | Pending |
| 5 | #9 | Approved privacy, terms and refunds cover accounts, intake, progress and recurring billing | Pending |
| 6 | #3a | Valid `#email=` prefills checkout and clears before analytics | Pending |
| 7 | #3a | Invalid or absent email and JavaScript-disabled purchases still work | Pending |
| 8 | #3a | Both coaching forms and the server enforce shared eligibility | Pending |
| 9 | #3a | Cross-site checkout and stale `price_kind` submissions are rejected safely | Pending |
| 10 | #3a | Every enabled one-time offer completes a Stripe test purchase | Pending |
| 11 | #3a | A paid order stamps `welcome_email_at` and `owner_alerted_at` exactly once | Pending |
| 12 | #3a | Duplicate and concurrent events produce one order and one send per step | Pending |
| 13 | #3a | Busy claims return 500 and expired claims recover | Pending |
| 14 | #3a | Provider timeout and post-send database failure recover without duplicate messages | Pending |
| 15 | #3a | Missing configuration blocks checkout and returns retryable webhook errors | Pending |
| 16 | #3a | Disabled email sends remain unstamped and recover through replay | Pending |
| 17 | #3a | Refund-before-checkout, refund-after-checkout and interleaved refund tests pass | Pending |
| 18 | #3a | Invalid metadata, unknown offer and missing email produce recoverable exceptions | Pending |
| 19 | #3a | Async failure records `payment_failed` and sends one recovery email and owner alert | Pending |
| 20 | #3a | Every success-page state has the correct action and privacy headers | Pending |
| 21 | #3a | Jumpstart and coaching-session direct clients to different paid events | Pending |
| 22 | #3a | Gift purchase alerts the owner without automatically contacting the recipient | Pending |
| 23 | #3a | Audit delivery provides scheduling and creates no portal entitlement | Pending |
| 24 | #3a | SPF, DKIM, DMARC and Gmail, Outlook and iCloud seed checks pass | Pending |
| 25 | #3a | A non-team inbox receives a working authentication email | Pending |
| 26 | #3a | Founding cutoff and manual closure preserve displayed and charged price agreement | Pending |
| 27 | Go-live | Owner activates live payments after successful test-mode verification | Pending |
| 28 | Go-live | First live payment receives a welcome email and booked first session within 24 hours | Pending |
| 29 | Go-live | Owner records weekly calls booked, attended, offers made and paid sales | Pending |
| 30 | Go-live | The 2027-02-24 review records the decision on additional portal investment | Pending |
| 31 | #10 | Newsletter archive and first issue publish with correct metadata and sitemap entries | Pending |
| 32 | #10 | Kit signup confirms successfully and retired insights URLs redirect | Pending |
| 33 | #10 | Homepage mobile Lighthouse stays at least 90 | Pending |
| 34 | #1 | `npm run build`, `npm run check` and `npm test` exit 0 | Pending |
| 35 | #1 | No Astro advisory remains and client chunks retain neutral names | Pending |
| 36 | #1 | Payment fixtures and preview SSR invocation pass through both upgrades | Pending |
| 37 | #4 | Cross-user reads and writes fail across all protected tables | Pending |
| 38 | #4 | Clients cannot escalate roles, change protected identity or forge intake completion | Pending |
| 39 | #4 | Sandbox-only purchases grant no live access | Pending |
| 40 | #4 | Lifetime, gift release, refund and subscription entitlement boundaries pass | Pending |
| 41 | #4 | Lesson reads require entitlement and completed or waived intake | Pending |
| 42 | #6 | Unknown login email produces neutral feedback and creates no account | Pending |
| 43 | #6 | Valid, expired, reused and cross-account callback states behave correctly | Pending |
| 44 | #6 | Analytics and logs contain no synthetic email or authentication token | Pending |
| 45 | #6 | Single-session and gift-only buyers see their correct account-only experience | Pending |
| 46 | #6 | Public pages load no Supabase browser JavaScript | Pending |
| 47 | #6 | Portal pages are `noindex`, absent from the sitemap and protected by required headers | Pending |
| 48 | #7 | Drafts autosave, resume correctly and survive failed submission | Pending |
| 49 | #7 | Submission is immutable and owner waiver restores eligible lesson access | Pending |
| 50 | #8a | First eligible login reaches intake, then Level 1 lesson 1 as the current lesson | Pending |
| 51 | #8a | Progress persists, failed ticks revert and Level 1 completion selects the review action | Pending |
| 52 | #8a | Owner sign-off is dated, persistent and reversible | Pending |
| 53 | #8a | Admin returns 401, 403 and 200 for missing, client and owner JWTs respectively | Pending |
| 54 | #8a | Owner actions enforce resend limits, gift release, waiver and session-one state | Pending |
| 55 | #8a | Protected content and intake answers are absent from public HTML | Pending |
| 56 | #8a | Approved mockups, state screenshots and keyboard flows pass at required widths | Pending |
| 57 | #3b | Weekly test checkout with 4242 creates one order and an active subscription | Pending |
| 58 | #3b | Checkout plus first invoice sends one welcome with login link and one owner alert | Pending |
| 59 | #3b | Subscription renewals update entitlement without repeating onboarding | Pending |
| 60 | #3b | Failed renewal, grace expiry, cancellation, resume and refund transitions pass | Pending |
| 61 | #3b | Foreign products and stale lifecycle events cannot corrupt subscription state | Pending |
| 62 | #3b | Billing-month limits, manual ledger and approved subscriber cap are ready | Pending |
| 63 | #3b | Buy → login → intake → roadmap → tick → account passes at 390 and 1440px without console errors | Pending |
| 64 | #11 | Dry run selects only eligible unstamped buyers in the intended environment | Pending |
| 65 | #11 | Interrupted backfill resumes safely and sends no duplicate invitations | Pending |
| 66 | All | Existing-page screenshot differences stay within the approved design exceptions | Pending |

## 12. Test plan by layer

### Unit tests

Use Vitest through `npm test`.

- Test `planCheckout` with injectable dates, offer eligibility and founding boundaries.
- Test both coaching forms against the shared eligibility logic.
- Test email validation, fragment handling and redaction.
- Test delivery claim states, stamps, retry timing and policy skips.
- Test one-hour login-link reuse and expiry.
- Test `portalState()` with table-driven access, action and roadmap cases.
- Test newsletter issue ordering, sitemap inclusion and portal exclusion.
- Stub Supabase, Stripe API retrieval and the email provider.

### Signed webhook integration tests

- Use a shared `signFixture()` helper and Stripe `generateTestHeaderString`.
- Exercise the actual handler with valid, invalid and missing signatures.
- Replay every fixture twice.
- Test one-time and recurring checkouts with all six delivery policies.
- Test unpaid completion, async settlement and async failure.
- Test concurrent delivery, abandoned claims and database outages.
- Simulate provider acceptance followed by timeout or stamp failure.
- Test refund ordering, duplicate refunds and refund during retry.
- Test exception creation and recovery.
- Test subscription creation, renewal, failure, resume, cancellation and terminal states.
- Test refunded first invoices and refunded renewals.
- Test foreign products, reversed events and simultaneous updates.

### Database and RLS tests

Run `npm run test:db` against local Supabase.

- Use actual anonymous, authenticated and service roles.
- Cover client A, client B, owner, single-session, expired and gift-only identities.
- Verify explicit table and function grants.
- Test UID binding and the limited email fallback.
- Test profile creation and protected-role enforcement.
- Test `has_member_access(at)` at exact entitlement boundaries.
- Test live-mode filtering, lifetime access and independent purchases.
- Test mandatory gift release and recipient identity.
- Test draft writes, validation, final submission and waiver.
- Test concurrent order/refund transactions and claim acquisition.

### Browser and visual tests

Run `npm run test:e2e` with Playwright.

- Use local or preview settings with membership explicitly enabled for the test.
- Start at `/ai/coaching#email=E`.
- Use Supabase admin `generateLink` for automated authentication.
- Cover both coaching checkout paths and all success states.
- Complete login, intake, lesson progress, account and owner administration.
- Capture analytics URLs and logs to verify redaction.
- Test keyboard-only interaction and reduced motion.
- Run complete journeys at 390 and 1440px.
- Capture state screenshots at 320, 390, 768 and 1440px.
- Compare existing pages against `shots/baseline-2026-12/`.
- Fail with regeneration instructions when the baseline is missing.

### Local development and CI

- Configure `supabase/config.jsonc` with `site_url` set to `http://localhost:4321`.
- Set `enable_signup=false` and configure `additional_redirect_urls`.
- Use `./seed/*.sql` and the built-in local mail inbox.
- Make `npm run dev:portal` start Supabase, reset the local database and print the Stripe forwarding command.
- Use `stripe listen --forward-to localhost:4321/api/stripe-webhook`.
- Document dependencies and startup timeouts for database and browser tests.
- Run `npm test` through GitHub Actions on every push.
- Run `supabase start` and `npm run test:db` on `feat/*` branches.
- Add `npm test` to `scripts/ship` and request the matching `red-oak-deployer` gate from Hermes.
- Compare hosted Auth settings with `scripts/portal/check-auth-config.ts`.

### Manual release verification

- Run real Stripe sandbox purchases for every enabled offer.
- Verify actual inbox delivery, owner alerts and paid booking destinations.
- Confirm Customer Portal cancellation and resume behavior.
- Verify the deployed homepage, coaching page, checkout POST and SSR success page.
- Record test evidence and owner approval before live activation.

## 13. Runbooks to write

Link both runbooks from `README.md`. Include a reproducible “Done when” check in each.

### `docs/runbooks/payments.md`

Owned by #3a.

- Stripe account, test/live separation, webhook URL, event list and signing-secret source.
- Stripe public business details, required terms URL and receipt settings.
- Delivery provider setup, domain verification and seed inbox results.
- Per-offer scheduling destinations and manual paid-order verification.
- Required configuration, checkout enablement and email shutdown.
- Diagnostic codes, recovery actions and safe log examples.
- Founding-price switch and 2027-02-01 redeploy.
- Exception resolution, refund handling and async failure recovery.
- Owner-only go-live checklist and first-payment verification.
- Weekly sales ledger and live-date tracking.
- Deployment grants matrix and `supabase db push`.
- Recovery and rollback procedures.

Document the following scripts.

| Script | Purpose |
|---|---|
| `scripts/payments/replay-unstamped.ts` | Dry-run-first recovery of incomplete delivery steps |
| `scripts/payments/resolve-exception.ts` | Verify and resolve an exceptional paid session |
| `scripts/payments/expire-open-sessions.ts` | Dry-run-first inventory and expiration of open Checkout Sessions |

**Done when:** An operator can verify a purchase, diagnose a failed delivery, recover it once and safely stop new sales.

### `docs/runbooks/portal.md`

Owned by #6 and extended through #11.

- Local Supabase setup, seed process, application startup and test prerequisites.
- Dashboard signup setting, SMTP, templates, rate limits and callback allowlist.
- Secure email change and owner-managed identity corrections.
- Hosted Auth configuration comparison.
- Owner-role setup and verification.
- Manual session ledger, subscriber limits and session-one toggle.
- Gift certificate handling, release and recipient invitation.
- Login-link resend, sign-off, intake waiver and recovery.
- Runtime flag changes, static redeploy and backfill.
- Baseline commit, browser version, screenshot command and viewports.
- Newsletter publishing and Kit verification from #10.

Owner-role setup:

```sql
update profiles
set role = 'owner'
where id = '<owner uid>';
```

Verify `select is_owner()` returns true in the owner's authenticated context.

### Backfill procedure

- Implement `scripts/portal/backfill-invites.ts` using `tsx` and no Astro imports.
- Run through `npm run portal:backfill -- --env production --dry-run`.
- Require `--env production|preview` and validate the Supabase project reference.
- Verify `PUBLIC_MEMBERS_OPEN` and runtime `members_open`.
- Reject unknown flags.
- Support `--limit N` and `--only <email>`.
- Select eligible paid orders with `invited_at is null`.
- Apply live-mode, refund, identity and offer eligibility checks.
- Exclude audits and unreleased recipient invitations.
- Avoid repeated login emails for the same eligible identity.
- Use `--send` only after reviewing the dry-run counts.
- Stamp completed invitations as the script runs.
- Continue after individual failures.
- Print `sent N, failed M`.
- Exit non-zero on any failure and allow safe reruns.

**Done when:** A dry run identifies the correct clients, a limited send succeeds and a second run skips completed work.

### Newsletter publishing procedure

- Include a copy-paste Markdown issue example with `pubDate`, title, summary and slug.
- Document the approval, publication and Kit distribution sequence.
- Verify the schema, newest-first ordering, sitemap, redirects and confirmation flow.

## 14. Rollback order

1. Disable new checkout creation through the checkout flag.
2. Remove recurring checkout availability and route prospective subscribers to `/book`.
3. Inventory open Stripe Checkout Sessions with the expiration script in dry-run mode.
4. Expire open sessions through the approved execution path.
5. Keep compatible fulfillment available through the outstanding session window of up to 24 hours.
6. Continue receiving subscription and refund events.
7. Disable `PAYMENTS_EMAIL_ENABLED` if the incident concerns outgoing email.
8. Inspect unstamped orders, active claims, pending refunds and unresolved payment exceptions.
9. Close `app_config.members_open` if portal access is affected.
10. Set `PUBLIC_MEMBERS_OPEN=false` and redeploy to hide static links.
11. Revert affected application code while preserving required payment and subscription handlers.
12. Apply the documented `orders` grant and policy down-SQL if access must be withdrawn.
13. Retain additive tables, valid orders, delivery history and client progress.
14. Verify checkout availability, webhook health, access restrictions and public-page rendering.
15. Restore approved settings and replay eligible unfinished work after recovery.

## 15. Out of scope / deferred

- #8b gamification, including badges and weekly streaks.
- XP, leaderboards and decorative completion effects.
- If badges ship later, use Archivo level numerals and the oak mark.
- If streaks ship later, start weeks Monday at 00:00 America/New_York and use neutral broken-streak copy.
- Levels 2–4 lesson bodies.
- My Playbook, certificates of completion, quizzes and graded homework.
- Automated weekly client progress emails.
- AI Circle subscriptions and cohort purchase or entitlement logic.
- Online Build It installment checkout.
- Purchase-bound scheduling tokens.
- Complimentary-access infrastructure.
- Automated session-balance counters.
- Additional video URL protection and video production.
- Login bot protection unless abuse warrants it.
- Automated newsletter research, scraping and drafting.
- Daily Stripe-to-Supabase reconciliation, owned by Hermes.
- Homepage redesign, shared-token changes and unrelated marketing redesign.
- Portal dark mode, native-app navigation and badge artwork.
- Explore Vieques development.
- Pricing strategy changes and separate acquisition campaigns.

## 16. Open questions still unresolved

- **Transactional provider:** Which Vercel Marketplace provider will the owner provision for application email and Supabase SMTP?
- **Sender details:** What approved sender address and owner-alert destination should production use?
- **Scheduling:** What are the final hidden event URLs for Jumpstart, Build It, Weekly Coaching and Audit?
- **Subscriber capacity:** What maximum number of Weekly Coaching clients will the owner accept?
- **Newsletter:** Which weekday will issues publish, and who owns the first four drafts?
- **Kit:** What is the final form endpoint and which optional client tags should be configured?
- **Intake:** What are the approved questions, required fields and answer choices?
- **Starting lesson:** Should any intake answer change the default Level 1 starting point?
- **Content:** When will the approved Level 1 lesson bodies, homework, videos and accessibility materials be available?
- **Offer copy:** When will the owner approve the corrections needed to enable affected purchase buttons?
- **Portal opening:** What date and customer-facing language should be used once the portal is ready?
- **Lifetime access:** Does the owner retain the lifetime program commitment after the 2027-02-24 business review?

---

Review history (autoplan 2026-12-15, the gate decided on 2026-12-18): `docs/designs/client-portal-and-growth.history.md`. This document wins where they differ.
