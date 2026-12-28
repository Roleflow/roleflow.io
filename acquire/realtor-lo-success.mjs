/* realtor_lo onboarding, Week-1 pillars, momentum, and operator copy.
   No DOM. Client pages import this module. */

export const MODULE = "realtor_lo";
export const BUSINESS_TYPES = [
  "realtor",
  "loan_officer",
  "hvac",
  "roofing",
  "solar",
  "remodeling",
  "plumbing_electrical",
  "med_spa",
  "dental",
  "legal",
  "insurance",
  "coaching_consulting",
  "agency",
  "other"
];
export const ROLES = BUSINESS_TYPES;
export const LANGUAGES = ["en", "es", "both"];
export const PILLAR_STATUSES = ["pending", "in_progress", "live", "blocked"];
export const PLAN_TIERS = ["starter_397", "upgrade_797", "upgrade_897"];
export const PAYMENT_STATUSES = ["incomplete", "active", "past_due", "paused", "canceled"];
export const DUNNING_STATES = ["none", "day0", "day3", "day5", "paused"];
export const ONBOARDING_LINK = "https://www.roleflow.io/account/realtor-lo/";
export const SUPPORT_CONTACT = "diego@roleflow.io";

const GUARANTEE = /\b(guarantee[sd]?|guaranteed|you will (get|close|rank)|promised leads|rank #?1)\b/i;

export function normalizeLanguage(value) {
  return value === "es" ? "es" : "en";
}

export function normalizePreferredLanguage(value) {
  return LANGUAGES.includes(value) ? value : "en";
}

export function normalizeRole(value) {
  return ROLES.includes(value) ? value : "";
}

export function emptyRecord(overrides) {
  return {
    business_id: "",
    user_id: "",
    module: MODULE,
    full_name: "",
    role: "",
    business_type_other: "",
    brokerage_or_lender: "",
    nmls_number: "",
    target_county: "",
    target_city: "",
    preferred_language: "en",
    booking_link: "",
    onboarding_started_at: null,
    onboarding_completed_at: null,
    checkout_at: null,
    t0_sent_at: null,
    t6_nudge_at: null,
    t18_nudge_at: null,
    t24_escalated_at: null,
    pillar_trial_reels_status: "pending",
    pillar_dm_setter_status: "pending",
    pillar_geo_page_status: "pending",
    pillar_crm_status: "pending",
    geo_page_url: "",
    geo_ai_rank: null,
    stripe_customer_id: "",
    stripe_subscription_id: "",
    plan_tier: "starter_397",
    plan_price_cents: 39700,
    payment_status: "incomplete",
    dunning_state: "none",
    payment_failed_at: null,
    upgrade_eligible: false,
    upgrade_eligible_at: null,
    upgrade_basis: "",
    upgrade_verified_at: null,
    upgrade_offered_at: null,
    upgrade_accepted_at: null,
    upgrade_price_cents: null,
    cancellation_requested_at: null,
    cancellation_reason: "",
    cancelled_at: null,
    ...(overrides || {})
  };
}

export function firstName(fullName) {
  const part = String(fullName || "").trim().split(/\s+/)[0];
  return part || "";
}

export function isHttpsUrl(value) {
  try {
    const url = new URL(String(value || "").trim());
    return url.protocol === "https:";
  } catch (_error) {
    return false;
  }
}

export function nmlsRequired(role) {
  return role === "loan_officer";
}

export function otherBusinessRequired(role) {
  return role === "other";
}

export function companyFieldKind(role) {
  if (role === "realtor") return "brokerage";
  if (role === "loan_officer") return "lender";
  return "company";
}

export function companyLabel(role, language) {
  const copy = clientCopy(language);
  return copy[companyFieldKind(role)] || copy.company;
}

export function businessTypeLabel(record, language) {
  const copy = clientCopy(language);
  const role = normalizeRole(record && record.role);
  if (!role) return "";
  if (role === "other") {
    const custom = String((record && record.business_type_other) || "").trim();
    return custom || copy.other;
  }
  return copy[role] || role;
}

export function validateIntake(input, extras) {
  const row = { ...emptyRecord(), ...(input || {}) };
  const igStatus = extras && extras.igStatus;
  const errors = {};
  row.full_name = String(row.full_name || "").trim().slice(0, 120);
  row.role = normalizeRole(row.role);
  row.business_type_other = String(row.business_type_other || "").trim().slice(0, 120);
  row.brokerage_or_lender = String(row.brokerage_or_lender || "").trim().slice(0, 160);
  row.nmls_number = String(row.nmls_number || "").trim().slice(0, 20);
  row.target_county = String(row.target_county || "").trim().slice(0, 80);
  row.target_city = String(row.target_city || "").trim().slice(0, 80);
  row.preferred_language = normalizePreferredLanguage(row.preferred_language);
  row.booking_link = String(row.booking_link || "").trim().slice(0, 300);
  if (!row.full_name) errors.full_name = "full_name";
  if (!row.role) errors.role = "role";
  if (otherBusinessRequired(row.role) && !row.business_type_other) errors.business_type_other = "business_type_other";
  if (!row.brokerage_or_lender) errors.brokerage_or_lender = "brokerage_or_lender";
  if (nmlsRequired(row.role) && !/^\d{4,12}$/.test(row.nmls_number)) errors.nmls_number = "nmls_number";
  if (row.nmls_number && !/^\d{4,12}$/.test(row.nmls_number)) errors.nmls_number = "nmls_number";
  if (!row.target_county) errors.target_county = "target_county";
  if (!row.target_city) errors.target_city = "target_city";
  if (!isHttpsUrl(row.booking_link)) errors.booking_link = "booking_link";
  if (igStatus && igStatus !== "connected") errors.instagram = "instagram";
  return { ok: Object.keys(errors).length === 0, errors, answers: row };
}

export function missingFields(record, igStatus) {
  const check = validateIntake(record, { igStatus: igStatus || "disconnected" });
  return Object.keys(check.errors);
}

export function onboardingComplete(record, igStatus) {
  return validateIntake(record, { igStatus: igStatus || "disconnected" }).ok;
}

export function hoursSince(iso, nowMs) {
  if (!iso) return 0;
  const start = Date.parse(iso);
  if (!Number.isFinite(start)) return 0;
  return Math.max(0, ((nowMs == null ? Date.now() : nowMs) - start) / 3600000);
}

export function slaClockStart(record) {
  return (record && (record.checkout_at || record.onboarding_started_at)) || null;
}

export function slaStatus(record, nowMs) {
  const complete = Boolean(record && record.onboarding_completed_at);
  const start = slaClockStart(record);
  const hours = hoursSince(start, nowMs);
  let checkpoint = "t0";
  if (!complete && hours >= 24) checkpoint = "t24";
  else if (!complete && hours >= 18) checkpoint = "t18";
  else if (!complete && hours >= 6) checkpoint = "t6";
  const due = [];
  if (!complete && start && !record.t0_sent_at) due.push("t0");
  if (!complete && hours >= 6 && !record.t6_nudge_at) due.push("t6");
  if (!complete && hours >= 18 && !record.t18_nudge_at) due.push("t18");
  if (!complete && hours >= 24 && !record.t24_escalated_at) due.push("t24");
  return {
    complete,
    hours,
    checkpoint: complete ? "complete" : checkpoint,
    overdue: !complete && hours >= 24,
    due
  };
}

export function dunningFromFailure(failedAt, nowMs) {
  if (!failedAt) return "none";
  const hours = hoursSince(failedAt, nowMs);
  if (hours >= 120) return "paused";
  if (hours >= 120 - 24) return "day5";
  if (hours >= 72) return "day3";
  return "day0";
}

export function pillarReady(record) {
  const keys = [
    "pillar_trial_reels_status",
    "pillar_dm_setter_status",
    "pillar_geo_page_status",
    "pillar_crm_status"
  ];
  return keys.every((key) => record && record[key] === "live");
}

export function monthsActive(record, nowMs) {
  const start = slaClockStart(record);
  if (!start) return 0;
  const from = new Date(start);
  const to = new Date(nowMs == null ? Date.now() : nowMs);
  return Math.max(0, (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + (to.getUTCMonth() - from.getUTCMonth()));
}

export function upgradeReady(record, momentum, nowMs) {
  if (!record) return { eligible: false, basis: "" };
  if (monthsActive(record, nowMs) < 3) return { eligible: false, basis: "" };
  const rank = Number(record.geo_ai_rank);
  const leads = Number((momentum && momentum.geo_page_leads) || 0);
  if (Number.isFinite(rank) && rank > 0 && rank <= 6) return { eligible: true, basis: "top6_ai_rank" };
  if (leads >= 5) return { eligible: true, basis: "geo_leads_5" };
  return { eligible: false, basis: "" };
}

export function fillTemplate(template, vars) {
  return String(template || "").replace(/\{([a-z0-9_]+)\}/gi, (_all, key) => {
    const value = vars && vars[key];
    return value == null ? "" : String(value);
  });
}

export function templateVars(record, extras) {
  const extra = extras || {};
  const language = extra.language || (record && record.preferred_language) || "en";
  const area = [record && record.target_city, record && record.target_county].filter(Boolean).join(", ");
  return {
    first_name: firstName(record && record.full_name) || extra.first_name || "",
    onboarding_link: extra.onboarding_link || ONBOARDING_LINK,
    booking_link: (record && record.booking_link) || extra.booking_link || "",
    geo_page_url: (record && record.geo_page_url) || extra.geo_page_url || "",
    month: extra.month || "",
    reel_views: extra.reel_views == null ? "" : String(extra.reel_views),
    dm_conversations: extra.dm_conversations == null ? "" : String(extra.dm_conversations),
    booked_calls: extra.booked_calls == null ? "" : String(extra.booked_calls),
    geo_leads: extra.geo_leads == null ? "" : String(extra.geo_leads),
    ai_rank: record && record.geo_ai_rank != null ? String(record.geo_ai_rank) : (extra.ai_rank || ""),
    upgrade_price: extra.upgrade_price || "",
    billing_link: extra.billing_link || "",
    support_contact: SUPPORT_CONTACT,
    missing_fields: extra.missing_fields || "",
    target_area: area,
    period_end: extra.period_end || "",
    business_type: businessTypeLabel(record, language) || extra.business_type || "",
    company_name: (record && record.brokerage_or_lender) || extra.company_name || "",
    company_label: companyLabel(record && record.role, language)
  };
}

export const TEMPLATES = {
  t0_email: {
    en: {
      subject: "Welcome to Roleflow, {first_name} — let's get you set up in 24 hours",
      body: "Hi {first_name},\n\nWelcome to Roleflow! Your plan is active, and we're excited to help you get more conversations and booked calls from Instagram.\n\nTo launch everything within the next 24 hours, please complete your onboarding here:\n{onboarding_link}\n\nIt takes about 10 minutes. We'll ask for:\n- Your full name and business type ({business_type})\n- Your {company_label} (and your NMLS # if you are a Loan Officer)\n- The county or city you want to focus on\n- Connecting your Instagram account\n- Your booking link (Calendly or your Roleflow calendar)\n\nOnce that's done, our team builds and launches your Trial Reels, your bilingual Instagram DM assistant, your local visibility page, and your lead pipeline.\n\nQuestions? Just reply to this email.\n\nTalk soon,\nDiego\nRoleflow"
    },
    es: {
      subject: "Te damos la bienvenida a Roleflow, {first_name}: dejemos todo listo en 24 horas",
      body: "Hola {first_name}:\n\n¡Te damos la bienvenida a Roleflow! Tu plan ya está activo y nos encanta poder ayudarte a conseguir más conversaciones y citas desde Instagram.\n\nPara lanzar todo en las próximas 24 horas, completa tu onboarding aquí:\n{onboarding_link}\n\nTe tomará unos 10 minutos. Te pediremos:\n- Tu nombre completo y el tipo de negocio ({business_type})\n- Tu {company_label} (y tu número NMLS si eres Loan Officer)\n- El condado o la ciudad donde quieres enfocarte\n- Conectar tu cuenta de Instagram\n- Tu link para agendar citas (Calendly o tu calendario de Roleflow)\n\nCuando termines, nuestro equipo prepara y lanza tus Trial Reels, tu asistente bilingüe de DMs en Instagram, tu página de visibilidad local y tu pipeline de leads.\n\nSi tienes cualquier pregunta, solo responde a este correo.\n\nHablamos pronto,\nDiego\nRoleflow"
    }
  },
  t0_dm: {
    en: "Hi {first_name}! Welcome to Roleflow. Your plan is active. To get everything live in the next 24 hours, please finish your quick onboarding here: {onboarding_link}. It takes about 10 minutes. If you get stuck, message me here and I'll help.",
    es: "¡Hola {first_name}! Te damos la bienvenida a Roleflow. Tu plan ya está activo. Para dejar todo funcionando en las próximas 24 horas, completa tu onboarding rápido aquí: {onboarding_link}. Son unos 10 minutos. Si te trabas con algo, escríbeme por aquí y te ayudo."
  },
  t6: {
    en: "Hi {first_name}, quick reminder: your Roleflow onboarding is almost done. You still need to add: {missing_fields}. Here's the link: {onboarding_link}. Once it's complete, we start launching your system.",
    es: "Hola {first_name}, un recordatorio rápido: tu onboarding de Roleflow está casi listo. Solo falta: {missing_fields}. Aquí tienes el link: {onboarding_link}. En cuanto lo completes, empezamos a lanzar tu sistema."
  },
  t18: {
    en: "Hi {first_name}, it's Diego from Roleflow. I noticed your onboarding isn't finished yet, and I want to make sure nothing is holding you up. Is there a step that's giving you trouble, like connecting Instagram or adding your booking link?\n\nIf it's easier, we can do it together on a quick 10-minute call: {booking_link}\n\nOr you can finish it here anytime: {onboarding_link}",
    es: "Hola {first_name}, soy Diego de Roleflow. Vi que tu onboarding todavía no está terminado y quiero asegurarme de que nada te esté frenando. ¿Hay algún paso que te esté costando, como conectar Instagram o agregar tu link de citas?\n\nSi te resulta más fácil, lo hacemos juntos en una llamada rápida de 10 minutos: {booking_link}\n\nO puedes terminarlo aquí cuando quieras: {onboarding_link}"
  },
  t24: {
    en: "Hi {first_name}, Diego here. Your onboarding is still open, so I'd like to set it up with you personally. Pick any time that works today or tomorrow: {booking_link}. We'll connect Instagram, add your booking link, and confirm your target area together, usually in under 15 minutes.",
    es: "Hola {first_name}, soy Diego. Tu onboarding sigue pendiente, así que me gustaría configurarlo contigo personalmente. Elige el horario que mejor te venga hoy o mañana: {booking_link}. Conectamos Instagram, agregamos tu link de citas y confirmamos tu zona objetivo juntos, normalmente en menos de 15 minutos."
  },
  pillars_live: {
    en: {
      subject: "{first_name}, your Roleflow system is live",
      body: "Hi {first_name},\n\nGreat news: all four parts of your Roleflow system are now live.\n\n1. Trial Reels: your first Reels are scheduled and publishing to reach new local viewers.\n2. Bilingual Instagram DM assistant: it's replying to your DMs in English and Spanish and guiding interested people to book a call.\n3. Local visibility page: your page for {target_area} is published here: {geo_page_url}\n4. Lead pipeline: every new lead and booked call is tracked in your CRM. We tested it end to end.\n\nWhat we need from you this week: reply quickly when a call gets booked, and show up to those calls. We'll send you a short summary of your results at the end of the month.\n\nQuestions? Just reply here.\n\nDiego\nRoleflow"
    },
    es: {
      subject: "{first_name}, tu sistema de Roleflow ya está activo",
      body: "Hola {first_name}:\n\n¡Buenas noticias! Las cuatro partes de tu sistema de Roleflow ya están activas.\n\n1. Trial Reels: tus primeros Reels están programados y se están publicando para llegar a nuevas personas de tu zona.\n2. Asistente bilingüe de DMs en Instagram: responde tus DMs en español e inglés y guía a las personas interesadas a agendar una llamada.\n3. Página de visibilidad local: tu página para {target_area} ya está publicada aquí: {geo_page_url}\n4. Pipeline de leads: cada lead nuevo y cada cita agendada queda registrado en tu CRM. Lo probamos de principio a fin.\n\nLo que necesitamos de ti esta semana: responder rápido cuando se agende una llamada y presentarte a esas citas. Al final del mes te enviaremos un resumen corto de tus resultados.\n\nSi tienes preguntas, solo responde aquí.\n\nDiego\nRoleflow"
    }
  },
  month_summary: {
    en: {
      subject: "Your Roleflow results for {month}",
      body: "Hi {first_name},\n\nHere's a quick look at how {month} went:\n\n- Reel views: {reel_views}\n- DM conversations: {dm_conversations}\n- Booked calls: {booked_calls}\n- Leads from your local visibility page: {geo_leads}\n\nIf you have a minute, reply with how the booked calls went. It helps us tune your messages.\n\nDiego\nRoleflow"
    },
    es: {
      subject: "Tus resultados de Roleflow en {month}",
      body: "Hola {first_name}:\n\nAquí tienes un resumen rápido de cómo fue {month}:\n\n- Vistas de Reels: {reel_views}\n- Conversaciones por DM: {dm_conversations}\n- Llamadas agendadas: {booked_calls}\n- Leads desde tu página de visibilidad local: {geo_leads}\n\nSi tienes un minuto, cuéntame cómo te fue con las llamadas agendadas. Nos ayuda a ajustar tus mensajes.\n\nDiego\nRoleflow"
    }
  },
  upgrade: {
    en: {
      subject: "{first_name}, your local visibility results — and the next step",
      body: "Hi {first_name},\n\nOver the last few months, your Roleflow system has been building your presence in {target_area}. Here's where things stand:\n\n- AI visibility: {ai_rank}\n- Leads from your local visibility page: {geo_leads} this month\n- Booked calls so far: {booked_calls}\n\nBecause your results have reached this level, you're eligible for our Performance plan at {upgrade_price}/month. It puts more focus on growing and defending your local AI visibility and turning those leads into booked calls.\n\nYour current $397/month plan stays exactly as it is unless you decide to upgrade. If you'd like to talk it through, book a quick call here: {booking_link}\n\nDiego\nRoleflow"
    },
    es: {
      subject: "{first_name}, tus resultados de visibilidad local y el siguiente paso",
      body: "Hola {first_name}:\n\nDurante estos últimos meses, tu sistema de Roleflow ha ido construyendo tu presencia en {target_area}. Así están las cosas hoy:\n\n- Visibilidad en IA: {ai_rank}\n- Leads desde tu página de visibilidad local: {geo_leads} este mes\n- Llamadas agendadas hasta ahora: {booked_calls}\n\nComo tus resultados llegaron a este nivel, puedes pasar a nuestro plan Performance por {upgrade_price}/mes. Este plan se enfoca más en hacer crecer y proteger tu visibilidad local en IA y en convertir esos leads en llamadas agendadas.\n\nTu plan actual de $397/mes sigue igual a menos que decidas hacer el upgrade. Si quieres conversarlo, agenda una llamada rápida aquí: {booking_link}\n\nDiego\nRoleflow"
    }
  },
  dunning_day0: {
    en: "Hi {first_name}, we couldn't process your Roleflow payment this month. You can update your payment method here: {billing_link}. Everything stays active in the meantime. If you need help, just reply.",
    es: "Hola {first_name}, no pudimos procesar tu pago de Roleflow de este mes. Puedes actualizar tu método de pago aquí: {billing_link}. Mientras tanto, todo sigue activo. Si necesitas ayuda, solo responde."
  },
  dunning_day3: {
    en: "Hi {first_name}, a quick follow-up: your Roleflow payment is still pending. You can update it here in a minute: {billing_link}. If something isn't working on your end, tell me and I'll help.",
    es: "Hola {first_name}, te escribo para dar seguimiento: tu pago de Roleflow sigue pendiente. Puedes actualizarlo aquí en un minuto: {billing_link}. Si algo no te funciona, dime y te ayudo."
  },
  dunning_day5: {
    en: "Hi {first_name}, it's Diego. I wanted to reach out personally because your Roleflow payment still hasn't gone through. If we can't update it soon, we'll need to pause your system. Can we sort it out today? Update here: {billing_link}, or reply and I'll help.",
    es: "Hola {first_name}, soy Diego. Quería escribirte personalmente porque tu pago de Roleflow todavía no se ha procesado. Si no podemos actualizarlo pronto, tendremos que pausar tu sistema. ¿Lo resolvemos hoy? Actualízalo aquí: {billing_link}, o respóndeme y te ayudo."
  },
  cancel_ask: {
    en: "Hi {first_name}, thanks for letting me know, and I'm sorry to see you go. Before we process it, could you tell me what led to the decision? If it's something we can fix, I'd like the chance to make it right. If you'd still like to cancel, I'll confirm it and your plan will stay active until the end of your current billing period.",
    es: "Hola {first_name}, gracias por avisarme, y lamento que te vayas. Antes de procesarlo, ¿me cuentas qué te llevó a tomar esta decisión? Si es algo que podemos resolver, me gustaría tener la oportunidad de arreglarlo. Si aun así prefieres cancelar, te lo confirmo y tu plan seguirá activo hasta el final de tu periodo de facturación actual."
  },
  cancel_confirm: {
    en: "Hi {first_name}, your Roleflow plan is cancelled and won't renew. It stays active until {period_end}. Thank you for working with us.",
    es: "Hola {first_name}, tu plan de Roleflow está cancelado y no se renovará. Seguirá activo hasta el {period_end}. Gracias por confiar en nosotros."
  }
};

export function renderTemplate(id, language, record, extras) {
  const lang = normalizeLanguage(language);
  const pack = TEMPLATES[id];
  if (!pack) return "";
  const chosen = pack[lang] || pack.en;
  const vars = templateVars(record || emptyRecord(), { ...(extras || {}), language: lang });
  if (typeof chosen === "string") return fillTemplate(chosen, vars);
  return fillTemplate((chosen.subject ? chosen.subject + "\n\n" : "") + chosen.body, vars);
}

export function clientCopy(language) {
  return COPY[normalizeLanguage(language)];
}

export const COPY = {
  en: {
    title: "High-ticket business onboarding",
    lede: "Finish these steps so Roleflow can launch your system. Answers save to this workspace.",
    language: "Language",
    english: "English",
    spanish: "Español",
    progress: "Onboarding progress",
    full_name: "Full name",
    role: "Business type",
    realtor: "Realtor / Real Estate Agent",
    loan_officer: "Loan Officer (LO)",
    hvac: "HVAC",
    roofing: "Roofing",
    solar: "Solar",
    remodeling: "Home Remodeling / General Contractor",
    plumbing_electrical: "Plumbing / Electrical",
    med_spa: "Med Spa / Aesthetics",
    dental: "Dental / Cosmetic Dentistry",
    legal: "Law Firm / Legal Services",
    insurance: "Insurance Agency",
    coaching_consulting: "High-Ticket Coaching / Consulting",
    agency: "Marketing / Creative Agency",
    other: "Other High-Ticket Business",
    otherBusiness: "Describe your business",
    otherBusinessHint: "Required when you choose Other High-Ticket Business.",
    brokerage: "Brokerage",
    lender: "Lender / Brokerage",
    company: "Business / Company Name",
    nmls: "NMLS #",
    nmlsHint: "Required for Loan Officers. Used on content and page disclosures.",
    county: "Target county",
    city: "Target city",
    preferred: "Preferred language for Roleflow messages",
    both: "English and Spanish",
    instagram: "Instagram",
    igOn: "Instagram is connected for this business.",
    igOff: "Connect a professional Instagram account to continue.",
    igConnect: "Connect Instagram",
    igOpening: "Opening Instagram…",
    igRetry: "Instagram didn't open. You can try again.",
    booking: "Booking link",
    bookingHint: "Use a Calendly link or your Roleflow calendar. It must start with https://",
    save: "Save progress",
    complete: "Mark onboarding complete",
    saved: "Saved.",
    completed: "Onboarding is complete. Roleflow will open the Week-1 launch next.",
    incomplete: "Finish the required steps before marking onboarding complete.",
    signin: "Sign in to continue onboarding.",
    missingTable: "This onboarding workspace is not available yet. Ask Roleflow to finish setup.",
    start: "Start onboarding",
    startBody: "Open a high-ticket business onboarding record for this workspace.",
    pillars: "Week-1 launch tracker",
    pillarsLede: "Roleflow updates these as each part goes live. Nothing here is a results promise.",
    trial: "Trial Reels queue",
    dm: "Bilingual Instagram DM assistant",
    geo: "Hosted local visibility page",
    crm: "CRM pipeline",
    pending: "Pending",
    in_progress: "In progress",
    live: "Live",
    blocked: "Needs attention",
    geoUrl: "Page",
    momentum: "Momentum and growth summary",
    momentumLede: "Live counts from this workspace, plus any monthly snapshot Roleflow stored.",
    reelViews: "Reel views",
    dms: "DM conversations",
    booked: "Booked calls",
    geoLeads: "Local page leads",
    upgradeTitle: "Performance plan readiness",
    upgradeReady: "Your workspace meets the Month-3 review criteria. Roleflow will confirm the next step with you before any plan change.",
    upgradeWait: "Month-3 review starts after three months, and only after Roleflow verifies local visibility results.",
    noPromise: "Results vary. Roleflow does not promise income, rankings, leads, or closings.",
    panel: "Open the business panel",
    account: "Your account",
    hoursLeft: "Hours since checkout",
    sla: "24-hour setup window",
    preview: "Preview. Nothing is saved.",
    previewSaved: "Preview save checked. Nothing is stored."
  },
  es: {
    title: "Onboarding para negocios high-ticket",
    lede: "Completa estos pasos para que Roleflow lance tu sistema. Las respuestas se guardan en este espacio.",
    language: "Idioma",
    english: "English",
    spanish: "Español",
    progress: "Progreso del onboarding",
    full_name: "Nombre completo",
    role: "Tipo de negocio",
    realtor: "Agente Inmobiliario / Realtor",
    loan_officer: "Oficial de Préstamos / LO",
    hvac: "HVAC / Climatización",
    roofing: "Techos / Roofing",
    solar: "Energía Solar",
    remodeling: "Remodelación / Contratista General",
    plumbing_electrical: "Plomería / Electricidad",
    med_spa: "Med Spa / Estética",
    dental: "Clínica Dental / Odontología Estética",
    legal: "Despacho Legal / Abogados",
    insurance: "Agencia de Seguros",
    coaching_consulting: "Coaching / Consultoría High-Ticket",
    agency: "Agencia de Marketing / Creativa",
    other: "Otro negocio high-ticket",
    otherBusiness: "Describe tu negocio",
    otherBusinessHint: "Obligatorio si eliges Otro negocio high-ticket.",
    brokerage: "Brokerage / Corredora",
    lender: "Prestamista / Brokerage",
    company: "Nombre de tu negocio / empresa",
    nmls: "NMLS #",
    nmlsHint: "Obligatorio para Loan Officers. Se usa en el contenido y en los avisos de la página.",
    county: "Condado objetivo",
    city: "Ciudad objetivo",
    preferred: "Idioma preferido para los mensajes de Roleflow",
    both: "Inglés y español",
    instagram: "Instagram",
    igOn: "Instagram está conectado para este negocio.",
    igOff: "Conecta una cuenta profesional de Instagram para continuar.",
    igConnect: "Conectar Instagram",
    igOpening: "Abriendo Instagram…",
    igRetry: "Instagram no abrió. Puedes intentarlo de nuevo.",
    booking: "Link para agendar citas",
    bookingHint: "Usa un link de Calendly o tu calendario de Roleflow. Debe empezar con https://",
    save: "Guardar progreso",
    complete: "Marcar onboarding completo",
    saved: "Guardado.",
    completed: "El onboarding está completo. Roleflow abrirá el lanzamiento de la semana 1.",
    incomplete: "Termina los pasos obligatorios antes de marcar el onboarding como completo.",
    signin: "Inicia sesión para continuar el onboarding.",
    missingTable: "Este espacio de onboarding todavía no está disponible. Pide a Roleflow que termine la configuración.",
    start: "Empezar onboarding",
    startBody: "Abre un registro de onboarding high-ticket para este espacio.",
    pillars: "Seguimiento del lanzamiento de la semana 1",
    pillarsLede: "Roleflow actualiza esto cuando cada parte queda activa. Nada aquí es una promesa de resultados.",
    trial: "Cola de Trial Reels",
    dm: "Asistente bilingüe de DMs en Instagram",
    geo: "Página de visibilidad local",
    crm: "Pipeline del CRM",
    pending: "Pendiente",
    in_progress: "En progreso",
    live: "Activo",
    blocked: "Necesita atención",
    geoUrl: "Página",
    momentum: "Resumen de impulso y crecimiento",
    momentumLede: "Conteos en vivo de este espacio, más cualquier resumen mensual que Roleflow haya guardado.",
    reelViews: "Vistas de Reels",
    dms: "Conversaciones por DM",
    booked: "Llamadas agendadas",
    geoLeads: "Leads de la página local",
    upgradeTitle: "Preparación para el plan Performance",
    upgradeReady: "Tu espacio cumple los criterios de revisión del mes 3. Roleflow confirmará el siguiente paso contigo antes de cualquier cambio de plan.",
    upgradeWait: "La revisión del mes 3 empieza después de tres meses, y solo después de que Roleflow verifique los resultados de visibilidad local.",
    noPromise: "Los resultados varían. Roleflow no promete ingresos, rankings, leads ni cierres.",
    panel: "Abrir el panel del negocio",
    account: "Tu cuenta",
    hoursLeft: "Horas desde el checkout",
    sla: "Ventana de configuración de 24 horas",
    preview: "Vista previa. No se guarda nada.",
    previewSaved: "Guardado de vista previa revisado. No se almacena nada."
  }
};

export function assertClientSafe(text) {
  return !GUARANTEE.test(String(text || ""));
}

export function previewRecord(overrides) {
  return emptyRecord({
    business_id: "11111111-1111-4111-8111-111111111111",
    full_name: "Ana Ruiz",
    role: "realtor",
    brokerage_or_lender: "Ruiz Realty",
    target_county: "Harris",
    target_city: "Houston",
    preferred_language: "es",
    booking_link: "https://calendar.example/ana",
    onboarding_started_at: "2026-12-27T12:00:00Z",
    checkout_at: "2026-12-27T12:00:00Z",
    t0_sent_at: "2026-12-27T12:05:00Z",
    pillar_trial_reels_status: "in_progress",
    pillar_dm_setter_status: "pending",
    pillar_geo_page_status: "pending",
    pillar_crm_status: "live",
    payment_status: "active",
    plan_tier: "starter_397",
    ...(overrides || {})
  });
}

export function previewClients() {
  return [
    previewRecord(),
    previewRecord({
      business_id: "22222222-2222-4222-8222-222222222222",
      full_name: "Luis Ortega",
      role: "loan_officer",
      brokerage_or_lender: "Ortega Lending",
      nmls_number: "123456",
      preferred_language: "en",
      booking_link: "https://calendar.example/luis"
    }),
    previewRecord({
      business_id: "33333333-3333-4333-8333-333333333333",
      full_name: "Maya Chen",
      role: "hvac",
      brokerage_or_lender: "Chen Climate",
      preferred_language: "en",
      booking_link: "https://calendar.example/maya"
    }),
    previewRecord({
      business_id: "44444444-4444-4444-8444-444444444444",
      full_name: "Jordan Hale",
      role: "other",
      business_type_other: "Pool construction",
      brokerage_or_lender: "Hale Pools",
      preferred_language: "en",
      booking_link: "https://calendar.example/jordan"
    })
  ];
}
