// Realtor/LO plans. Intro months 1-2 are $397 or $497. Month 3+ is $797 flat
// or 10% of recorded website sales. Price ids come from the environment.

export const REALTOR_MODULE = "realtor_lo";
export const CORE_MODULE = "core";
export const INTRO_MONTHS = 2;
export const SHARE_BPS = 1000;
export const DEFAULT_GRACE_DAYS = 7;

export const PLANS = {
  intro_397: { id: "intro_397", amountCents: 39700, env: "STRIPE_REALTOR_INTRO_397_PRICE_ID", label: "$397/mo" },
  intro_497: { id: "intro_497", amountCents: 49700, env: "STRIPE_REALTOR_INTRO_497_PRICE_ID", label: "$497/mo" },
  flat_797: { id: "flat_797", amountCents: 79700, env: "STRIPE_REALTOR_FLAT_797_PRICE_ID", label: "$797/mo" },
  share_10: { id: "share_10", amountCents: null, env: "STRIPE_REALTOR_SHARE_10_PRICE_ID", label: "10% of website sales" }
};

export function normalizeModule(value) {
  return value === REALTOR_MODULE ? REALTOR_MODULE : CORE_MODULE;
}

export function isRealtorModule(value) {
  return normalizeModule(value) === REALTOR_MODULE;
}

export function normalizeIntroPlan(value) {
  return value === "intro_497" ? "intro_497" : value === "intro_397" ? "intro_397" : "";
}

export function normalizeMonth3(value) {
  return value === "share_10" ? "share_10" : value === "flat_797" ? "flat_797" : "";
}

export function priceIdFor(plan, env) {
  const spec = PLANS[plan];
  if (!spec) return "";
  return String((env && env[spec.env]) || "").trim();
}

export function planForPriceId(priceId, env) {
  const id = String(priceId || "").trim();
  if (!id) return "";
  return Object.keys(PLANS).find((plan) => priceIdFor(plan, env) === id) || "";
}

export function checkoutAvailable(env) {
  const source = env || {};
  return Boolean(
    String(source.STRIPE_SECRET_KEY || source.secret || "").trim()
    && priceIdFor("intro_397", source)
    && priceIdFor("intro_497", source)
    && priceIdFor("flat_797", source)
    && priceIdFor("share_10", source)
  );
}

export function checkoutSessionParams({ introPlan, month3Option, userId, email, origin, priceId }) {
  const intro = normalizeIntroPlan(introPlan);
  const month3 = normalizeMonth3(month3Option);
  if (!intro || !month3 || !priceId || !userId) return { ok: false, reason: "missing_plan" };
  const site = String(origin || "https://www.roleflow.io").replace(/\/$/, "");
  const params = new URLSearchParams();
  params.set("mode", "subscription");
  params.set("line_items[0][price]", priceId);
  params.set("line_items[0][quantity]", "1");
  params.set("success_url", site + "/account/onboarding/?checkout=success");
  params.set("cancel_url", site + "/signup/realtor/?checkout=cancel");
  params.set("client_reference_id", userId);
  params.set("metadata[product_module]", REALTOR_MODULE);
  params.set("metadata[user_id]", userId);
  params.set("metadata[intro_plan]", intro);
  params.set("metadata[month3_option]", month3);
  params.set("subscription_data[metadata][product_module]", REALTOR_MODULE);
  params.set("subscription_data[metadata][user_id]", userId);
  params.set("subscription_data[metadata][intro_plan]", intro);
  params.set("subscription_data[metadata][month3_option]", month3);
  params.set("subscription_data[trial_period_days]", "3");
  params.set("allow_promotion_codes", "true");
  if (email) params.set("customer_email", email);
  return { ok: true, params };
}

export function shareFeeCents(amountCents) {
  const amount = Number(amountCents) || 0;
  if (amount <= 0) return 0;
  return Math.round(amount * SHARE_BPS / 10000);
}

