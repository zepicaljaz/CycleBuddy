# Payments: Stripe Managed Payments

How money comes in, who pays VAT, and how the server decides whether a player has Premium.
Facts about Managed Payments were read from Stripe's docs on 2026-12-20; check them again
when setting up, since Stripe changes this product often.

## Why Managed Payments

With plain Stripe the owner is the seller to every player and must handle VAT in every
country: EU OSS returns, the UK (VAT from the first sale, no minimum), Norway, Switzerland, US
states. With **Managed Payments, Stripe is the merchant of record**: it sells to the player,
calculates and collects VAT, registers, files and pays it, and issues tax invoices. Receipts
say "Sold through Link" (Link, LLC is Stripe's company). The owner sells to Stripe.

For a *normirani s.p.* without VAT registration, this is the simplest legal setup.

| | Fees on a €4.99 payment (rough) | VAT work |
|---|---|---|
| Plain Stripe (+ Billing) | about €0.40 | All on the owner |
| **Stripe Managed Payments** | **about €0.55 (about 11 %)** | **Stripe** |
| Paddle | about €0.75 (5 % + €0.50) | Paddle |

## What Stripe says (2026-12-20)

- **Slovenia (SI) is a supported business location.** Access goes through an eligibility review.
- **Fee:** 3.5 % per successful payment on top of the normal Stripe processing fee. No setup
  fee, no monthly minimum.
- **Eligible products:** software, video games, digital media, online courses. Each product
  gets a tax code. Candidates for us:
  - `txcd_10201004` Video Games, streamed, subscription, with conditional rights. Likely the right one.
  - `txcd_10103000` SaaS, personal use.
- **Not allowed:** physical goods, services with a person (e.g. live 1:1 coaching), sales
  through a marketplace, products we don't own the rights to.
- **Must keep:** a low dispute rate, and **refunds possible up to 60 days**.
- **Integration:** only Stripe **Checkout**, **Payment Links** and **Billing** subscriptions.
  No custom card forms (Elements), no subscriptions created outside Checkout, no invoice items
  on Managed Payments subscriptions, no third-party tax tools.
- **Customer portal** (where players cancel or change their card): not mentioned in the pages
  read. **Check this during setup.** If it's not supported, find out how players cancel
  (Link's own management page or our own cancel endpoint calling the API).
- **Customers in these countries cannot buy:** China, Cuba, Iran, Kosovo, North Korea, Russia,
  Syria, Ascension Island, Tristan da Cunha.

Sources:
- https://docs.stripe.com/payments/managed-payments
- https://docs.stripe.com/payments/managed-payments/eligibility
- https://docs.stripe.com/payments/managed-payments/tax-compliance
- https://stripe.com/en-si/managed-payments

## Setup steps (the owner does them, Claude guides)

1. Create the Stripe account as the s.p. (legal name, address, tax number, bank account for
   payouts). Use the Managed Payments sign-up.
2. Turn on two-factor login on the Stripe account.
3. Pass the Managed Payments eligibility review. Have the website, Terms, Privacy and Refund
   pages live (or at least reachable) first; reviewers look at them.
4. Create products and prices **in test mode first**:
   - Premium monthly (launch price, then regular price as a new Price on the same product)
   - Premium yearly
   - Founder (first year)
   - Each with the tax code chosen above.
5. Create **promotion codes** for reviewers (one per reviewer) and the trial setting.
6. Webhook endpoint pointing at our server (see below); copy the signing secret into the
   Vercel environment (`STRIPE_WEBHOOK_SECRET`). Never into the repo.
7. Secret API key into the Vercel environment (`STRIPE_SECRET_KEY`). Test keys in Preview,
   live keys in Production only.
8. Run the whole flow in test mode with Stripe's test cards: subscribe, renew, fail, cancel,
   refund. Then switch to live.

## How the server decides Premium

Two separate sources, never mixed:

| Field (on the user) | Written by | Meaning |
|---|---|---|
| `stripe.customerId`, `stripe.subscriptionId` | Webhooks | Who they are in Stripe |
| `stripe.status`, `stripe.currentPeriodEnd`, `stripe.plan` | **Webhooks only** | What Stripe last reported |
| `grant.until`, `grant.reason`, `grant.kind` | **Admin only** | Manual Premium (reviewer, goodwill, fix after a payment problem, founder deal) |

**Rule:** Premium = Stripe status `active` or `trialing` with `currentPeriodEnd` in the future,
**or** `grant.until` in the future.

- Never edit the `stripe.*` fields by hand: the next webhook would silently overwrite the change.
- Every change to `grant.*` goes into the admin audit log ([ADMIN.md](ADMIN.md)).
- `past_due` (a renewal card failed): keep Premium for a short grace period (Stripe retries
  for some days), and show the player a "please update your card" message.
- **Premium is checked on the server** for every Premium-only request and in `auth/me`. The
  repo is public, so a client-only check can be switched off by anyone.

### Webhooks to handle

| Event | What we do |
|---|---|
| `checkout.session.completed` | Link the Stripe customer to the user (pass our user id as `client_reference_id`) |
| `customer.subscription.created` / `updated` | Store status, plan, period end |
| `customer.subscription.deleted` | Store status `canceled` |
| `invoice.paid` | Record a payment event |
| `invoice.payment_failed` | Record it; show the "update your card" message |
| `charge.refunded` / `charge.dispute.created` | Record it for the admin payment list |

- Check the signature on every webhook (`STRIPE_WEBHOOK_SECRET`).
- Store every event id, and ignore one already seen: Stripe can send the same event twice.
- Keep every event in a `payment_events` collection: the admin "Payments" list reads it.
- Answer 200 fast; Stripe retries on errors.

## Not ours to build

Refunds, invoices, receipts, card changes and disputes are done in the Stripe dashboard. The
admin page links to the customer in Stripe instead of copying those tools.
