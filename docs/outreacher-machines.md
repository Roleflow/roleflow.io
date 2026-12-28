# Outreacher machines (archived)

Outreacher is retired from the panel, the public site, and the edge functions. Old `/outreacher` URLs redirect to the homepage. Old panel hashes such as `#outreacher` open Dashboard.

`public.client_machines` and its archived rows stay in place. Do not drop that table or delete its rows until Diego explicitly confirms. The original migration remains `supabase/migrations/20261103190000_client_machines.sql`. The pricing ledger migration remains `supabase/migrations/20261103200000_outreacher_pricing.sql`. Neither migration is rewritten here.

The retired functions were `outreach-billing`, `outreach-provisioner`, `outreach-checkout`, `outreach-live`, and `outreach-usage`. After this change is deployed, delete those hosted functions if they are still present, unschedule their cron jobs, and archive the old Stripe prices `STRIPE_OUTREACH_SETUP_PRICE_ID` and `STRIPE_OUTREACH_GROWTH_PRICE_ID` in the Stripe Dashboard.

The machine image under `workers/roleflow-dm` and the machine actions on `acquisition-bot` stay in the repo so archived `client_machines` rows can still be inspected. They are not linked from the client panel.
