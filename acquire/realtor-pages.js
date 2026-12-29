import { billingBannerCopy } from "./product-module.mjs";
import { submitReelVideo } from "./realtor-reel-upload.js";
import { renderChats } from "./studio-flow.js";
import {
  activationComplete,
  activationSteps,
  businessTypeDisplay,
  instagramReady,
  isGrowthPlan,
  isStarterPlan,
  setterSwitchOn
} from "./realtor-client.mjs";

const PAGE = {
  geo: {
    en: ["Bilingual Authority Page", "The local bilingual page for this market will live here. Copy is saved from workspace setup."],
    es: ["Página de autoridad bilingüe", "La página local bilingüe de este mercado vivirá aquí. El texto sale de la configuración."]
  },
  visibility: {
    en: ["AI Visibility", "How assistants describe this business in the local market will live here."],
    es: ["Visibilidad IA", "Cómo describen los asistentes a este negocio en el mercado local vivirá aquí."]
  }
};

const REELS_COPY = {
  en: {
    title: "Content Generator",
    body: "Automated bilingual short-form Reels for this market. One new Reel is prepared every 3 days after Instagram is connected and the account qualifies.",
    market: "Local Market",
    finish: "Finish onboarding",
    connect: "Connect Instagram",
    connected: "Instagram connected",
    disconnected: "Instagram is not connected",
    recheck: "Check eligibility again",
    followers: "Followers",
    competitors: "Top local competitors",
    viral: "Mined viral Reels",
    timeline: "Upcoming and published Reels",
    pause: "Pause automation",
    resume: "Resume automation",
    skip: "Skip and regenerate",
    keyword: "Comment keyword",
    peak: "Peak local time",
    empty_comp: "Competitor lookup starts after Instagram qualifies.",
    empty_jobs: "The first Reel is queued after onboarding and a qualified Instagram connection.",
    hook: "Hook",
    insight: "Insight",
    cta: "CTA",
    upload: "Upload video (.mp4 or .mov)",
    videoUrl: "Or paste a hosted video link",
    attach: "Attach video",
    attached: "Video attached. The next check will schedule it.",
    approve: "Approve this Reel",
    approved: "Approved. The next check will schedule it.",
    mode: "Publishing",
    autopilot: "Autopilot",
    approve_first: "Approve first",
    scripted: "The script is ready. Upload the finished video to continue.",
    awaiting: "Waiting for approval before this Reel is scheduled."
  },
  es: {
    title: "Generador de contenido",
    body: "Reels cortos bilingües para este mercado. Se prepara un Reel nuevo cada 3 días cuando Instagram está conectado y la cuenta califica.",
    market: "Mercado local",
    finish: "Terminar onboarding",
    connect: "Conectar Instagram",
    connected: "Instagram conectado",
    disconnected: "Instagram no está conectado",
    recheck: "Revisar elegibilidad otra vez",
    followers: "Seguidores",
    competitors: "Competidores locales principales",
    viral: "Reels virales encontrados",
    timeline: "Reels próximos y publicados",
    pause: "Pausar automatización",
    resume: "Reanudar automatización",
    skip: "Saltar y regenerar",
    keyword: "Palabra del comentario",
    peak: "Hora pico local",
    empty_comp: "La búsqueda de competidores empieza cuando Instagram califica.",
    empty_jobs: "El primer Reel se pone en cola después del onboarding y de una conexión de Instagram calificada.",
    hook: "Gancho",
    insight: "Dato",
    cta: "Llamado",
    upload: "Subir video (.mp4 o .mov)",
    videoUrl: "O pega un enlace del video",
    attach: "Adjuntar video",
    attached: "Video adjuntado. La siguiente revisión lo programa.",
    approve: "Aprobar este Reel",
    approved: "Aprobado. La siguiente revisión lo programa.",
    mode: "Publicación",
    autopilot: "Automático",
    approve_first: "Aprobar primero",
    scripted: "El guion está listo. Sube el video terminado para continuar.",
    awaiting: "Esperando aprobación antes de programar este Reel."
  }
};

