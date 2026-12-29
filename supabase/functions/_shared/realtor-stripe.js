import { billingPlanForPriceId, isOutreacherCheckout, resolveSelfServePlan } from "./self-serve-billing.js";

function stripeId(value) {
  if (!value) return "";
  if (typeof value === "string") return value;
  return value.id || "";
}

export function subscriptionIdFrom(object) {
  if (!object) return "";
  return stripeId(object.subscription)
    || stripeId(object.parent && object.parent.subscription_details && object.parent.subscription_details.subscription);
}

function periodEndIso(object) {
  const unix = object && (object.current_period_end || (object.lines && object.lines.data && object.lines.data[0] && object.lines.data[0].period && object.lines.data[0].period.end));
  if (!unix) return "";
  const ms = Number(unix) * (Number(unix) < 1e12 ? 1000 : 1);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : "";
}

function priceFromSubscription(object) {
  const item = object && object.items && object.items.data && object.items.data[0];
  return (item && item.price && (item.price.id || item.price)) || "";
}

export function interpretRealtorEvent(event, env) {
  const type = event && event.type;
  const object = event && event.data && event.data.object ? event.data.object : {};
  const metadata = object.metadata || {};
  if (metadata.product_module && metadata.product_module !== "realtor_lo") {
    return { kind: "ignore", reason: "other_product" };
  }

  if (type === "checkout.session.completed" || type === "checkout.session.async_payment_succeeded") {
    if (object.payment_status === "unpaid") return { kind: "ignore", reason: "unpaid" };
    const paid = object.payment_status === "paid" || object.payment_status === "no_payment_required" || object.status === "complete";
    if (!paid) return { kind: "ignore", reason: "unpaid" };
    if (metadata.product_module && metadata.product_module !== "realtor_lo") return { kind: "ignore", reason: "other_product" };
    if (isOutreacherCheckout(object)) return { kind: "ignore", reason: "outreacher" };
    const selfServePlan = resolveSelfServePlan(object, env);
    const tagged = metadata.product_module === "realtor_lo" || Boolean(metadata.intro_plan) || Boolean(selfServePlan);
    if (!tagged) return { kind: "ignore", reason: "not_realtor" };
    const introPlan = metadata.intro_plan || (selfServePlan && selfServePlan.introPlan) || "";
    const month3Option = metadata.month3_option || (selfServePlan && selfServePlan.month3Option) || "";
    const userId = String(metadata.user_id || (metadata.product_module === "realtor_lo" ? object.client_reference_id || "" : ""));
    return {
      kind: "provision",
      selfServe: !userId,
      userId,
      introPlan,
      month3Option,
      activePlan: (selfServePlan && selfServePlan.activePlan) || introPlan,
      customerId: stripeId(object.customer),
      subscriptionId: subscriptionIdFrom(object),
      priceId: (selfServePlan && selfServePlan.priceId) || metadata.price_id || "",
      email: (object.customer_details && object.customer_details.email) || object.customer_email || "",
      name: (object.customer_details && object.customer_details.name) || ""
    };
  }

  if (type === "checkout.session.async_payment_failed") {
    if (isOutreacherCheckout(object)) return { kind: "ignore", reason: "outreacher" };
    if (!stripeId(object.customer) && !subscriptionIdFrom(object)) return { kind: "ignore", reason: "async_payment_failed" };
    return {
      kind: "payment_failed",
      customerId: stripeId(object.customer),
      subscriptionId: subscriptionIdFrom(object)
    };
  }

  if (type === "invoice.paid" || type === "invoice.payment_succeeded") {
    return {
      kind: "invoice_paid",
      customerId: stripeId(object.customer),
      subscriptionId: subscriptionIdFrom(object),
      invoiceId: object.id || "",
      periodEnd: periodEndIso(object),
      billingReason: object.billing_reason || "",
      amountPaid: object.amount_paid,
      total: object.total,
      priceId: (object.lines && object.lines.data && object.lines.data[0] && object.lines.data[0].price && object.lines.data[0].price.id) || ""
    };
  }

  if (type === "invoice.payment_failed") {
    return {
      kind: "payment_failed",
      customerId: stripeId(object.customer),
      subscriptionId: subscriptionIdFrom(object)
    };
  }

  if (type === "invoice.upcoming") {
    return {
      kind: "invoice_upcoming",
      customerId: stripeId(object.customer),
      subscriptionId: subscriptionIdFrom(object)
    };
  }

  if (type === "customer.subscription.deleted") {
    return {
      kind: "canceled",
      customerId: stripeId(object.customer),
      subscriptionId: object.id || ""
    };
  }

  if (type === "customer.subscription.updated" || type === "customer.subscription.created") {
    const priceId = priceFromSubscription(object);
    const plan = billingPlanForPriceId(priceId, env || {});
    const status = object.status || "";
    if (status === "canceled" || status === "incomplete_expired") {
      return {
        kind: "canceled",
        customerId: stripeId(object.customer),
        subscriptionId: object.id || ""
      };
    }
    if (status === "past_due" || status === "unpaid") {
      return {
        kind: "payment_failed",
        customerId: stripeId(object.customer),
        subscriptionId: object.id || ""
      };
    }
    return {
      kind: "plan_changed",
      customerId: stripeId(object.customer),
      subscriptionId: object.id || "",
      priceId,
      plan,
      status: status === "trialing" ? "trialing" : (status === "active" ? "active" : status),
      periodEnd: periodEndIso(object),
      cancelAtPeriodEnd: object.cancel_at_period_end === true,
      introPlan: metadata.intro_plan || "",
      month3Option: metadata.month3_option || "",
      userId: metadata.user_id || ""
    };
  }

  return { kind: "ignore", reason: type || "unknown" };
}

export function subscriptionPriceParams(priceId, metered) {
  const params = new URLSearchParams();
  params.set("items[0][price]", priceId);
  if (!metered) params.set("items[0][quantity]", "1");
  params.set("proration_behavior", "none");
  return params;
}

export function portalSessionParams({ customerId, origin }) {
  const params = new URLSearchParams();
  params.set("customer", customerId);
  params.set("return_url", String(origin || "https://www.roleflow.io").replace(/\/$/, "") + "/account/acquisition/#billing");
  return params;
}
