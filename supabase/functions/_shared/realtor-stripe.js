import { planForPriceId } from "./realtor-plan.js";

function stripeId(value) {
  if (!value) return "";
  if (typeof value === "string") return value;
  return value.id || "";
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

  if (type === "checkout.session.completed") {
    const paid = object.payment_status === "paid" || object.payment_status === "no_payment_required" || object.status === "complete";
    if (!paid) return { kind: "ignore", reason: "unpaid" };
    if (metadata.product_module && metadata.product_module !== "realtor_lo") return { kind: "ignore", reason: "other_product" };
    if (!metadata.product_module && !metadata.intro_plan) return { kind: "ignore", reason: "not_realtor" };
    return {
      kind: "provision",
      userId: String(metadata.user_id || object.client_reference_id || ""),
      introPlan: metadata.intro_plan || "",
      month3Option: metadata.month3_option || "",
      customerId: stripeId(object.customer),
      subscriptionId: stripeId(object.subscription),
      priceId: metadata.price_id || "",
      email: (object.customer_details && object.customer_details.email) || object.customer_email || ""
    };
  }

  if (type === "invoice.paid" || type === "invoice.payment_succeeded") {
    return {
      kind: "invoice_paid",
      customerId: stripeId(object.customer),
      subscriptionId: stripeId(object.subscription),
      invoiceId: object.id || "",
      periodEnd: periodEndIso(object),
      priceId: (object.lines && object.lines.data && object.lines.data[0] && object.lines.data[0].price && object.lines.data[0].price.id) || ""
    };
  }

  if (type === "invoice.payment_failed") {
    return {
      kind: "payment_failed",
      customerId: stripeId(object.customer),
      subscriptionId: stripeId(object.subscription)
    };
  }

  if (type === "invoice.upcoming") {
    return {
      kind: "invoice_upcoming",
      customerId: stripeId(object.customer),
      subscriptionId: stripeId(object.subscription)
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
    const plan = planForPriceId(priceId, env || {});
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
