# Realtor/LO module, billing, and onboarding

Phase 2 adds a second product module beside the existing core panel. Apply the migration yourself. This change does not deploy Edge Functions.

## What stays the same

`acq_workspaces.product_module` defaults to `core`. Existing Roleflow, VAM, Caleb Wat, and Acquisition workspaces keep that value and the current navigation. Core sign-up stays invitation-only.

## Migration

Apply `supabase/migrations/20261227120000_realtor_lo_module.sql` after review. It:

- adds `product_module` (`core` or `realtor_lo`)
- adds `acq_workspace_billing`, `acq_realtor_onboarding`, and `acq_realtor_sales`
- records Realtor Stripe event ids in `private.realtor_stripe_events`
- lets a Realtor/LO account sign up with `signup_product=realtor_lo` and does **not** open a core workspace for that account
- provisions the Realtor workspace only after paid checkout

## Plans

| Months | Plan | Env |
| --- | --- | --- |
| 1–2 | `$397/mo` | `STRIPE_REALTOR_INTRO_397_PRICE_ID` |
| 1–2 | `$497/mo` | `STRIPE_REALTOR_INTRO_497_PRICE_ID` |
| 3+ | `$797/mo` flat | `STRIPE_REALTOR_FLAT_797_PRICE_ID` |
| 3+ | 10% of website sales | `STRIPE_REALTOR_SHARE_10_PRICE_ID` |

Print the catalog with `node scripts/realtor-stripe-catalog.mjs`. Create the prices in Stripe. Never commit live price secrets.

Month 3+ is chosen at checkout (`flat_797` or `share_10`). After the second paid invoice, `realtor-billing` switches the subscription price with no proration.

## Edge Functions

Deploy after the migration:

1. `realtor-checkout` with `verify_jwt = false`. Status is public. Checkout, portal, and plan switch require the user JWT.
2. `realtor-billing` with `verify_jwt = false`. It checks `Stripe-Signature`.

Function secrets:

| Name | Purpose |
| --- | --- |
| `STRIPE_SECRET_KEY` | Checkout, portal, plan switch, meter events |
| `STRIPE_REALTOR_WEBHOOK_SECRET` | Realtor webhook signature. Falls back to `STRIPE_WEBHOOK_SECRET` |
| `STRIPE_REALTOR_INTRO_397_PRICE_ID` | $397 intro price |
| `STRIPE_REALTOR_INTRO_497_PRICE_ID` | $497 intro price |
| `STRIPE_REALTOR_FLAT_797_PRICE_ID` | $797 month 3+ price |
| `STRIPE_REALTOR_SHARE_10_PRICE_ID` | Metered 10% price |
| `STRIPE_REALTOR_SHARE_METER_EVENT_NAME` | Meter event for the 10% fee. Reporting stays inert until this is set |
| `REALTOR_SITE_ORIGIN` | Optional. Default `https://www.roleflow.io` |
| `REALTOR_GRACE_DAYS` | Optional. Default `7` |

Point a Stripe webhook at `https://<project>.supabase.co/functions/v1/realtor-billing` for:

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `checkout.session.async_payment_failed`
- `customer.subscription.created`
- `customer.subscription.updated`
- `customer.subscription.deleted`
- `invoice.paid`
- `invoice.payment_failed`
- `invoice.upcoming`

The same endpoint provisions a paying buyer who used a pricing-page Payment Link or `plan-checkout` session and does not already have an account. It verifies `STRIPE_WEBHOOK_SECRET` (or `STRIPE_REALTOR_WEBHOOK_SECRET` when that is set), creates the auth user with the service role, opens the `realtor_lo` workspace, and emails a magic link to `/account/onboarding/`. `/signup/` stays invitation-only.

Also set these function secrets:

| Name | Purpose |
| --- | --- |
| `STRIPE_PLAN_397_PRICE_ID` | Public $397/mo price. Defaults to the published price when unset |
| `STRIPE_PLAN_497_PRICE_ID` | Public $497/mo price. Defaults to the published price when unset |
| `STRIPE_PLAN_797_PRICE_ID` | Month 3+ $797/mo price. Defaults to the published price when unset |

Add `https://www.roleflow.io/account/onboarding/` to the Supabase Auth redirect allow list so the magic link can land on onboarding.

Apply `supabase/migrations/20261228220000_realtor_billing_event_release.sql` after the Realtor module migration. A failed provisioning attempt releases the Stripe event id so Stripe can retry it. Duplicate deliveries do not send a second sign-in email.

Apply `supabase/migrations/20261228230000_realtor_client_interface_setup.sql` after the Phase 4 GEO migration. Completing workspace setup stores the booking link, seeds the DM SDR prompt and setter switch only when those rows are missing, and publishes a Growth GEO page when the workspace is on `$497/mo`, `$797/mo`, or `10%`. Core workspaces are not updated.

Apply `supabase/migrations/20261228233000_latino_demographic_generalization.sql` after the client interface migration. It widens role checks so high-ticket businesses serving the Latino demographic can save `coaching`, `agency`, `consulting`, `local_service`, `info_product`, and `business`, while `realtor`, `loan_officer`, and `both` stay valid. After merge, redeploy `geo-page` so hosted pages render the generalized labels.

`/pricing/?checkout=success` only confirms that Stripe redirected back. The workspace is created by the webhook, not by that page.

Enable the Stripe Customer Portal for plan switches and card updates.

## Pages

- `/signup/realtor/` — bilingual self-serve sign-up and checkout
- `/account/onboarding/` — bilingual Roleflow Workspace Setup after checkout
- `/account/realtor-onboarding/` — 308 redirect to `/account/onboarding/`, including query strings such as `?preview=1`
- `/account/acquisition/` — self-serve workspaces see DM SDR Agent, Content Generator, AI GEO Visibility, and Billing. Hosted page controls sit inside AI GEO Visibility. AI GEO Visibility stays on the $497/mo Growth plan.

Failed payments show a recovery banner and a portal link. `cancel_at_period_end` keeps access until the period ends.
