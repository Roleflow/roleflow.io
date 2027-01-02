// AI GEO Visibility: score, query-by-engine table, checklist, hosted page, and tracked prompts.

import { getSupabase, isConfigured } from "../auth/supabase.js";
import { visibilitySettingsFrom } from "../geo/geo-defaults.js";
import { defaultCountyPrompts, month3Status } from "../geo/geo-visibility.js";
import { resolveFaqs } from "../geo/geo-faq.js";
import { pageUrl } from "../geo/geo-slug.js";
import { renderGeoPagePanel } from "./geo-page-panel.js";
import { renderGeoAutopilotPanel } from "./geo-autopilot-panel.js";
import {
  enginesMentioningBrand,
  hostedPageStatus,
  instagramConnected,
  lastScanAt,
  latestRunResults,
  planBadge,
  priorityChecklist,
  queryEngineRows,
  trackedQueryCount,
  visibilityScorePercent
} from "./ai-geo-visibility-model.mjs";

const COPY = {
  en: {
    title: "AI GEO Visibility",
    lede: "See whether AI engines mention this business, then update the hosted page and tracked prompts from the same screen.",
    missing: "Visibility tables are not applied yet. Apply the Phase 4 migration, then reload.",
    empty: "No visibility check has run yet. Run a check to fill this table from stored answers.",
    run: "Run Visibility Check",
    running: "Running the visibility check.",
    ran: "Visibility check finished.",
    lastScan: "Last scan",
    never: "No scan yet",
    score: "Overall Visibility Score",
    engines: "AI Engines Mentioning Brand",
    queries: "Tracked Queries / Prompts",
    hosted: "Hosted Page Status",
    published: "Published",
    draft: "Draft",
    missingPage: "Not created",
    openPage: "Open hosted page",
    breakdown: "Query-by-engine breakdown",
    query: "Tracked query",
    citation: "Citation / rank",
    mentioned: "Mentioned",
    absent: "Not mentioned",
    unconfigured: "Not configured",
    unscanned: "Not scanned",
    error: "Error",
    capped: "Budget capped",
    checklist: "Priority improvements",
    done: "Done",
    open: "Open",
    hostedTab: "Public AI Profile / Hosted Page",
    promptsTab: "Tracked prompts",
    autopilotTab: "GEO Autopilot",
    overviewTab: "Overview",
    promptsLede: "These prompts are sent to each configured AI engine during a visibility check.",
    promptPlaceholder: "Add a tracked query",
    addPrompt: "Add prompt",
    savePrompts: "Save tracked prompts",
    promptsSaved: "Tracked prompts saved.",
    previewSave: "Preview does not write tracked prompt changes.",
    promptNeed: "Keep between 4 and 20 tracked prompts.",
    month3pre: "Month 3+ tracking starts after 12 weekly checks.",
    month3track: "Month 3+ window is open. Website-sourced closed sales stay with the hosted page.",
    month3review: "Month 3+ window is open and recent weeks meet the Top-5 rule. Review the website-sales option with current closed volume.",
    history: "Weekly history",
    week: "Week",
    result: "Result",
    models: "Models in top 5",
    pass: "Pass",
    fail: "Below threshold",
    noRank: "No rank stored",
    rank: "Rank",
    loading: "Loading."
  },
  es: {
    title: "Visibilidad GEO en IA",
    lede: "Mira si los motores de IA mencionan este negocio y actualiza la página hospedada y las consultas desde la misma pantalla.",
    missing: "Las tablas de visibilidad todavía no están aplicadas. Aplique la migración de la fase 4 y recargue.",
    empty: "Todavía no hay una revisión de visibilidad. Corre una revisión para llenar esta tabla con respuestas guardadas.",
    run: "Correr revisión de visibilidad",
    running: "Corriendo la revisión de visibilidad.",
    ran: "La revisión de visibilidad terminó.",
    lastScan: "Última revisión",
    never: "Sin revisión todavía",
    score: "Puntaje general de visibilidad",
    engines: "Motores de IA que mencionan la marca",
    queries: "Consultas rastreadas",
    hosted: "Estado de la página hospedada",
    published: "Publicada",
    draft: "Borrador",
    missingPage: "Sin crear",
    openPage: "Abrir página hospedada",
    breakdown: "Desglose por consulta y motor",
    query: "Consulta rastreada",
    citation: "Cita / puesto",
    mentioned: "Mencionada",
    absent: "No mencionada",
    unconfigured: "Sin configurar",
    unscanned: "Sin revisar",
    error: "Error",
    capped: "Tope de presupuesto",
    checklist: "Mejoras prioritarias",
    done: "Listo",
    open: "Pendiente",
    hostedTab: "Perfil público de IA / página hospedada",
    promptsTab: "Consultas rastreadas",
    autopilotTab: "Autopilot GEO",
    overviewTab: "Resumen",
    promptsLede: "Estas consultas se envían a cada motor de IA configurado durante una revisión de visibilidad.",
    promptPlaceholder: "Agrega una consulta rastreada",
    addPrompt: "Agregar consulta",
    savePrompts: "Guardar consultas rastreadas",
    promptsSaved: "Consultas rastreadas guardadas.",
    previewSave: "La vista previa no guarda cambios de las consultas rastreadas.",
    promptNeed: "Mantén entre 4 y 20 consultas rastreadas.",
    month3pre: "El seguimiento del mes 3+ empieza después de 12 revisiones semanales.",
    month3track: "La ventana del mes 3+ está abierta. Las ventas cerradas del sitio siguen con la página hospedada.",
    month3review: "La ventana del mes 3+ está abierta y las semanas recientes cumplen la regla del top 5. Revise la opción de ventas del sitio con el volumen cerrado actual.",
    history: "Historial semanal",
    week: "Semana",
    result: "Resultado",
    models: "Modelos en el top 5",
    pass: "Aprobado",
    fail: "Bajo el umbral",
    noRank: "Sin puesto guardado",
    rank: "Puesto",
    loading: "Cargando."
  }
};