export function renderRealtorPage(ui, tab) {
  if (tab === "reels") return renderRealtorReels(ui);
  const language = (ui.state && ui.state.language) || "es";
  const copy = (PAGE[tab] || PAGE.geo)[language === "en" ? "en" : "es"];
  const wrap = ui.el("section", { class: "agent", id: "realtor-" + tab });
  wrap.append(ui.el("h2", { text: copy[0] }));
  wrap.append(ui.el("p", { text: copy[1] }));
  const onboarding = ui.state.realtorOnboarding;
  if (onboarding && onboarding.role) {
    wrap.append(ui.el("p", { class: "mute", text: (language === "es" ? "Tipo de negocio: " : "Business type: ") + businessTypeDisplay(onboarding.role, language) }));
  }
  if (onboarding && onboarding.market) {
    wrap.append(ui.el("p", { class: "mute", text: (language === "es" ? "Mercado local: " : "Local Market: ") + onboarding.market }));
  }
  if (!onboarding || !onboarding.completed_at) {
    wrap.append(ui.el("a", { class: "btn sm", href: "/account/realtor-onboarding/" }, [language === "es" ? "Terminar onboarding" : "Finish onboarding"]));
  }
  return wrap;
}

export function renderRealtorReels(ui) {
  const language = (ui.state && ui.state.language) === "en" ? "en" : "es";
  const copy = REELS_COPY[language];
  const wrap = ui.el("section", { class: "acq realtor-reels", id: "realtor-reels" });
  wrap.append(ui.el("h2", { text: copy.title }));
  wrap.append(ui.el("p", { text: copy.body }));
  const market = marketLine(ui.state);
  const board = (ui.state && ui.state.realtorOnboarding) || {};
  if (board.role) {
    wrap.append(ui.el("p", { class: "mute", text: (language === "es" ? "Tipo de negocio: " : "Business type: ") + businessTypeDisplay(board.role, language) }));
  }
  if (market) {
    wrap.append(ui.el("p", { class: "mute", text: copy.market + ": " + market }));
  }
  const success = (ui.state && ui.state.realtorSuccess) || {};
  if (!board.completed_at && !success.onboarding_completed_at) {
    wrap.append(ui.el("a", { class: "btn sm", href: "/account/realtor-onboarding/" }, [copy.finish]));
  }
  wrap.append(eligibilityCard(ui, copy, language));
  wrap.append(competitorCard(ui, copy));
  wrap.append(timelineCard(ui, copy));
  return wrap;
}

function eligibilityCard(ui, copy, language) {
  const card = ui.el("article", { class: "agent", id: "realtor-eligibility" });
  const gateway = ui.state.gatewayIg && ui.state.gatewayIg.status === "connected" ? ui.state.gatewayIg : null;
  const legacy = ui.state.ig && ui.state.ig.status === "connected" ? ui.state.ig : null;
  const ig = gateway || legacy;
  const pipeline = ui.state.realtorPipeline || {};
  card.append(ui.el("h3", { text: ig ? copy.connected : copy.disconnected }));
  if (ig && ig.username) card.append(ui.el("p", { text: "@" + String(ig.username).replace(/^@/, "") }));
  if (pipeline.followers_count != null) {
    card.append(ui.el("p", { class: "mute", text: copy.followers + ": " + pipeline.followers_count }));
  }
  const notice = eligibilityText(pipeline.eligibility, language);
  if (notice) card.append(ui.el("p", { class: "banner gold", role: "status", text: notice }));
  if (ui.state.canEdit) {
    const row = ui.el("div", { class: "filters" });
    if (!ig) {
      row.append(ui.button(copy.connect, () => connectInstagram(ui)));
    } else {
      row.append(ui.button(copy.recheck, () => reelAction(ui, { action: "recheck", language })));
    }
    row.append(ui.button(pipeline.automation_paused ? copy.resume : copy.pause, () => {
      reelAction(ui, { action: pipeline.automation_paused ? "resume" : "pause" });
    }));
    const mode = pipeline.publish_mode === "approve_first" ? "approve_first" : "autopilot";
    row.append(ui.button(copy.mode + ": " + (mode === "approve_first" ? copy.approve_first : copy.autopilot), () => {
      reelAction(ui, { action: "set_mode", publish_mode: mode === "approve_first" ? "autopilot" : "approve_first" });
    }));
    card.append(row);
  }
  return card;
}

