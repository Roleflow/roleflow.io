// AI Visibility Scorecard: weekly history, per-model Top-5 breakdown, month 3+ banner.

import { getSupabase, isConfigured } from "../auth/supabase.js";
import { VISIBILITY_MODELS, visibilitySettingsFrom } from "../geo/geo-defaults.js";
import { month3Status } from "../geo/geo-visibility.js";

const COPY = {
  en: {
    title: "AI Visibility Scorecard",
    lede: "Weekly Top-5 check across ChatGPT, Gemini, and Claude. Default pass: named in the top 5 on at least 2 of 3 models.",
    missing: "Scorecard tables are not applied yet. Apply the Phase 4 migration, then reload.",
    empty: "No weekly checks yet. The scheduled runner writes the first row after the Phase 4 function is deployed.",
    week: "Week",
    result: "Result",
    models: "Models in top 5",
    pass: "Pass",
    fail: "Below threshold",
    history: "Weekly history",
    breakdown: "Latest per-model breakdown",
    run: "Run this week",
    running: "Running…",
    month3pre: "Month 3+ tracking starts after 12 weekly checks.",
    month3track: "Month 3+ window is open. Website-sourced closed sales stay on the GEO Page panel.",
    month3review: "Month 3+ window is open and recent weeks meet the Top-5 rule. Review the website-sales option with current closed volume."
  },
  es: {
    title: "Marcador de visibilidad en IA",
    lede: "Revisión semanal del top 5 en ChatGPT, Gemini y Claude. Aprobado por defecto: aparece en el top 5 en al menos 2 de 3 modelos.",
    missing: "Las tablas del marcador todavía no están aplicadas. Aplique la migración de la fase 4 y recargue.",
    empty: "Todavía no hay revisiones semanales. El proceso programado escribe la primera fila cuando la función de la fase 4 esté desplegada.",
    week: "Semana",
    result: "Resultado",
    models: "Modelos en el top 5",
    pass: "Aprobado",
    fail: "Bajo el umbral",
    history: "Historial semanal",
    breakdown: "Desglose del último corte por modelo",
    run: "Correr esta semana",
    running: "Corriendo…",
    month3pre: "El seguimiento del mes 3+ empieza después de 12 revisiones semanales.",
    month3track: "La ventana del mes 3+ está abierta. Las ventas cerradas del sitio siguen en la página GEO.",
    month3review: "La ventana del mes 3+ está abierta y las semanas recientes cumplen la regla del top 5. Revise la opción de ventas del sitio con el volumen cerrado actual."
  }
};

export function renderAiVisibilityPanel(ui) {
  const language = ui.language ? ui.language() : "en";
  const copy = COPY[language] || COPY.en;
  const root = ui.el("section", { class: "card geo-panel" });
  root.append(ui.el("h2", { text: copy.title }));
  root.append(ui.el("p", { class: "lede", text: copy.lede }));
  const body = ui.el("div");
  body.append(ui.el("p", { text: language === "es" ? "Cargando…" : "Loading…" }));
  root.append(body);
  loadScorecard(ui, body, copy);
  return root;
}

async function loadScorecard(ui, body, copy) {
  const businessId = ui.state && ui.state.businessId;
  if (!businessId || !isConfigured()) {
    body.replaceChildren(ui.el("p", { text: copy.empty }));
    return;
  }
  const sb = getSupabase();
  const [settings, scores, results] = await Promise.all([
    sb.from("ai_visibility_settings").select("*").eq("business_id", businessId).maybeSingle(),
    sb.from("ai_visibility_weekly_scores").select("*").eq("business_id", businessId).order("week_start", { ascending: true }),
    sb.from("ai_visibility_results").select("model, in_top_n, status, prompt, rank, created_at").eq("business_id", businessId).order("created_at", { ascending: false }).limit(60)
  ]);
  if (scores.error) {
    body.replaceChildren(ui.el("p", { class: "note", text: copy.missing }));
    return;
  }
  const cfg = visibilitySettingsFrom(settings.data || {});
  const rows = scores.data || [];
  const month3 = month3Status(settings.data && settings.data.started_at, rows, cfg);
  body.replaceChildren();
  const banner = ui.el("div", { class: "banner gold", role: "status" });
  banner.append(ui.el("p", { text: month3.banner === "month3_option_review" ? copy.month3review : month3.banner === "month3_tracking" ? copy.month3track : copy.month3pre }));
  body.append(banner);
  if (ui.state.canEdit) {
    body.append(ui.button(copy.run, () => runCheck(ui, body, copy)));
  }
  if (!rows.length) {
    body.append(ui.el("p", { text: copy.empty }));
    return;
  }
  body.append(ui.el("h3", { text: copy.history }));
  const table = ui.el("table", { class: "geo-score-table" });
  const head = ui.el("tr");
  [copy.week, copy.result, copy.models].forEach((label) => head.append(ui.el("th", { text: label })));
  table.append(head);
  rows.slice().reverse().forEach((row) => {
    const tr = ui.el("tr");
    tr.append(ui.el("td", { text: row.week_start }));
    tr.append(ui.el("td", { text: row.passed ? copy.pass : copy.fail }));
    tr.append(ui.el("td", { text: String(row.models_with_top_hit) + " / 3" }));
    table.append(tr);
  });
  body.append(table);
  body.append(ui.el("h3", { text: copy.breakdown }));
  const latest = rows[rows.length - 1];
  const byModel = latest && latest.by_model ? latest.by_model : {};
  VISIBILITY_MODELS.forEach((model) => {
    const bucket = byModel[model.id] || {};
    const line = ui.el("p");
    line.append(ui.el("strong", { text: model.label + ": " }));
    line.append(document.createTextNode((bucket.top_hits || 0) + " top-" + cfg.topN + " hits · " + (bucket.prompts || 0) + " answers · " + (bucket.errors || 0) + " errors · " + (bucket.skipped || 0) + " skipped"));
    body.append(line);
  });
  (results.data || []).slice(0, 9).forEach((row) => {
    body.append(ui.el("p", { class: "note", text: row.model + " · " + (row.in_top_n ? "top " + cfg.topN : row.status) + " · " + row.prompt }));
  });
}

async function runCheck(ui, body, copy) {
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
  if (!payload.ok) ui.toast(payload.error || "The weekly check did not run.", "bad");
  loadScorecard(ui, body, copy);
}
