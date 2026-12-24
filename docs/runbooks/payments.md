# Payments runbook

How Red Oak gets paid, what runs by itself, and what to do when something doesn't. Prices live in `src/lib/offers.ts`; everything that can be charged is listed by `npm run payments -- items`.

## How a client pays

| They want | How they pay |
|---|---|
| Coaching session, weekly coaching, Jumpstart, Build It, Gift, Audit | The buy button on the site |
| Anything agreed on a call: AI Partner, Sprints, team training, websites, care plans, custom builds, the 2 × $1,050 plan | A private pay link you make during or after the call |

Both end in the same place: Stripe checkout → signed webhook → order recorded → welcome email to the client and an alert to you.

**Call to paid:** client books at `/book` → you talk → you make a link and text or email it → they see the price and terms, tick the box and pay → they get a welcome email, you get an alert → you schedule within 1 business day.

**Straight to paid:** the coaching session and weekly coaching cards go to checkout first, then `/checkout/success` shows the calendar to book session one.

**AI Journey Live** is a waitlist until it has a start date. To sell it, set the offer's `start` to `"buy"` in `src/lib/offers.ts` and deploy; buyers pay, then book a 20-minute welcome call. Seats aren't limited in code, but each sale alerts you: at 12, set it back to `"waitlist"`. Under 6 at the cutoff, refund everyone.

## Commands

`PAYMENTS_ADMIN_SECRET` must be set in your shell; it's the same value as in Vercel. `PAYMENTS_URL` points the tool at a preview.

```sh
npm run payments -- link --item weekly-coaching --email jane@example.com --name "Jane Doe"
npm run payments -- link --item sprint-starter --email jane@example.com --audit-credit   # 50% deposit, Audit taken off
npm run payments -- link --item custom-build --amount 8000 --email jane@example.com      # quoted price
npm run payments -- final --deposit <link id>          # the other 50%, on delivery
npm run payments -- links                              # who has paid
npm run payments -- void --id <link id>
npm run payments -- revenue --month 2027-01            # by division and offer, before Stripe fees
npm run payments -- reconcile                          # compare with Stripe, finish anything missed
```

Nothing here emails a client or charges a card by itself. You send the link. The one exception is `reconcile`, which sends welcome emails that already-paid orders are still owed.

Founding prices apply automatically while they're on. Use `--pricing full` to charge the full price.

## What happens by itself

| Event | Result |
|---|---|
| Monthly renewal paid | Recorded; access extended |
| Monthly payment fails | You're alerted; Stripe retries the card |
| Client cancels | You're alerted; access lasts to the end of the paid month |
| Full refund in Stripe | Order marked refunded, access removed. Weekly coaching and AI Circle also stop billing. For other monthly plans you're asked, because a refund may be goodwill |
| Partial refund | Order stays active; revenue shows the net |
| 2 × $1,050 plan | Second payment is automatic, then it ends |
| Dispute | You're alerted with the deadline |
| Client's email address is refused | You're alerted to call them |
| A payment we can't match | Kept, and you're alerted. Fix: `npm run payments -- resolve --session <id> --item <slug> --kind full` |

Give refunds in the Stripe dashboard; the site follows.

## Setup

**Vercel environment variables** (Production = live keys, Preview = test keys): `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `PUBLIC_STRIPE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `RESEND_API_KEY`, `OWNER_ALERT_EMAIL`, `PAYMENTS_ADMIN_SECRET` (make one with `openssl rand -hex 32`). Optional: `PUBLIC_STRIPE_CUSTOMER_PORTAL_URL`; `PAYMENTS_EMAIL_ENABLED=false` stops all payment email. Redeploy after a change: buy buttons are decided at build time.

**Webhook**: `https://www.redoakllc.tech/api/stripe-webhook`, with exactly these events:

```
checkout.session.completed
checkout.session.async_payment_succeeded
checkout.session.async_payment_failed
charge.refunded
charge.dispute.created
charge.dispute.closed
customer.subscription.created
customer.subscription.updated
customer.subscription.deleted
invoice.paid
invoice.payment_failed
invoice.payment_action_required
```

**Stripe settings**: Terms URL in public details (checkout fails without it); customer emails on for successful payments, refunds, failed payments and upcoming renewals; Customer Portal on with cancel at period end.

**Deploy order**: apply the database migration, then deploy the code. The old code works with the new tables; the new code doesn't work without them.

**Buyer emails on live orders** are on (wording approved 2026-12-24). The switch is `WELCOME_COPY_APPROVED` in `src/lib/server/welcome-email.ts`; after turning it back on, `reconcile --days 30` sends any that waited.