function competitorCard(ui, copy) {
  const card = ui.el("article", { class: "agent", id: "realtor-competitors" });
  card.append(ui.el("h3", { text: copy.competitors }));
  const competitors = ui.state.realtorCompetitors || [];
  if (!competitors.length) card.append(ui.el("p", { class: "mute", text: copy.empty_comp }));
  competitors.forEach((row) => {
    card.append(ui.el("p", { text: "#" + row.rank + " @" + row.handle + (row.display_name ? " · " + row.display_name : "") }));
  });
  card.append(ui.el("h3", { text: copy.viral }));
  const viral = ui.state.realtorViral || [];
  if (!viral.length) card.append(ui.el("p", { class: "mute", text: copy.empty_comp }));
  viral.forEach((row) => {
    const line = "@" + row.competitor_handle + " · " + (row.views || 0) + " views · " + (row.comments || 0) + "/" + (row.likes || 0);
    card.append(ui.el("p", { text: line }));
    if (row.hook) card.append(ui.el("p", { class: "mute", text: row.hook }));
  });
  return card;
}

function timelineCard(ui, copy) {
  const card = ui.el("article", { class: "agent", id: "realtor-reel-timeline" });
  card.append(ui.el("h3", { text: copy.timeline }));
  const jobs = ui.state.realtorJobs || [];
  if (!jobs.length) card.append(ui.el("p", { class: "mute", text: copy.empty_jobs }));
  jobs.forEach((job) => {
    const item = ui.el("article", { class: "voice-card" });
    const script = job.script || {};
    item.append(ui.el("strong", { text: (job.status || "") + (job.dm_keyword ? " · " + copy.keyword + " " + job.dm_keyword : "") }));
    if (script.hook) item.append(ui.el("p", { text: copy.hook + ": " + script.hook }));
    if (script.insight) item.append(ui.el("p", { text: copy.insight + ": " + script.insight }));
    if (script.cta) item.append(ui.el("p", { text: copy.cta + ": " + script.cta }));
    if (job.scheduled_local) item.append(ui.el("p", { class: "mute", text: copy.peak + ": " + job.scheduled_local + " " + (job.timezone || "") }));
    if (job.status === "scripted" || job.status === "rendering") {
      item.append(ui.el("p", { class: "mute", text: copy.scripted }));
      if (ui.state.canEdit) item.append(attachForm(ui, job, copy));
    }
    if (job.render_url) {
      const video = ui.el("video", { controls: true, src: job.render_url, playsinline: true });
      video.style.width = "100%";
      video.style.maxWidth = "280px";
      item.append(video);
    }
    const mode = (ui.state.realtorPipeline && ui.state.realtorPipeline.publish_mode) === "approve_first" ? "approve_first" : "autopilot";
    if (job.status === "rendered" && mode === "approve_first" && !job.approved_at) {
      item.append(ui.el("p", { class: "mute", text: copy.awaiting }));
      if (ui.state.canEdit) item.append(ui.button(copy.approve, () => reelAction(ui, { action: "approve", job_id: job.id })));
    }
    if (ui.state.canEdit && ["queued", "scripting", "scripted", "rendering", "rendered", "scheduled", "failed", "paused"].includes(job.status)) {
      item.append(ui.button(copy.skip, () => reelAction(ui, { action: "skip", job_id: job.id })));
    }
    card.append(item);
  });
  return card;
}

function marketLine(state) {
  const onboarding = (state && state.realtorOnboarding) || {};
  const success = (state && state.realtorSuccess) || {};
  if (onboarding.market) return onboarding.market;
  return [success.target_city, success.target_county].filter(Boolean).join(", ");
}

function attachForm(ui, job, copy) {
  const file = ui.el("input", {
    type: "file",
    accept: "video/mp4,video/quicktime,.mp4,.mov",
    id: "reel-file-" + job.id
  });
  const url = ui.el("input", {
    type: "url",
    placeholder: "https://",
    id: "reel-url-" + job.id
  });
  const form = ui.el("form", { class: "reel-attach", "data-job": job.id }, [
    ui.el("label", { text: copy.upload }, [file]),
    ui.el("label", { text: copy.videoUrl }, [url]),
    ui.button(copy.attach, null, "submit")
  ]);
  if (form.addEventListener) {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const picked = file.files && file.files[0];
      submitAttachedVideo(ui, job, picked, url.value);
    });
  }
  return form;
}

async function submitAttachedVideo(ui, job, file, videoUrl) {
  const language = (ui.state && ui.state.language) === "en" ? "en" : "es";
  const copy = REELS_COPY[language];
  const saved = await submitReelVideo({
    supabase: ui.state.supabase,
    businessId: ui.state.businessId,
    jobId: job.id,
    file,
    videoUrl,
    language
  });
  if (!saved.ok) {
    ui.toast(saved.error || "Could not update that Reel.", "bad");
    return;
  }
  ui.toast(copy.attached);
  if (ui.bootBusiness) await ui.bootBusiness(ui.state.businessId);
  if (ui.paint) ui.paint();
}

