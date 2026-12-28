#!/usr/bin/env node
// Prints the Realtor/LO Stripe catalog. It never reads a secret key and never
// creates live products. Create the prices in the Stripe Dashboard, then set
// the env names below as Supabase function secrets.

const catalog = [
  {
    plan: "intro_397",
    name: "Realtor/LO introductory $397",
    amount: "$397/mo",
    interval: "month",
    env: "STRIPE_REALTOR_INTRO_397_PRICE_ID"
  },
  {
    plan: "intro_497",
    name: "Realtor/LO introductory $497",
    amount: "$497/mo",
    interval: "month",
    env: "STRIPE_REALTOR_INTRO_497_PRICE_ID"
  },
  {
    plan: "flat_797",
    name: "Realtor/LO month 3+ flat $797",
    amount: "$797/mo",
    interval: "month",
    env: "STRIPE_REALTOR_FLAT_797_PRICE_ID"
  },
  {
    plan: "share_10",
    name: "Realtor/LO month 3+ 10% of website sales",
    amount: "metered, 10% of recorded website sales",
    interval: "month",
    env: "STRIPE_REALTOR_SHARE_10_PRICE_ID",
    meter: "STRIPE_REALTOR_SHARE_METER_EVENT_NAME"
  }
];

console.log("Roleflow Realtor/LO Stripe catalog");
console.log("Create one product, then one price per row. Do not put live secrets in the repo.\n");
catalog.forEach((row) => {
  console.log(row.plan);
  console.log("  name: " + row.name);
  console.log("  amount: " + row.amount);
  console.log("  interval: " + row.interval);
  console.log("  env: " + row.env);
  if (row.meter) console.log("  meter env: " + row.meter);
  console.log("");
});
console.log("Webhook endpoint: /functions/v1/realtor-billing");
console.log("Webhook secret env: STRIPE_WEBHOOK_SECRET (STRIPE_REALTOR_WEBHOOK_SECRET wins when set)");
console.log("Public price envs: STRIPE_PLAN_397_PRICE_ID, STRIPE_PLAN_497_PRICE_ID, STRIPE_PLAN_797_PRICE_ID");
console.log("Events: checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed, customer.subscription.created, customer.subscription.updated, customer.subscription.deleted, invoice.paid, invoice.payment_failed, invoice.upcoming");