export function renderAiVisibilityPanel(ui, options) {
  const language = ui.language ? ui.language() : ((ui.state && ui.state.language) === "en" ? "en" : "es");
  const copy = COPY[language] || COPY.en;
  const editable = Boolean(options && options.editable);
  const root = ui.el("section", { class: "ai-geo", id: "ai-geo-visibility" });
  const body = ui.el("div", { class: "ai-geo-body" });
  body.append(ui.el("p", { class: "note", text: copy.loading }));
  root.append(body);
  loadVisibility(ui, root, body, copy, language, editable);
  return root;
}

async function loadVisibility(ui, root, body, copy, language, editable) {
  const businessId = ui.state && ui.state.businessId;
  const local = emptyWorkspace(ui);
  if (!businessId || !isConfigured() || (ui.state && ui.state.preview)) {
    paintVisibility(ui, root, body, copy, language, editable, local);
    return;
  }
  const sb = getSupabase();
  const [settings, scores, results, runs, pages, templates] = await Promise.all([
    sb.from("ai_visibility_settings").select("*").eq("business_id", businessId).maybeSingle(),
    sb.from("ai_visibility_weekly_scores").select("*").eq("business_id", businessId).order("week_start", { ascending: true }),
    sb.from("ai_visibility_results").select("run_id, model, in_top_n, mentioned, status, prompt, rank, created_at").eq("business_id", businessId).order("created_at", { ascending: false }).limit(120),
    sb.from("ai_visibility_runs").select("id, week_start, status, finished_at, started_at, created_at").eq("business_id", businessId).order("created_at", { ascending: false }).limit(12),
    sb.from("geo_pages").select("*").eq("business_id", businessId).order("updated_at", { ascending: false }).limit(1),
    sb.from("ai_visibility_prompt_templates").select("*").eq("business_id", businessId).order("sort_order")
  ]);
  if (scores.error) {
    body.replaceChildren(ui.el("p", { class: "note", text: copy.missing }));
    paintHeader(ui, root, copy, language, editable, local);
    return;
  }
  const page = pages.data && pages.data[0] ? pages.data[0] : null;
  let faqs = [];
  if (page) {
    const faqRows = await sb.from("geo_faq_items").select("*").eq("page_id", page.id).order("sort_order");
    faqs = resolveFaqs(page, { faqs: (faqRows.data && faqRows.data.length) ? faqRows.data : page.faqs });
  }
  const cfg = visibilitySettingsFrom(settings.data || {});
  const fallback = defaultCountyPrompts({
    city: (settings.data && settings.data.city) || (page && page.city) || "",
    county: (settings.data && settings.data.county) || (page && page.county) || "",
    role: (settings.data && settings.data.business_type) || (page && page.business_type) || (settings.data && settings.data.role) || (page && page.role) || "business",
    business_type: (settings.data && settings.data.business_type) || (page && page.business_type) || "",
    state: (settings.data && settings.data.state) || (page && page.state) || ""
  }, cfg.promptCount);
  const savedPrompts = (templates.data || []).filter((row) => row && row.enabled !== false);
  paintVisibility(ui, root, body, copy, language, editable, {
    settings: settings.data || null,
    scores: scores.data || [],
    results: results.data || [],
    runs: runs.data || [],
    page,
    faqs,
    templates: savedPrompts,
    fallbackPrompts: fallback,
    billing: ui.state && ui.state.realtorBilling,
    instagramConnected: instagramConnected(ui.state)
  });
}

