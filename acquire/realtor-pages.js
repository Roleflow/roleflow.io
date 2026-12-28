import { billingBannerCopy } from "./product-module.mjs";
import { submitReelVideo } from "./realtor-reel-upload.js";

const PAGE = {
  geo: {
    en: ["GEO Page", "The local page for this market will live here. Copy is saved from onboarding."],
    es: ["Página GEO", "La página local de este mercado vivirá aquí. El texto sale del onboarding."]
  },
  visibility: {
    en: ["AI Visibility", "How assistants describe this agent or loan officer will live here."],
    es: ["Visibilidad IA", "Cómo describen los asistentes a este agente u oficial de préstamo vivirá aquí."]
  }
};

const REELS_COPY = {
  en: {
    title: "Reels",
    body: "Automated bilingual Trial Reels for this market. One new Reel is prepared every 3 days after Instagram is connected and the account qualifies.",
    market: "Market",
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
    title: "Reels",
    body: "Reels de prueba bilingües para este mercado. Se prepara un Reel nuevo cada 3 días cuando Instagram está conectado y la cuenta califica.",
    market: "Mercado",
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
  const language = (ui.state && ui.state.language) || "en";
  const copy = (PAGE[tab] || PAGE.geo)[language === "es" ? "es" : "en"];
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

export function renderRealtorReels(ui) {
  const language = (ui.state && ui.state.language) === "es" ? "es" : "en";
  const copy = REELS_COPY[language];
  const wrap = ui.el("section", { class: "acq realtor-reels", id: "realtor-reels" });
  wrap.append(ui.el("h2", { text: copy.title }));
  wrap.append(ui.el("p", { text: copy.body }));
  const market = marketLine(ui.state);
  if (market) {
    wrap.append(ui.el("p", { class: "mute", text: copy.market + ": " + market }));
  }
  const board = (ui.state && ui.state.realtorOnboarding) || {};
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
  const language = (ui.state && ui.state.language) === "es" ? "es" : "en";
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
