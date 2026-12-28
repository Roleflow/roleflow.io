export const NAV_GROUPS = [
  { id: "insights", label: { en: "Insights", es: "Información" }, items: [
    { tab: "dashboard", icon: "grid", tone: "t1", label: { en: "Dashboard", es: "Panel" } },
    { tab: "performance", icon: "trend", tone: "t3", label: { en: "Performance", es: "Rendimiento" } },
    { tab: "assistant", icon: "clipboard", tone: "t2", label: { en: "Roleflow Assistant", es: "Asistente Roleflow" } },
    { tab: "geo", icon: "pin", tone: "t4", label: { en: "GEO Page", es: "Página GEO" } },
    { tab: "visibility", icon: "trend", tone: "t3", label: { en: "AI Visibility", es: "Visibilidad IA" } }
  ] },
  { id: "crm", label: { en: "CRM", es: "CRM" }, items: [
    { tab: "chats", icon: "inbox", tone: "t2", label: { en: "Chats", es: "Chats" } },
    { tab: "opportunities", icon: "users", tone: "t1", label: { en: "Opportunities", es: "Oportunidades" } },
    { tab: "calendar", icon: "clipboard", tone: "t4", label: { en: "Calendar", es: "Calendario" } }
  ] },
  { id: "strategy", label: { en: "Strategy", es: "Estrategia" }, items: [
    // SOPs stays until Diego confirms whether it is removed or moved into Setter (P6.6).
    { tab: "sops", icon: "clipboard", tone: "t1", label: { en: "SOPs", es: "SOPs" } }
  ] },
  { id: "workforce", label: { en: "Agent Workforce", es: "Equipo de agentes" }, items: [
    { tab: "setter", icon: "inbox", tone: "t2", label: { en: "Agentic Setter", es: "Setter" } }
  ] },
  { id: "account", label: { en: "Account", es: "Cuenta" }, items: [
    { tab: "settings", icon: "settings", tone: "t1", label: { en: "Settings", es: "Ajustes" } }
  ] }
];

// Core workspaces Roleflow, VAM, Caleb Wat, and Acquisition use this list, including GEO Page and AI Visibility.
// Realtor/LO workspaces use Reels, GEO Page, AI Visibility, and Billing.

const ALIASES = {
  inbox: "chats",
  pipeline: "opportunities",
  brief: "sops",
  onboarding: "sops",
  prompts: "setter",
  inbound: "setter",
  outbound: "dashboard",
  agents: "dashboard",
  overview: "dashboard",
  followups: "dashboard",
  followup: "dashboard",
  reminders: "dashboard",
  content: "dashboard",
  ctas: "dashboard",
  stats: "performance",
  reports: "performance",
  links: "settings",
  team: "settings",
  configuration: "settings",
  integrations: "settings",
  instagram: "settings",
  billing: "settings",
  controls: "settings",
  settings: "settings",
  commentvoice: "dashboard",
  voice: "dashboard",
  voicegen: "dashboard",
  "voice-gen": "dashboard",
  warmer: "dashboard",
  leadwarmer: "dashboard",
  "lead-warmer": "dashboard",
  outreacher: "dashboard"
};

export function canonicalTab(raw) {
  const name = String(raw || "").split("/")[0];
  if (!name) return "dashboard";
  if (ALIASES[name]) return ALIASES[name];
  const known = NAV_GROUPS.flatMap((group) => group.items.map((item) => item.tab)).concat(["settings"]);
  return known.includes(name) ? name : "dashboard";
}

export function navLabel(item, language) {
  const copy = item && item.label;
  if (!copy) return "";
  return copy[language] || copy.en;
}

export function readLanguage(storage) {
  try {
    const value = storage && storage.getItem("roleflow.lang");
    return value === "en" ? "en" : "es";
  } catch (_error) {
    return "es";
  }
}

export function writeLanguage(storage, language) {
  const next = language === "en" ? "en" : "es";
  try {
    if (storage) storage.setItem("roleflow.lang", next);
  } catch (_error) {
    /* private mode */
  }
  return next;
}