function emptyWorkspace(ui) {
  return {
    settings: null,
    scores: [],
    results: [],
    runs: [],
    page: null,
    faqs: [],
    templates: [],
    fallbackPrompts: [],
    billing: ui.state && ui.state.realtorBilling,
    instagramConnected: instagramConnected(ui.state)
  };
}

function paintVisibility(ui, root, body, copy, language, editable, data) {
  paintHeader(ui, root, copy, language, editable, data);
  body.replaceChildren();
  const latestRun = (data.runs || [])[0] || null;
  const latestResults = latestRunResults(data.results, latestRun && latestRun.id);
  const hasScan = Boolean((data.scores && data.scores.length) || latestResults.length);
  const score = hasScan ? visibilityScorePercent(latestResults) : null;
  const engines = enginesMentioningBrand(hasScan ? latestResults : []);
  const prompts = promptList(data);
  const queryCount = trackedQueryCount(data.templates, data.settings, prompts);
  const hosted = hostedPageStatus(data.page);
  const live = data.page && data.page.city_slug && data.page.name_slug ? pageUrl(data.page.city_slug, data.page.name_slug) : "";

  if (data.settings || (data.scores && data.scores.length)) {
    const cfg = visibilitySettingsFrom(data.settings || {});
    const month3 = month3Status(data.settings && data.settings.started_at, data.scores || [], cfg);
    const banner = ui.el("div", { class: "banner gold", role: "status" });
    banner.append(ui.el("p", { text: month3.banner === "month3_option_review" ? copy.month3review : month3.banner === "month3_tracking" ? copy.month3track : copy.month3pre }));
    body.append(banner);
  }

  const kpis = ui.el("div", { class: "ai-geo-kpis" });
  kpis.append(kpi(ui, copy.score, score == null ? "--" : score + "%"));
  kpis.append(kpi(ui, copy.engines, engines.mentioned == null ? "-- / " + engines.total : engines.mentioned + " / " + engines.total));
  kpis.append(kpi(ui, copy.queries, queryCount ? String(queryCount) : "--"));
  const hostedCard = kpi(ui, copy.hosted, hosted.id === "published" ? copy.published : hosted.id === "draft" ? copy.draft : copy.missingPage);
  if (live) {
    hostedCard.append(ui.el("a", { class: "ai-geo-open", href: live, target: "_blank", rel: "noopener", text: copy.openPage }));
  }
  kpis.append(hostedCard);
  body.append(kpis);

  body.append(sectionHead(ui, copy.breakdown));
  const rows = queryEngineRows(prompts, hasScan ? latestResults : []);
  body.append(queryTable(ui, copy, rows, hasScan));

  body.append(sectionHead(ui, copy.checklist));
  body.append(checklist(ui, copy, language, priorityChecklist({
    page: data.page,
    faqs: data.faqs,
    instagramConnected: data.instagramConnected,
    hasScan
  })));

  if (data.scores && data.scores.length) {
    body.append(sectionHead(ui, copy.history));
    body.append(historyTable(ui, copy, data.scores));
  }

  body.append(configTabs(ui, copy, language, editable, data, prompts));
}