function eligibilityText(status, language) {
  const es = language === "es";
  if (status === "ineligible_under_200_followers") {
    return es
      ? "Las cuentas con menos de 200 seguidores no califican para Reels de prueba automáticos. Cuando llegues a 200, vuelve a revisar la elegibilidad."
      : "Accounts under 200 followers do not qualify for automated Trial Reels. Once you reach 200, check eligibility again.";
  }
  if (status === "followers_unknown") {
    return es
      ? "Todavía no pudimos leer el número de seguidores. Vuelve a revisar la elegibilidad."
      : "We could not read the follower count yet. Check eligibility again.";
  }
  if (status === "qualified") {
    return es
      ? "Esta cuenta tiene 200 o más seguidores y puede activar Reels de prueba."
      : "This account has 200 or more followers and can run Trial Reels.";
  }
  return "";
}

async function connectInstagram(ui) {
  const invoked = await ui.state.supabase.functions.invoke("ig-connect-start", {
    body: { business_id: ui.state.businessId }
  });
  const authUrl = invoked.data && invoked.data.authUrl;
  if (authUrl && String(authUrl).startsWith("https://")) {
    location.assign(authUrl);
    return;
  }
  ui.toast((invoked.data && invoked.data.error) || "Instagram didn't open. You can try again from the panel.", "bad");
}

async function reelAction(ui, body) {
  const invoked = await ui.state.supabase.functions.invoke("realtor-reels", {
    body: { business_id: ui.state.businessId, ...body }
  });
  if (!invoked.data || invoked.data.ok !== true) {
    ui.toast((invoked.data && invoked.data.error) || "Could not update Reels.", "bad");
    return;
  }
  if (ui.bootBusiness) await ui.bootBusiness(ui.state.businessId);
  if (ui.paint) ui.paint();
}

export function renderRealtorBilling(ui) {
  const language = (ui.state && ui.state.language) || "es";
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
  const text = billingBannerCopy(ui.state.realtorBanner, (ui.state && ui.state.language) || "es");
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
  if (isStarterPlan(billing) || billing.active_plan === "intro_397" || billing.intro_plan === "intro_397") {
    return (es ? "Estado: " : "Status: ") + status + (es ? " · $397/mes" : " · $397/mo");
  }
  const next = billing.month3_option === "share_10"
    ? (es ? "Mes 3+: 10% de ventas" : "Month 3+: 10% of sales")
    : (es ? "Mes 3+: $797/mes" : "Month 3+: $797/mo");
  return (es ? "Estado: " : "Status: ") + status + " · " + next;
}

