import { billingBannerCopy } from "./product-module.mjs";

const PAGE = {
  reels: {
    en: ["Reels", "Short videos for this market will live here. Nothing is published from this page yet."],
    es: ["Reels", "Los videos cortos de este mercado vivirán aquí. Esta página todavía no publica nada."]
  },
  geo: {
    en: ["GEO Page", "The local page for this market will live here. Copy is saved from onboarding."],
    es: ["Página GEO", "La página local de este mercado vivirá aquí. El texto sale del onboarding."]
  },
  visibility: {
    en: ["AI Visibility", "How assistants describe this agent or loan officer will live here."],
    es: ["Visibilidad IA", "Cómo describen los asistentes a este agente u oficial de préstamo vivirá aquí."]
  }
};

export function renderRealtorPage(ui, tab) {
  const language = (ui.state && ui.state.language) || "en";
  const copy = (PAGE[tab] || PAGE.reels)[language === "es" ? "es" : "en"];
  const wrap = ui.el("section", { class: "agent", id: "realtor-" + tab });
  wrap.append(ui.el("h2", { text: copy[0] }));
  wrap.append(ui.el("p", { text: copy[1] }));
  const onboarding = ui.state.realtorOnboarding;
  if (onboarding && onboarding.market) {
    wrap.append(ui.el("p", { class: "mute", text: (language === "es" ? "Mercado: " : "Market: ") + onboarding.market }));
  }
  if (!onboarding || !onboarding.completed_at) {
    wrap.append(ui.el("a", { class: "btn sm", href: "/account/realtor-onboarding/" }, [language === "es" ? "Terminar onboarding" : "Finish onboarding"]));
  }
  return wrap;
}

export function renderRealtorBilling(ui) {
  const language = (ui.state && ui.state.language) || "en";
  const es = language === "es";
  const billing = ui.state.realtorBilling || {};
  const wrap = ui.el("section", { class: "agent", id: "realtor-billing" });
  wrap.append(ui.el("h2", { text: es ? "Facturación" : "Billing" }));
  wrap.append(ui.el("p", { text: planLine(billing, es) }));
  wrap.append(ui.el("p", { class: "mute", text: statusLine(billing, es) }));
  const banner = billingBannerCopy(ui.state.realtorBanner, language);
  if (banner) wrap.append(ui.el("p", { class: "banner", role: "status", text: banner }));
  if (ui.state.canEdit) {
    wrap.append(ui.button(es ? "Abrir portal de facturación" : "Open billing portal", () => openPortal(ui)));
    wrap.append(planSwitch(ui, es));
    if (billing.active_plan === "share_10" || billing.month3_option === "share_10") {
      wrap.append(saleForm(ui, es));
    }
  }
  return wrap;
}

export function renderRealtorBanner(ui) {
  const text = billingBannerCopy(ui.state.realtorBanner, (ui.state && ui.state.language) || "en");
  if (!text) return null;
  const banner = ui.el("div", { class: "banner", role: "status", id: "realtor-billing-banner" });
  banner.append(ui.el("p", { text }));
  if (ui.state.canEdit) banner.append(ui.button(ui.state.language === "es" ? "Portal de facturación" : "Billing portal", () => openPortal(ui)));
  return banner;
}

function planLine(billing, es) {
  const plan = billing.active_plan || billing.intro_plan || "";
  const labels = {
    intro_397: es ? "$397/mes (meses 1–2)" : "$397/mo (months 1–2)",
    intro_497: es ? "$497/mes (meses 1–2)" : "$497/mo (months 1–2)",
    flat_797: es ? "$797/mes" : "$797/mo",
    share_10: es ? "10% de las ventas del sitio" : "10% of website sales"
  };
  const month = billing.billing_month ? (es ? "Mes " : "Month ") + billing.billing_month : "";
  return [labels[plan] || plan, month].filter(Boolean).join(" · ");
}

function statusLine(billing, es) {
  const status = billing.billing_status || "incomplete";
  const next = billing.month3_option === "share_10"
    ? (es ? "Mes 3+: 10% de ventas" : "Month 3+: 10% of sales")
    : (es ? "Mes 3+: $797/mes" : "Month 3+: $797/mo");
  return (es ? "Estado: " : "Status: ") + status + " · " + next;
}

function planSwitch(ui, es) {
  const form = ui.el("form", { class: "agent", id: "realtor-plan-switch" });
  const select = ui.el("select", { id: "realtor-plan" });
  [
    ["intro_397", "$397/mo"],
    ["intro_497", "$497/mo"],
    ["flat_797", "$797/mo"],
    ["share_10", es ? "10% de ventas" : "10% of sales"]
  ].forEach(([value, label]) => select.append(ui.el("option", { value, text: label })));
  form.append(ui.el("label", { text: es ? "Cambiar plan" : "Switch plan" }, [select]));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    switchPlan(ui, select.value);
  });
  form.append(ui.button(es ? "Guardar plan" : "Save plan", null, "submit"));
  return form;
}

function saleForm(ui, es) {
  const form = ui.el("form", { class: "agent", id: "realtor-sale" });
  const amount = ui.el("input", { id: "realtor-sale-amount", type: "number", min: "0", step: "0.01" });
  const note = ui.el("input", { id: "realtor-sale-note", type: "text", maxlength: "500" });
  form.append(ui.el("label", { text: es ? "Venta del sitio" : "Website sale" }, [amount]));
  form.append(ui.el("label", { text: es ? "Nota" : "Note" }, [note]));
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const cents = Math.round(Number(amount.value) * 100);
    const saved = await ui.state.supabase.rpc("realtor_record_sale", {
      p_business: ui.state.businessId,
      p_amount_cents: cents,
      p_notes: note.value
    });
    if (saved.error) ui.toast(saved.error.message, "bad");
    else ui.toast(es ? "Venta registrada." : "Sale recorded.");
  });
  form.append(ui.button(es ? "Registrar venta" : "Record sale", null, "submit"));
  return form;
}

async function openPortal(ui) {
  await callCheckout(ui, { action: "portal", business_id: ui.state.businessId });
}

async function switchPlan(ui, plan) {
  await callCheckout(ui, { action: "switch", business_id: ui.state.businessId, plan });
}

async function callCheckout(ui, body) {
  const invoked = await ui.state.supabase.functions.invoke("realtor-checkout", { body });
  const payload = invoked.data || {};
  if (payload.url) location.assign(payload.url);
  else ui.toast(payload.error || "Billing is not available right now.", "bad");
}