function paintHeader(ui, root, copy, language, editable, data) {
  const existing = root.querySelector(".ai-geo-head");
  if (existing) existing.remove();
  const head = ui.el("header", { class: "ai-geo-head" });
  const titles = ui.el("div", { class: "ai-geo-titles" });
  titles.append(ui.el("h2", { text: copy.title }));
  titles.append(ui.el("p", { class: "lede", text: copy.lede }));
  const meta = ui.el("div", { class: "ai-geo-meta" });
  const badge = planBadge(data.billing);
  if (badge.id) meta.append(ui.el("span", { class: "status-pill " + (badge.id === "growth" ? "on" : "wait"), text: language === "es" ? badge.es : badge.en }));
  const scanned = lastScanAt(data.runs, data.scores);
  meta.append(ui.el("span", { class: "ai-geo-scan", text: copy.lastScan + ": " + (scanned ? formatScan(scanned, language) : copy.never) }));
  titles.append(meta);
  head.append(titles);
  if (editable && ui.state && ui.state.canEdit) {
    const run = ui.button(copy.run, () => runCheck(ui, root, copy));
    run.classList.add("ai-geo-run");
    head.append(run);
  }
  root.prepend(head);
}

function promptList(data) {
  if (data.templates && data.templates.length) return data.templates;
  return data.fallbackPrompts || [];
}

function kpi(ui, label, value) {
  const card = ui.el("article", { class: "kpi ai-geo-kpi" });
  card.append(ui.el("span", { text: label }));
  card.append(ui.el("strong", { text: value }));
  return card;
}

function sectionHead(ui, text) {
  return ui.el("h3", { class: "ai-geo-section", text });
}

function queryTable(ui, copy, rows, hasScan) {
  const wrap = ui.el("div", { class: "table-wrap" });
  const table = ui.el("table", { class: "leads ai-geo-table" });
  const head = ui.el("tr");
  [copy.query, "Claude", "Gemini", "ChatGPT", copy.citation].forEach((label) => head.append(ui.el("th", { text: label })));
  table.append(head);
  if (!rows.length) {
    const tr = ui.el("tr");
    const td = ui.el("td", { colspan: "5", text: copy.empty });
    tr.append(td);
    table.append(tr);
  }
  rows.forEach((row) => {
    const tr = ui.el("tr");
    tr.append(ui.el("td", { text: row.prompt }));
    const byId = {};
    row.engines.forEach((engine) => { byId[engine.model] = engine; });
    ["anthropic", "gemini", "openai"].forEach((id) => {
      const engine = byId[id] || { id: hasScan ? "unscanned" : "unscanned" };
      const td = ui.el("td");
      td.append(pill(ui, copy, engine.id));
      tr.append(td);
    });
    tr.append(ui.el("td", { text: citationText(copy, row) }));
    table.append(tr);
  });
  wrap.append(table);
  return wrap;
}