function planSwitch(ui, es) {
  const form = ui.el("form", { class: "agent", id: "realtor-plan-switch" });
  const select = ui.el("select", { id: "realtor-plan" });
  const starter = isStarterPlan(ui.state && ui.state.realtorBilling);
  const options = starter
    ? [["intro_397", "$397/mo"], ["intro_497", "$497/mo"]]
    : [
      ["intro_397", "$397/mo"],
      ["intro_497", "$497/mo"],
      ["flat_797", "$797/mo"],
      ["share_10", es ? "10% de ventas" : "10% of sales"]
    ];
  options.forEach(([value, label]) => select.append(ui.el("option", { value, text: label })));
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

const ACTIVATE = {
  en: {
    title: "Activate this workspace",
    instagram: "Connect Instagram",
    setter: "Review and turn ON the DM SDR Agent",
    reel: "Approve or upload the first Trial Reel (200+ followers)",
    geo: "Preview the live Bilingual Authority Page",
    done: "Done",
    open: "Open"
  },
  es: {
    title: "Activa este espacio",
    instagram: "Conecta Instagram",
    setter: "Revisa y enciende el Agente SDR de DM",
    reel: "Aprueba o sube el primer Reel de prueba (200+ seguidores)",
    geo: "Previsualiza la página de autoridad bilingüe en vivo",
    done: "Listo",
    open: "Abrir"
  }
};

export function renderRealtorActivation(ui) {
  if (activationComplete(ui.state)) return null;
  const language = (ui.state && ui.state.language) === "en" ? "en" : "es";
  const copy = ACTIVATE[language];
  const wrap = ui.el("section", { class: "agent realtor-activate", id: "realtor-activation" });
  wrap.append(ui.el("h2", { text: copy.title }));
  const list = ui.el("ol", { class: "realtor-activate-list" });
  activationSteps(ui.state).forEach((step, index) => {
    const item = ui.el("li", { class: step.done ? "done" : "" });
    item.append(ui.el("span", { text: (index + 1) + ". " + copy[step.id] }));
    item.append(ui.el("span", { class: "mute", text: step.done ? copy.done : copy.open }));
    if (!step.done && ui.go) {
      const button = ui.button(copy.open, () => ui.go(step.tab));
      item.append(button);
    }
    list.append(item);
  });
  wrap.append(list);
  return wrap;
}

export function renderRealtorPlanGate(ui, kind) {
  const language = (ui.state && ui.state.language) === "en" ? "en" : "es";
  const es = language === "es";
  const wrap = ui.el("section", { class: "agent", id: "realtor-plan-gate" });
  wrap.append(ui.el("h2", { text: kind === "visibility" ? (es ? "Visibilidad IA" : "AI Visibility") : (es ? "Página de autoridad bilingüe" : "Bilingual Authority Page") }));
  wrap.append(ui.el("p", {
    text: es
      ? "Local GEO y Visibilidad IA forman parte del plan Growth de $497/mes."
      : "Local GEO and AI Visibility are part of the $497/mo Growth plan."
  }));
  wrap.append(ui.el("a", { class: "btn", href: "#billing", text: es ? "Ir a facturación" : "Go to Billing" }));
  wrap.append(ui.el("a", { class: "btn ghost", href: "/pricing/", text: es ? "Ver precios" : "See pricing" }));
  return wrap;
}

export function realtorHasGrowth(ui) {
  return isGrowthPlan(ui.state && ui.state.realtorBilling);
}

const DM_COPY = {
  en: {
    title: "DM SDR Agent",
    lede: "Review the prompt, keep one qualifying question per turn, then turn the agent on after Instagram is connected.",
    on: "DM Setter ON",
    off: "DM Setter OFF",
    turnOn: "Turn ON",
    turnOff: "Turn OFF",
    prompt: "System prompt",
    booking: "Booking link",
    save: "Save prompt and booking link",
    saved: "Prompt and booking link saved.",
    guide: "Ask one qualifying question per turn. When the person is qualified, send only the booking link. Do not promise income, rankings, or closings.",
    needIg: "Connect Instagram before turning the DM SDR Agent on.",
    needPrompt: "Save a system prompt before turning the DM SDR Agent on.",
    chats: "Live DM conversations and leads"
  },
  es: {
    title: "Agente SDR de DM",
    lede: "Revisa el prompt, mantén una pregunta de calificación por turno y enciende el agente cuando Instagram esté conectado.",
    on: "Setter de DM ENCENDIDO",
    off: "Setter de DM APAGADO",
    turnOn: "Encender",
    turnOff: "Apagar",
    prompt: "Prompt del sistema",
    booking: "Enlace de agenda",
    save: "Guardar prompt y enlace",
    saved: "Prompt y enlace guardados.",
    guide: "Haz una pregunta de calificación por turno. Cuando la persona esté calificada, envía solo el enlace de agenda. No prometas ingresos, rankings ni cierres.",
    needIg: "Conecta Instagram antes de encender el Agente SDR de DM.",
    needPrompt: "Guarda un prompt del sistema antes de encender el Agente SDR de DM.",
    chats: "Conversaciones y leads de DM en vivo"
  }
};

export function renderRealtorDm(ui) {
  const language = (ui.state && ui.state.language) === "en" ? "en" : "es";
  const copy = DM_COPY[language];
  const wrap = ui.el("section", { class: "acq realtor-dm", id: "realtor-dm" });
  wrap.append(ui.el("h2", { text: copy.title }));
  wrap.append(ui.el("p", { text: copy.lede }));
  const onboarding = ui.state.realtorOnboarding || {};
  if (onboarding.role) {
    wrap.append(ui.el("p", { class: "mute", text: (language === "es" ? "Tipo de negocio: " : "Business type: ") + businessTypeDisplay(onboarding.role, language) }));
  }
  if (onboarding.company) {
    wrap.append(ui.el("p", { class: "mute", text: (language === "es" ? "Empresa / marca: " : "Company / Brand: ") + onboarding.company }));
  }
  wrap.append(dmSwitchCard(ui, copy));
  wrap.append(dmEditorCard(ui, copy));
  wrap.append(ui.el("h3", { text: copy.chats }));
  wrap.append(renderChats(ui));
  return wrap;
}

function dmSwitchCard(ui, copy) {
  const on = setterSwitchOn(ui.state.agentSwitches);
  const card = ui.el("article", { class: "agent", id: "realtor-dm-switch" });
  card.append(ui.el("p", { class: on ? "integration-status on" : "integration-status", role: "status", text: on ? copy.on : copy.off }));
  if (ui.state.canEdit) {
    card.append(ui.button(on ? copy.turnOff : copy.turnOn, () => toggleRealtorSetter(ui, !on, copy)));
  }
  return card;
}

function dmEditorCard(ui, copy) {
  const card = ui.el("article", { class: "agent", id: "realtor-dm-editor" });
  card.append(ui.el("p", { class: "mute", text: copy.guide }));
  const booking = ui.el("input", {
    id: "realtor-booking-link",
    type: "url",
    value: (ui.state.realtorOnboarding && ui.state.realtorOnboarding.booking_link)
      || (ui.state.settings && ui.state.settings.booking_fallback_url)
      || ui.state.bookingLink
      || ""
  });
  const prompt = ui.el("textarea", { id: "realtor-setter-prompt", rows: "14" });
  prompt.value = ui.state.setterDraft != null ? ui.state.setterDraft : (ui.state.setterPrompt || "");
  prompt.addEventListener("input", () => { ui.state.setterDraft = prompt.value; });
  card.append(ui.el("label", { text: copy.booking }, [booking]));
  card.append(ui.el("label", { text: copy.prompt }, [prompt]));
  if (ui.state.canEdit) {
    card.append(ui.button(copy.save, () => saveRealtorDm(ui, prompt.value, booking.value, copy)));
  }
  return card;
}

async function saveRealtorDm(ui, promptBody, bookingLink, copy) {
  const body = String(promptBody || "").trim();
  const link = String(bookingLink || "").trim();
  if (!body) {
    ui.toast(copy.needPrompt, "bad");
    return;
  }
  if (link && !/^https:\/\//i.test(link)) {
    ui.toast(copy.booking, "bad");
    return;
  }
  const promptSaved = await ui.state.supabase.from("acq_agent_prompts").upsert({
    business_id: ui.state.businessId,
    agent_key: "setter",
    body,
    tested_at: null,
    updated_at: new Date().toISOString()
  });
  if (promptSaved.error) {
    ui.toast(promptSaved.error.message, "bad");
    return;
  }
  if (link) {
    await ui.state.supabase.from("acq_realtor_onboarding").update({ booking_link: link, updated_at: new Date().toISOString() }).eq("business_id", ui.state.businessId);
    if (ui.saveBookingLink) await ui.saveBookingLink(link);
  }
  ui.state.setterPrompt = body;
  ui.state.setterDraft = body;
  ui.toast(copy.saved);
  if (ui.bootBusiness) await ui.bootBusiness(ui.state.businessId);
  if (ui.paint) ui.paint();
}

async function toggleRealtorSetter(ui, enabled, copy) {
  if (enabled) {
    if (!instagramReady(ui.state)) {
      ui.toast(copy.needIg, "bad");
      return;
    }
    if (!String(ui.state.setterPrompt || "").trim()) {
      ui.toast(copy.needPrompt, "bad");
      return;
    }
  }
  const saved = await ui.state.supabase.from("acq_agent_switches").upsert({
    business_id: ui.state.businessId,
    agent_key: "setter",
    enabled: enabled === true,
    updated_at: new Date().toISOString()
  });
  if (saved.error) {
    ui.toast(saved.error.message, "bad");
    return;
  }
  if (enabled) {
    await ui.state.supabase.from("acq_dm_controls").upsert({
      business_id: ui.state.businessId,
      enabled: true,
      updated_at: new Date().toISOString()
    });
  }
  ui.state.agentSwitches = (ui.state.agentSwitches || []).filter((row) => row.agent_key !== "setter").concat([{ agent_key: "setter", enabled: enabled === true }]);
  if (ui.bootBusiness) await ui.bootBusiness(ui.state.businessId);
  if (ui.paint) ui.paint();
}
