/* Stripe events for realtor_lo checkout and later plan changes.
   Does not provision Outreacher machines. Signature checks reuse the existing helper. */

const PLAN_BY_AMOUNT = {
  39700: { plan_tier: "starter_397", plan_price_cents: 39700 },
  79700: { plan_tier: "upgrade_797", plan_price_cents: 79700 },
  89700: { plan_tier: "upgrade_897", plan_price_cents: 89700 }
};

const STARTER_797_PRICE_ID = "price_1UsjUZL7TLVQ4bTeFxTAqs7R";
const GROWTH_997_PRICE_ID = "price_1UsjUeL7TLVQ4bTeBhpN7nqR";
const STARTER_797_PAYMENT_LINK = "plink_1UsjUfL7TLVQ4bTeDqC1JuTa";
const GROWTH_997_PAYMENT_LINK = "plink_1UsjUzL7TLVQ4bTeMfgTY4eG";

export function realtorLoModule(object) {
  const meta = (object && object.metadata) || {};
  const product = String(meta.module || meta.product || meta.product_module || meta.signup_product || "").toLowerCase();
  return product === "realtor_lo" || product === "realtor-lo";
}

export function planFromAmount(cents) {
  return PLAN_BY_AMOUNT[Number(cents)] || null;
}

function priceIdOf(object) {
  const metadata = (object && object.metadata) || {};
  if (metadata.price_id) return String(metadata.price_id);
  const lines = (object && object.line_items && object.line_items.data) || [];
  const linePrice = lines[0] && lines[0].price;
  if (linePrice) return idOf(linePrice);
  const item = object && object.items && object.items.data && object.items.data[0];
  if (item && item.price) return idOf(item.price);
  return "";
}

export function planFromCheckout(object) {
  const metadata = (object && object.metadata) || {};
  const plan = String(metadata.plan || "").trim().toLowerCase();
  const priceId = priceIdOf(object);
  const link = idOf(object && object.payment_link);
  const amount = Number((object && (object.amount_total || object.amount_subtotal)) || 0);
  if (plan === "starter" || priceId === STARTER_797_PRICE_ID || link === STARTER_797_PAYMENT_LINK) {
    return { plan_tier: "starter_397", plan_price_cents: amount || 79700 };
  }
  if (plan === "growth" || priceId === GROWTH_997_PRICE_ID || link === GROWTH_997_PAYMENT_LINK || amount === 99700) {
    return { plan_tier: "starter_397", plan_price_cents: amount || 99700 };
  }
  return planFromAmount(amount);
}

export function interpretRealtorLoEvent(event) {
  const type = event && event.type;
  const object = event && event.data && event.data.object ? event.data.object : {};
  if (type === "checkout.session.completed") {
    const paid = object.payment_status === "paid" || object.payment_status === "no_payment_required" || object.status === "complete";
    if (!paid) return { kind: "ignore", reason: "unpaid" };
    const amount = Number(object.amount_total || object.amount_subtotal || 0);
    const plan = planFromCheckout(object);
    if (!realtorLoModule(object) && !plan) return { kind: "ignore", reason: "not_realtor_lo" };
    return {
      kind: "checkout",
      businessId: String((object.metadata && object.metadata.business_id) || object.client_reference_id || ""),
      customerId: idOf(object.customer),
      subscriptionId: idOf(object.subscription),
      email: String((object.customer_details && object.customer_details.email) || object.customer_email || ""),
      plan: plan || { plan_tier: "starter_397", plan_price_cents: 39700 },
      checkoutAt: event.created ? new Date(Number(event.created) * 1000).toISOString() : new Date().toISOString()
    };
  }
  if (type === "invoice.payment_failed") {
    return {
      kind: "payment_failed",
      customerId: idOf(object.customer),
      subscriptionId: idOf(object.subscription),
      failedAt: new Date().toISOString()
    };
  }
  if (type === "invoice.paid") {
    return {
      kind: "payment_paid",
      customerId: idOf(object.customer),
      subscriptionId: idOf(object.subscription)
    };
  }
  if (type === "customer.subscription.deleted") {
    return {
      kind: "canceled",
      customerId: idOf(object.customer),
      subscriptionId: object.id || "",
      reason: String((object.cancellation_details && object.cancellation_details.reason) || "canceled")
    };
  }
  if (type === "customer.subscription.updated") {
    const amount = subscriptionAmount(object);
    const plan = planFromCheckout({ ...object, amount_total: amount });
    return {
      kind: object.cancel_at_period_end || object.cancel_at ? "cancel_requested" : "subscription_updated",
      customerId: idOf(object.customer),
      subscriptionId: object.id || "",
      status: object.status || "",
      plan,
      cancelAtPeriodEnd: object.cancel_at_period_end === true
    };
  }
  return { kind: "ignore", reason: type || "unknown" };
}

export function billingPatch(command, nowIso) {
  if (!command || command.kind === "ignore") return null;
  if (command.kind === "checkout") {
    return {
      stripe_customer_id: command.customerId || null,
      stripe_subscription_id: command.subscriptionId || null,
      plan_tier: command.plan.plan_tier,
      plan_price_cents: command.plan.plan_price_cents,
      payment_status: "active",
      dunning_state: "none",
      payment_failed_at: null,
      checkout_at: command.checkoutAt,
      onboarding_started_at: command.checkoutAt
    };
  }
  if (command.kind === "payment_failed") {
    return {
      payment_status: "past_due",
      dunning_state: "day0",
      payment_failed_at: command.failedAt || nowIso
    };
  }
  if (command.kind === "payment_paid") {
    return {
      payment_status: "active",
      dunning_state: "none",
      payment_failed_at: null
    };
  }
  if (command.kind === "canceled") {
    return {
      payment_status: "canceled",
      cancelled_at: nowIso,
      cancellation_reason: command.reason || "canceled"
    };
  }
  if (command.kind === "cancel_requested") {
    return {
      cancellation_requested_at: nowIso
    };
  }
  if (command.kind === "subscription_updated") {
    const patch = {};
    if (command.status === "active" || command.status === "trialing") {
      patch.payment_status = "active";
      patch.dunning_state = "none";
    }
    if (command.status === "past_due" || command.status === "unpaid") {
      patch.payment_status = "past_due";
    }
    if (command.status === "canceled") {
      patch.payment_status = "canceled";
      patch.cancelled_at = nowIso;
    }
    if (command.plan) {
      patch.plan_tier = command.plan.plan_tier;
      patch.plan_price_cents = command.plan.plan_price_cents;
    }
    return patch;
  }
  return null;
}

function idOf(value) {
  if (!value) return "";
  if (typeof value === "string") return value;
  return value.id || "";
}

function subscriptionAmount(object) {
  const item = object && object.items && object.items.data && object.items.data[0];
  const price = item && item.price;
  if (price && price.unit_amount != null) return Number(price.unit_amount);
  return 0;
}