export function billingAccess(row, nowMs = Date.now()) {
  if (!row) return { allowed: false, banner: "missing", portal: true };
  const status = String(row.billing_status || "");
  const periodEnd = Date.parse(row.current_period_end || "");
  const graceUntil = Date.parse(row.grace_until || "");
  if (status === "active" || status === "trialing") {
    return { allowed: true, banner: row.cancel_at_period_end ? "cancel_scheduled" : "", portal: true };
  }
  if (status === "past_due" || status === "grace") {
    const until = Number.isFinite(graceUntil) ? graceUntil : (Number.isFinite(periodEnd) ? periodEnd : 0);
    if (!until || nowMs <= until) return { allowed: true, banner: "past_due", portal: true };
    return { allowed: false, banner: "past_due", portal: true };
  }
  if (status === "canceled") {
    if (row.cancel_at_period_end && Number.isFinite(periodEnd) && nowMs <= periodEnd) {
      return { allowed: true, banner: "cancel_scheduled", portal: true };
    }
    return { allowed: false, banner: "canceled", portal: true };
  }
  return { allowed: false, banner: status || "incomplete", portal: true };
}

export function month3Due(row) {
  if (!row) return false;
  if (row.transition_state === "month3" || row.transition_state === "canceled") return false;
  return Number(row.billing_month) > INTRO_MONTHS;
}

export function invoiceAmountCents(command) {
  if (!command) return null;
  if (command.amountPaid != null && command.amountPaid !== "") {
    const paid = Number(command.amountPaid);
    if (Number.isFinite(paid)) return paid;
  }
  if (command.total != null && command.total !== "") {
    const total = Number(command.total);
    if (Number.isFinite(total)) return total;
  }
  return null;
}

export function isTrialCreateInvoice(command) {
  if (!command) return false;
  const reason = String(command.billingReason || "");
  const amount = invoiceAmountCents(command);
  return reason === "subscription_create" && amount === 0;
}

export const PUBLISHED_GROWTH_997_PRICE_ID = "price_1UsjUeL7TLVQ4bTeBhpN7nqR";

export function isGrowthPlan(row) {
  const plan = String((row && (row.intro_plan || row.active_plan)) || "");
  return plan === "intro_497" || plan === "growth";
}

export function isPublishedGrowth997(row, command) {
  const priceId = String((row && row.stripe_price_id) || (command && command.priceId) || "");
  if (priceId === PUBLISHED_GROWTH_997_PRICE_ID) return true;
  const amount = command && (command.amountPaid != null ? command.amountPaid : command.total);
  return Number(amount) === 99700;
}

export function shouldSwitchMonth3(row, command) {
  if (!row || !isGrowthPlan(row)) return false;
  if (isPublishedGrowth997(row, command)) return false;
  if (row.transition_state === "month3" || row.transition_state === "canceled") return false;
  if (Number(row.billing_month) <= INTRO_MONTHS) return false;
  return command && command.top5 === true;
}

export function nextPlanAfterIntro(row) {
  return normalizeMonth3(row && row.month3_option) || "flat_797";
}

