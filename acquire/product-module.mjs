import { NAV_GROUPS, canonicalTab as canonicalCoreTab } from "./client-nav.mjs";

export const CORE_MODULE = "core";
export const REALTOR_MODULE = "realtor_lo";

export const REALTOR_NAV_GROUPS = [
  {
    id: "workforce",
    label: { en: "Agent Workforce", es: "Equipo de agentes" },
    items: [
      { tab: "dm", icon: "inbox", tone: "t4", label: { en: "DM SDR Agent", es: "Agente SDR de DM" } },
      { tab: "reels", icon: "send", tone: "t5", label: { en: "Content Generator", es: "Generador de contenido" } },
      { tab: "geo", icon: "pin", tone: "t3", label: { en: "Bilingual Authority Page", es: "Página de autoridad bilingüe" } },
      { tab: "visibility", icon: "trend", tone: "t2", label: { en: "AI Visibility", es: "Visibilidad IA" } }
    ]
  },
  {
    id: "account",
    label: { en: "Account", es: "Cuenta" },
    items: [
      { tab: "billing", icon: "clipboard", tone: "t1", label: { en: "Billing", es: "Facturación" } }
    ]
  }
];

const REALTOR_TABS = new Set(["dm", "reels", "geo", "visibility", "billing"]);

export function normalizeModule(value) {
  return value === REALTOR_MODULE ? REALTOR_MODULE : CORE_MODULE;
}

export function isRealtorModule(value) {
  return normalizeModule(value) === REALTOR_MODULE;
}

export function navGroupsForModule(productModule, coreGroups = NAV_GROUPS) {
  return isRealtorModule(productModule) ? REALTOR_NAV_GROUPS : coreGroups;
}

export function defaultTabForModule(productModule) {
  return isRealtorModule(productModule) ? "reels" : "dashboard";
}

export function canonicalTab(raw, productModule) {
  if (!isRealtorModule(productModule)) return canonicalCoreTab(raw);
  const name = String(raw || "").split("/")[0];
  if (!name || name === "dashboard" || name === "settings") return name === "settings" || name === "billing" ? "billing" : "reels";
  if (name === "billing" || name === "account") return "billing";
  if (name === "setter" || name === "chats" || name === "inbox") return "dm";
  return REALTOR_TABS.has(name) ? name : "reels";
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

export function billingBannerCopy(banner, language) {
  const es = language === "es";
  if (banner === "past_due") {
    return es
      ? "El pago falló. Actualiza la tarjeta en el portal de facturación para recuperar el acceso."
      : "Payment failed. Update the card in the billing portal to restore access.";
  }
  if (banner === "cancel_scheduled") {
    return es
      ? "La suscripción se cancelará al final del periodo actual."
      : "The subscription will cancel at the end of the current period.";
  }
  if (banner === "canceled") {
    return es
      ? "Esta suscripción está cancelada. Abre el portal de facturación para reactivarla."
      : "This subscription is canceled. Open the billing portal to restart it.";
  }
  return "";
}
