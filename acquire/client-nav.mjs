export const NAV_GROUPS = [
  { id: "insights", label: { en: "Insights", es: "Información" }, items: [
    { tab: "dashboard", icon: "grid", tone: "t1", label: { en: "Dashboard", es: "Panel" } },
    { tab: "performance", icon: "trend", tone: "t3", label: { en: "Performance", es: "Rendimiento" } },
    { tab: "assistant", icon: "clipboard", tone: "t2", label: { en: "Roleflow Assistant", es: "Asistente Roleflow" } }
  ] },
  { id: "crm", label: { en: "CRM", es: "CRM" }, items: [
    { tab: "chats", icon: "inbox", tone: "t2", label: { en: "Chats", es: "Chats" } },
    { tab: "opportunities", icon: "users", tone: "t1", label: { en: "Opportunities", es: "Oportunidades" } },
    { tab: "calendar", icon: "clipboard", tone: "t4", label: { en: "Calendar", es: "Calendario" } }
  ] },
  { id: "workforce", label: { en: "Agent Workforce", es: "Equipo de agentes" }, items: [
    { tab: "setter", icon: "inbox", tone: "t2", label: { en: "Agentic Setter", es: "Setter" } },
    { tab: "reels", icon: "send", tone: "t5", label: { en: "Content Generator", es: "Generador de contenido" } },
    { tab: "visibility", icon: "trend", tone: "t3", label: { en: "AI GEO Visibility", es: "Visibilidad GEO en IA" } }
  ] },
  { id: "account", label: { en: "Account", es: "Cuenta" }, items: [
    { tab: "settings", icon: "settings", tone: "t1", label: { en: "Settings", es: "Ajustes" } }
  ] }
];

// Core workspaces Roleflow, VAM, Caleb Wat, and Acquisition use this list.
// Agent Workforce holds the DM setter, Content Generator, and AI GEO Visibility.

const ALIASES = {
  inbox: "chats",
  pipeline: "opportunities",
  brief: "dashboard",
  onboarding: "dashboard",
  sops: "dashboard",
  prompts: "setter",
  inbound: "setter",
  outbound: "dashboard",
  agents: "dashboard",
  overview: "dashboard",
  followups: "dashboard",
  followup: "dashboard",
  reminders: "dashboard",
  content: "reels",
  reels: "reels",
  geo: "visibility",
  "geo-page": "visibility",
  geo_page: "visibility",
  geopage: "visibility",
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