export function applyRealtorBilling(current, command, nowMs = Date.now(), options = {}) {
  const graceDays = Number.isFinite(options.graceDays) ? options.graceDays : DEFAULT_GRACE_DAYS;
  const nowIso = new Date(nowMs).toISOString();
  if (!command || command.kind === "ignore") return { ok: true, ignored: true, row: current || null };

  if (command.kind === "provision") {
    const intro = normalizeIntroPlan(command.introPlan)
      || (command.introPlan === "growth" ? "intro_497" : command.introPlan === "starter" ? "intro_397" : "intro_397");
    const month3 = normalizeMonth3(command.month3Option) || "flat_797";
    const row = {
      ...(current || {}),
      intro_plan: intro,
      month3_option: month3,
      active_plan: intro,
      billing_month: current && current.billing_month ? current.billing_month : 1,
      intro_started_at: (current && current.intro_started_at) || nowIso,
      transition_state: (current && current.transition_state) || "intro",
      stripe_customer_id: command.customerId || (current && current.stripe_customer_id) || "",
      stripe_subscription_id: command.subscriptionId || (current && current.stripe_subscription_id) || "",
      stripe_price_id: command.priceId || (current && current.stripe_price_id) || "",
      billing_status: command.status === "trialing" ? "trialing" : "active",
      current_period_end: command.trialEnd || command.periodEnd || (current && current.current_period_end) || null,
      cancel_at_period_end: false,
      grace_until: null,
      past_due_at: null,
      canceled_at: null,
      updated_at: nowIso
    };
    return { ok: true, kind: "provision", row, userId: command.userId || "" };
  }

  if (!current) return { ok: false, reason: "missing_workspace" };
  const row = { ...current, updated_at: nowIso };

  if (command.kind === "invoice_paid") {
    if (command.invoiceId && row.last_paid_invoice_id === command.invoiceId) {
      return { ok: true, kind: "invoice_paid", row, duplicate: true, switchTo: "" };
    }
    const previousInvoiceId = current.last_paid_invoice_id || "";
    const previousStatus = current.billing_status || "";
    const amount = invoiceAmountCents(command);
    const createInvoice = String(command.billingReason || "") === "subscription_create";
    const zeroInvoice = amount === 0;
    const trialCreate = isTrialCreateInvoice(command) || (createInvoice && zeroInvoice);
    if (command.invoiceId) row.last_paid_invoice_id = command.invoiceId;
    if (command.periodEnd) row.current_period_end = command.periodEnd;
    if (command.priceId) row.stripe_price_id = command.priceId;
    row.past_due_at = null;
    row.grace_until = null;

    if (trialCreate || zeroInvoice || (createInvoice && amount == null && previousStatus === "trialing")) {
      row.billing_month = Number(row.billing_month) || 1;
      row.billing_status = "trialing";
      return { ok: true, kind: "invoice_paid", row, switchTo: "", counted: false };
    }

    const currentMonth = Number(row.billing_month) || 1;
    const firstPaidMonth = currentMonth <= 1 && (
      previousStatus === "trialing"
      || !previousInvoiceId
      || createInvoice
    );
    if (firstPaidMonth || command.countMonth === false) {
      row.billing_month = 1;
      row.billing_status = "active";
      return { ok: true, kind: "invoice_paid", row, switchTo: "", counted: false };
    }

    row.billing_month = currentMonth + 1;
    row.billing_status = "active";
    const switchMonth3 = shouldSwitchMonth3(row, command);
    if (switchMonth3) row.transition_state = "pending_month3";
    return {
      ok: true,
      kind: "invoice_paid",
      row,
      counted: true,
      switchTo: switchMonth3 ? nextPlanAfterIntro(row) : ""
    };
  }

  if (command.kind === "plan_changed") {
    const plan = command.plan === "starter" ? "intro_397" : command.plan === "growth" ? "intro_497" : (command.plan || "");
    if (plan) {
      row.active_plan = plan;
      if (plan === "flat_797" || plan === "share_10") {
        row.transition_state = "month3";
        row.month3_transition_at = row.month3_transition_at || nowIso;
        row.month3_option = plan;
      } else if (plan === "intro_397" || plan === "intro_497") {
        row.intro_plan = plan;
        if (row.transition_state !== "month3") row.transition_state = "intro";
      }
    }
    if (command.priceId) row.stripe_price_id = command.priceId;
    if (command.status === "trialing") row.billing_status = "trialing";
    else if (command.status === "active" && row.billing_status === "trialing") row.billing_status = "trialing";
    else if (command.status) row.billing_status = command.status;
    if (command.periodEnd) row.current_period_end = command.periodEnd;
    row.cancel_at_period_end = command.cancelAtPeriodEnd === true;
    if (command.cancelAtPeriodEnd) row.transition_state = row.transition_state === "canceled" ? "canceled" : row.transition_state;
    if (row.billing_status === "active" || row.billing_status === "trialing") {
      row.grace_until = null;
      row.past_due_at = null;
    }
    return { ok: true, kind: "plan_changed", row };
  }

  if (command.kind === "payment_failed") {
    row.billing_status = "past_due";
    row.past_due_at = row.past_due_at || nowIso;
    row.grace_until = new Date(nowMs + graceDays * 24 * 60 * 60 * 1000).toISOString();
    return { ok: true, kind: "payment_failed", row };
  }

  if (command.kind === "canceled") {
    row.billing_status = "canceled";
    row.canceled_at = nowIso;
    row.cancel_at_period_end = false;
    row.transition_state = "canceled";
    return { ok: true, kind: "canceled", row };
  }

  if (command.kind === "month3_applied") {
    const plan = nextPlanAfterIntro(row);
    row.active_plan = command.plan || plan;
    row.transition_state = "month3";
    row.month3_transition_at = nowIso;
    if (command.priceId) row.stripe_price_id = command.priceId;
    return { ok: true, kind: "month3_applied", row };
  }

  return { ok: true, ignored: true, row };
}