function citationText(copy, row) {
  const ranks = row.engines
    .filter((engine) => engine.mentioned && engine.rank)
    .map((engine) => engine.label + " " + copy.rank.toLowerCase() + " " + engine.rank);
  if (ranks.length) return ranks.join(", ");
  if (row.engines.some((engine) => engine.mentioned)) return copy.mentioned;
  if (row.engines.every((engine) => engine.id === "unscanned")) return copy.unscanned;
  return copy.noRank;
}

function pill(ui, copy, id) {
  const label = copy[id] || copy.unscanned;
  const tone = id === "mentioned" ? "on" : id === "absent" || id === "error" ? "wait" : "off";
  return ui.el("span", { class: "status-pill " + tone, text: label });
}

function checklist(ui, copy, language, items) {
  const list = ui.el("ol", { class: "ai-geo-check" });
  items.forEach((item) => {
    const row = ui.el("li", { class: item.done ? "done" : "" });
    row.append(ui.el("span", { text: language === "es" ? item.es : item.en }));
    row.append(ui.el("span", { class: "status-pill " + (item.done ? "on" : "wait"), text: item.done ? copy.done : copy.open }));
    list.append(row);
  });
  return list;
}

function historyTable(ui, copy, scores) {
  const wrap = ui.el("div", { class: "table-wrap" });
  const table = ui.el("table", { class: "leads geo-score-table" });
  const head = ui.el("tr");
  [copy.week, copy.result, copy.models].forEach((label) => head.append(ui.el("th", { text: label })));
  table.append(head);
  scores.slice().reverse().forEach((row) => {
    const tr = ui.el("tr");
    tr.append(ui.el("td", { text: row.week_start }));
    tr.append(ui.el("td", { text: row.passed ? copy.pass : copy.fail }));
    tr.append(ui.el("td", { text: String(row.models_with_top_hit) + " / 3" }));
    table.append(tr);
  });
  wrap.append(table);
  return wrap;
}

function configTabs(ui, copy, language, editable, data, prompts) {
  const wrap = ui.el("section", { class: "ai-geo-config" });
  const tabs = ui.el("div", { class: "filters ai-geo-tabs", role: "tablist" });
  const hostedBtn = ui.el("button", { type: "button", role: "tab", "aria-selected": "true", text: copy.hostedTab });
  const promptBtn = ui.el("button", { type: "button", role: "tab", "aria-selected": "false", text: copy.promptsTab });
  const autoBtn = ui.el("button", { type: "button", role: "tab", "aria-selected": "false", text: copy.autopilotTab });
  tabs.append(hostedBtn, promptBtn, autoBtn);
  const hosted = ui.el("div", { class: "ai-geo-pane", id: "ai-geo-hosted" });
  hosted.append(renderGeoPagePanel(ui, { editable: editable && ui.state && ui.state.canEdit, embedded: true }));
  const promptPane = ui.el("div", { class: "ai-geo-pane", id: "ai-geo-prompts", hidden: true });
  promptPane.append(promptEditor(ui, copy, language, editable, data, prompts));
  const autoPane = ui.el("div", { class: "ai-geo-pane", id: "ai-geo-autopilot", hidden: true });
  autoPane.append(renderGeoAutopilotPanel(ui, {
    editable: editable && ui.state && ui.state.canEdit,
    prompts,
    scores: data.scores || [],
    runCheck: () => runCheck(ui, wrap, copy)
  }));
  function selectTab(which) {
    hostedBtn.setAttribute("aria-selected", which === "hosted" ? "true" : "false");
    promptBtn.setAttribute("aria-selected", which === "prompts" ? "true" : "false");
    autoBtn.setAttribute("aria-selected", which === "autopilot" ? "true" : "false");
    hosted.hidden = which !== "hosted";
    promptPane.hidden = which !== "prompts";
    autoPane.hidden = which !== "autopilot";
  }
  hostedBtn.addEventListener("click", () => selectTab("hosted"));
  promptBtn.addEventListener("click", () => selectTab("prompts"));
  autoBtn.addEventListener("click", () => selectTab("autopilot"));
  wrap.append(tabs, hosted, promptPane, autoPane);
  return wrap;
}

