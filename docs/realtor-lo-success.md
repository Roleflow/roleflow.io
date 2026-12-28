# High-ticket business onboarding and success

This module is additive. It does not change public `/pricing`, Trial Reels, or core workspace navigation.

## What it adds

- Client page: `/account/realtor-lo/`
- Admin page: `/admin/realtor-lo/`
- Original migration: `supabase/migrations/20261228160000_realtor_lo_success.sql` (already applied in production)
- Follow-up migration: `supabase/migrations/20261228180000_realtor_lo_high_ticket_business_types.sql` (**apply after review**)
- Webhook: `realtor-lo-billing`

Tables: `realtor_lo_success`, `realtor_lo_momentum`.

## Apply after review

1. Apply `supabase/migrations/20261228180000_realtor_lo_high_ticket_business_types.sql` in the Supabase SQL editor. Do not re-apply or edit `20261228160000_realtor_lo_success.sql`.
2. Deploy `realtor-lo-billing` with `verify_jwt = false` if it is not already live.
3. Point a Stripe webhook at `functions/v1/realtor-lo-billing` for:
   - `checkout.session.completed`
   - `invoice.payment_failed`
   - `invoice.paid`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
4. Set `STRIPE_WEBHOOK_SECRET` or `REALTOR_LO_STRIPE_WEBHOOK_SECRET`.
5. On `$397/mo` Checkout, set metadata `module=realtor_lo` and `business_id` when the workspace already exists. `client_reference_id` can carry the business id. If neither is present, the webhook looks up the buyer email and uses that owner's first workspace.

The webhook initializes `realtor_lo_success`. Failed payments set `past_due` / `day0`. Paid invoices clear dunning. Cancellations record `canceled`.

## Client flow

The signed-in owner completes name, high-ticket business type, company / brokerage / lender name, NMLS for Loan Officers, a custom label when the type is Other, county, city, Instagram, and booking link. Booking links also save to `acq_onboarding.booking_link` and `acq_settings.booking_fallback_url`. Instagram uses the existing Connect Instagram flow and reads `ig_connections`.

Business types: Realtor, Loan Officer, HVAC, Roofing, Solar, Home Remodeling, Plumbing / Electrical, Med Spa, Dental, Legal, Insurance, Coaching / Consulting, Marketing Agency, and Other.

## Operator flow

Admins filter and update each client's business type, mark T+0 / T+6h / T+18h / T+24h, update the four Week-1 pillars, store monthly momentum, and record Month-3 upgrade verification. Copy the EN/ES templates from the success desk. Do not change a live Stripe price until the client accepts in writing.

## Compliance

Client pages and templates are branded Roleflow only. They do not promise income, rankings, leads, or closings.