function promptEditor(ui, copy, language, editable, data, prompts) {
  const form = ui.el("form", { class: "agent geo-edit", id: "ai-geo-prompt-edit" });
  form.append(ui.el("p", { class: "lede", text: copy.promptsLede }));
  const source = prompts && prompts.length ? prompts : [];
  const list = source.slice(0, 20);
  while (list.length < 8) list.push({ prompt: "", lang: "en" });
  list.forEach((item, index) => {
    const input = ui.el("input", { name: "prompt_" + index, type: "text", maxlength: "240" });
    input.value = item.prompt || "";
    input.disabled = !(editable && ui.state && ui.state.canEdit);
    const lang = ui.el("select", { name: "prompt_lang_" + index });
    lang.append(ui.el("option", { value: "en", text: "EN" }));
    lang.append(ui.el("option", { value: "es", text: "ES" }));
    lang.value = item.lang === "es" ? "es" : (/[áéíóúñ¿¡]/i.test(item.prompt || "") ? "es" : "en");
    lang.disabled = !(editable && ui.state && ui.state.canEdit);
    form.append(ui.el("label", { text: (language === "es" ? "Consulta " : "Query ") + (index + 1) }, [input, lang]));
  });
  if (editable && ui.state && ui.state.canEdit) {
    form.append(ui.button(copy.savePrompts, null, "submit"));
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      await savePrompts(ui, form, data, copy);
    });
  }
  return form;
}

async function savePrompts(ui, form, data, copy) {
  if (ui.state && ui.state.preview) {
    ui.toast(copy.previewSave);
    return;
  }
  const next = [];
  for (let index = 0; index < 20; index += 1) {
    const field = form["prompt_" + index];
    if (!field) continue;
    const prompt = String(field.value || "").trim();
    const langField = form["prompt_lang_" + index];
    if (prompt) next.push({ prompt, lang: langField && langField.value === "es" ? "es" : "en" });
  }
  if (next.length < 4 || next.length > 20) {
    ui.toast(copy.promptNeed, "bad");
    return;
  }
  const sb = getSupabase();
  const businessId = ui.state.businessId;
  const role = (data.page && data.page.role) || (data.settings && data.settings.role) || "business";
  const removed = await sb.from("ai_visibility_prompt_templates").delete().eq("business_id", businessId);
  if (removed.error) {
    ui.toast(removed.error.message, "bad");
    return;
  }
  const inserted = await sb.from("ai_visibility_prompt_templates").insert(next.map((item, index) => ({
    business_id: businessId,
    role,
    lang: item.lang,
    prompt: item.prompt,
    sort_order: index,
    enabled: true,
    source: "manual"
  })));
  if (inserted.error) {
    ui.toast(inserted.error.message, "bad");
    return;
  }
  ui.toast(copy.promptsSaved);
  if (ui.paint) ui.paint();
}

async function runCheck(ui, root, copy) {
  if (!isConfigured() || (ui.state && ui.state.preview)) {
    ui.toast(copy.empty, "bad");
    return;
  }
  const sb = getSupabase();
  ui.toast(copy.running);
  const session = await sb.auth.getSession();
  const token = session.data && session.data.session && session.data.session.access_token;
  const url = (window.ROLEFLOW_SUPABASE && window.ROLEFLOW_SUPABASE.SUPABASE_URL) || "";
  const response = await fetch(url + "/functions/v1/ai-visibility-check", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ business_id: ui.state.businessId })
  });
  const payload = await response.json().catch(() => ({}));
  if (!payload.ok) ui.toast(payload.error || copy.empty, "bad");
  else ui.toast(copy.ran);
  if (ui.paint) ui.paint();
}

function formatScan(value, language) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString(language === "es" ? "es" : "en", { dateStyle: "medium", timeStyle: "short" });
}
