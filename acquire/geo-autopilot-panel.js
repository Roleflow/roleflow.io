// GEO Autopilot tabs: content calendar, partner network, community scout,
// site health, GBP posts, and EN/ES prompt tracking.

import { getSupabase, isConfigured } from "../auth/supabase.js";
import { previewAutopilotWorkspace } from "../geo/geo-autopilot-preview.js";
import { suggestPartners } from "../geo/geo-partner-network.js";
import { articleUrl, pageUrl } from "../geo/geo-slug.js";

const COPY = {
  en: {
    calendar: "Content Calendar / Articles",
    partners: "Partner Network",
    scout: "Reddit / Quora Scout",
    audit: "Site Health Auditor",
    gbp: "GBP Posts",
    prompts: "EN/ES AI Prompt Tracker",
    generate: "Generate 30-day plan",
    generated: "Content plan generated.",
    publish: "Publish article",
    published: "Article published.",
    export: "Copy export HTML",
    exported: "Export HTML copied.",
    wordpress: "Push WordPress draft",
    pushed: "WordPress draft created.",
    suggest: "Suggest partners",
    approve: "Approve",
    reject: "Reject",
    scoutRun: "Scout threads",
    scouted: "Community threads updated.",
    copyReply: "Copy reply",
    copied: "Copied.",
    markPosted: "Mark posted",
    auditRun: "Run site audit",
    audited: "Site audit finished.",
    gbpRun: "Generate weekly GBP posts",
    gbpDone: "GBP posts generated.",
    markPublished: "Mark published",
    website: "Website URL",
    empty: "Nothing stored yet.",
    preview: "Preview does not write Autopilot changes.",
    score: "GEO score",
    credits: "Credits",
    runCheck: "Run AI Visibility Check Now",
    history: "Weekly history",
    missing: "Autopilot tables are not applied yet. Apply the GEO Autopilot migration, then reload."
  },
  es: {
    calendar: "Calendario de contenido / artículos",
    partners: "Red de aliados",
    scout: "Rastreo de Reddit / Quora",
    audit: "Auditor de salud del sitio",
    gbp: "Publicaciones de GBP",
    prompts: "Rastreador de consultas EN/ES",
    generate: "Generar plan de 30 días",
    generated: "Plan de contenido generado.",
    publish: "Publicar artículo",
    published: "Artículo publicado.",
    export: "Copiar HTML de exportación",
    exported: "HTML de exportación copiado.",
    wordpress: "Enviar borrador a WordPress",
    pushed: "Borrador de WordPress creado.",
    suggest: "Sugerir aliados",
    approve: "Aprobar",
    reject: "Rechazar",
    scoutRun: "Buscar hilos",
    scouted: "Hilos de comunidad actualizados.",
    copyReply: "Copiar respuesta",
    copied: "Copiado.",
    markPosted: "Marcar publicado",
    auditRun: "Correr auditoría del sitio",
    audited: "La auditoría del sitio terminó.",
    gbpRun: "Generar publicaciones semanales de GBP",
    gbpDone: "Publicaciones de GBP generadas.",
    markPublished: "Marcar publicado",
    website: "URL del sitio",
    empty: "Todavía no hay datos guardados.",
    preview: "La vista previa no guarda cambios de Autopilot.",
    score: "Puntaje GEO",
    credits: "Créditos",
    runCheck: "Correr revisión de visibilidad ahora",
    history: "Historial semanal",
    missing: "Las tablas de Autopilot todavía no están aplicadas. Aplique la migración de GEO Autopilot y recargue."
  }
};

export function renderGeoAutopilotPanel(ui, options) {
  const language = ui.language ? ui.language() : "en";
  const copy = COPY[language] || COPY.en;
  const editable = Boolean(options && options.editable);
  const root = ui.el("section", { class: "geo-autopilot", id: "geo-autopilot" });
  const body = ui.el("div", { class: "geo-autopilot-body" });
  body.append(ui.el("p", { class: "note", text: language === "es" ? "Cargando…" : "Loading…" }));
  root.append(body);
  loadAutopilot(ui, body, copy, language, editable, options || {});
  return root;
}

async function loadAutopilot(ui, body, copy, language, editable, options) {
  if (ui.state && ui.state.preview) {
    paintAutopilot(ui, body, copy, language, editable, previewAutopilotWorkspace(), options);
    return;
  }
  const businessId = ui.state && ui.state.businessId;
  if (!businessId || !isConfigured()) {
    body.replaceChildren(ui.el("p", { text: copy.empty }));
    return;
  }
  const sb = getSupabase();
  const [articles, partners, threads, audits, gbp, pages] = await Promise.all([
    sb.from("geo_articles").select("*").eq("business_id", businessId).order("scheduled_for"),
    sb.from("geo_partner_links").select("*").eq("business_id", businessId).order("updated_at", { ascending: false }),
    sb.from("geo_community_threads").select("*").eq("business_id", businessId).order("relevance", { ascending: false }),
    sb.from("geo_site_audits").select("*").eq("business_id", businessId).order("created_at", { ascending: false }).limit(5),
    sb.from("geo_gbp_posts").select("*").eq("business_id", businessId).order("week_start", { ascending: false }),
    sb.from("geo_pages").select("*").eq("business_id", businessId).order("updated_at", { ascending: false }).limit(1)
  ]);
  if (articles.error) {
    body.replaceChildren(ui.el("p", { class: "note", text: copy.missing }));
    return;
  }
  paintAutopilot(ui, body, copy, language, editable, {
    profile: (pages.data && pages.data[0]) || {},
    articles: articles.data || [],
    partners: partners.data || [],
    threads: threads.data || [],
    audit: (audits.data && audits.data[0]) || null,
    gbp: gbp.data || [],
    prompts: options.prompts || [],
    scores: options.scores || []
  }, options);
}

function paintAutopilot(ui, body, copy, language, editable, data, options) {
  body.replaceChildren();
  const tabs = ui.el("div", { class: "filters ai-geo-tabs geo-autopilot-tabs", role: "tablist" });
  const panes = [
    ["calendar", copy.calendar, calendarPane],
    ["partners", copy.partners, partnersPane],
    ["scout", copy.scout, scoutPane],
    ["audit", copy.audit, auditPane],
    ["gbp", copy.gbp, gbpPane],
    ["prompts", copy.prompts, promptsPane]
  ];
  const paneNodes = {};
  panes.forEach(([id, label, render], index) => {
    const button = ui.el("button", { type: "button", role: "tab", "aria-selected": index === 0 ? "true" : "false", text: label, "data-autopilot-tab": id });
    const pane = ui.el("div", { class: "ai-geo-pane", id: "geo-autopilot-" + id, hidden: index !== 0 });
    pane.append(render(ui, copy, language, editable, data, options));
    button.addEventListener("click", () => {
      tabs.querySelectorAll("button").forEach((node) => node.setAttribute("aria-selected", "false"));
      button.setAttribute("aria-selected", "true");
      Object.values(paneNodes).forEach((node) => { node.hidden = true; });
      pane.hidden = false;
    });
    tabs.append(button);
    paneNodes[id] = pane;
  });
  body.append(tabs);
  Object.values(paneNodes).forEach((pane) => body.append(pane));
}

function calendarPane(ui, copy, language, editable, data) {
  const wrap = ui.el("div");
  if (editable) wrap.append(ui.button(copy.generate, () => callAutopilot(ui, copy, "geo-content-autopilot", { action: "generate" }, copy.generated)));
  if (!(data.articles || []).length) wrap.append(ui.el("p", { class: "note", text: copy.empty }));
  (data.articles || []).forEach((article) => {
    const card = ui.el("article", { class: "card geo-article-card" });
    card.append(ui.el("p", { class: "note", text: (article.scheduled_for || "") + " · " + (article.status || "draft") }));
    card.append(ui.el("h3", { text: language === "es" ? (article.title_es || article.title_en) : (article.title_en || article.title_es) }));
    card.append(ui.el("p", { text: language === "es" ? article.answer_island_es : article.answer_island_en }));
    if (data.profile && data.profile.city_slug && article.article_slug) {
      const href = articleUrl(data.profile.city_slug, data.profile.name_slug, article.article_slug) +
        (article.status === "published" ? "" : "?preview=1&token=" + encodeURIComponent(data.profile.preview_token || ""));
      card.append(ui.el("a", { href, target: "_blank", rel: "noopener", text: href }));
    }
    if (editable) {
      card.append(ui.button(copy.publish, () => callAutopilot(ui, copy, "geo-content-autopilot", { action: "publish", article_id: article.id }, copy.published)));
      card.append(ui.button(copy.export, async () => {
        try {
          await navigator.clipboard.writeText((article.html_en || "") + "\n" + JSON.stringify(article.jsonld || {}, null, 2));
          ui.toast(copy.exported);
        } catch (_error) {
          ui.toast(article.html_en || copy.empty);
        }
      }));
    }
    wrap.append(card);
  });
  return wrap;
}

function partnersPane(ui, copy, language, editable, data) {
  const wrap = ui.el("div");
  wrap.append(ui.el("p", { class: "lede", text: language === "es"
    ? "Las citas de aliados solo aparecen después de una aprobación explícita. Nunca se inyectan enlaces no aprobados."
    : "Partner citations appear only after explicit approval. Unapproved links are never injected." }));
  if (editable) wrap.append(ui.button(copy.suggest, () => suggestPartnersUi(ui, copy, data)));
  if (!(data.partners || []).length) wrap.append(ui.el("p", { class: "note", text: copy.empty }));
  (data.partners || []).forEach((row) => {
    const card = ui.el("article", { class: "card" });
    card.append(ui.el("p", { text: (row.partner_name || "") + " · " + (row.status || "suggested") }));
    card.append(ui.el("p", { class: "note", text: copy.credits + ": " + String(row.credits_earned || 0) + " / " + String(row.credits_spent || 0) }));
    if (editable) {
      card.append(ui.button(copy.approve, () => decidePartner(ui, row, "approved")));
      card.append(ui.button(copy.reject, () => decidePartner(ui, row, "rejected")));
    }
    wrap.append(card);
  });
  return wrap;
}

function scoutPane(ui, copy, language, editable, data) {
  const wrap = ui.el("div");
  if (editable) wrap.append(ui.button(copy.scoutRun, () => callAutopilot(ui, copy, "geo-community-scout", {}, copy.scouted)));
  if (!(data.threads || []).length) wrap.append(ui.el("p", { class: "note", text: copy.empty }));
  (data.threads || []).forEach((row) => {
    const card = ui.el("article", { class: "card" });
    card.append(ui.el("p", { text: row.title || row.url }));
    card.append(ui.el("a", { href: row.url, target: "_blank", rel: "noopener", text: row.url }));
    card.append(ui.el("p", { class: "note", text: "EN · " + (row.reply_en || "") }));
    card.append(ui.el("p", { class: "note", lang: "es", text: "ES · " + (row.reply_es || "") }));
    card.append(ui.button(copy.copyReply, async () => {
      try {
        await navigator.clipboard.writeText((row.reply_en || "") + "\n\n" + (row.reply_es || ""));
        ui.toast(copy.copied);
      } catch (_error) {
        ui.toast(row.reply_en || copy.empty);
      }
    }));
    if (editable) card.append(ui.button(copy.markPosted, () => markThread(ui, row)));
    wrap.append(card);
  });
  return wrap;
}

function auditPane(ui, copy, language, editable, data) {
  const wrap = ui.el("div");
  wrap.append(ui.el("h3", { text: copy.audit }));
  const input = ui.el("input", { id: "geo-audit-url", type: "url", placeholder: "https://" });
  input.value = (data.audit && data.audit.website_url) || (data.profile && data.profile.website_url) || "";
  wrap.append(ui.el("label", { text: copy.website }, [input]));
  if (editable) wrap.append(ui.button(copy.auditRun, () => callAutopilot(ui, copy, "geo-site-audit", { website_url: input.value }, copy.audited)));
  if (data.audit) {
    wrap.append(ui.el("p", { text: copy.score + ": " + String(data.audit.score) + " / 100" }));
    const cats = data.audit.categories || {};
    Object.keys(cats).forEach((key) => wrap.append(ui.el("p", { class: "note", text: key + ": " + cats[key] })));
    if (data.audit.patches) {
      const area = ui.el("textarea", { rows: "8" });
      area.value = JSON.stringify(data.audit.patches, null, 2);
      wrap.append(area);
    }
  } else {
    wrap.append(ui.el("p", { class: "note", text: copy.empty }));
  }
  return wrap;
}

function gbpPane(ui, copy, language, editable, data) {
  const wrap = ui.el("div");
  if (editable) wrap.append(ui.button(copy.gbpRun, () => callAutopilot(ui, copy, "geo-content-autopilot", { action: "gbp" }, copy.gbpDone)));
  if (!(data.gbp || []).length) wrap.append(ui.el("p", { class: "note", text: copy.empty }));
  (data.gbp || []).forEach((row) => {
    const card = ui.el("article", { class: "card" });
    card.append(ui.el("p", { class: "note", text: (row.week_start || "") + " · " + (row.lang || "") + " · " + (row.kind || "") }));
    card.append(ui.el("h3", { text: row.title || "" }));
    card.append(ui.el("p", { text: row.body || "" }));
    card.append(ui.button(copy.copyReply, async () => {
      try {
        await navigator.clipboard.writeText(row.body || "");
        ui.toast(copy.copied);
      } catch (_error) {
        ui.toast(row.body || copy.empty);
      }
    }));
    if (editable) card.append(ui.button(copy.markPublished, () => markGbp(ui, row)));
    wrap.append(card);
  });
  return wrap;
}

function promptsPane(ui, copy, language, editable, data, options) {
  const wrap = ui.el("div");
  wrap.append(ui.el("p", { class: "lede", text: language === "es"
    ? "Administre consultas en inglés y español. El rastreador usa el tipo de negocio real de este espacio."
    : "Manage English and Spanish prompts. The tracker uses this workspace's actual business type." }));
  if (editable) wrap.append(ui.button(copy.runCheck, () => options.runCheck && options.runCheck()));
  (data.prompts || []).forEach((row) => wrap.append(ui.el("p", { text: (row.lang || "en").toUpperCase() + " · " + row.prompt })));
  if (data.scores && data.scores.length) {
    wrap.append(ui.el("h3", { text: copy.history }));
    data.scores.slice().reverse().forEach((row) => {
      wrap.append(ui.el("p", { text: row.week_start + " · " + (row.passed ? "pass" : "below threshold") }));
    });
  }
  return wrap;
}

async function callAutopilot(ui, copy, fn, extra, done) {
  if (ui.state && ui.state.preview) {
    ui.toast(copy.preview);
    return;
  }
  const sb = getSupabase();
  const session = await sb.auth.getSession();
  const token = session.data && session.data.session && session.data.session.access_token;
  const url = (window.ROLEFLOW_SUPABASE && window.ROLEFLOW_SUPABASE.SUPABASE_URL) || "";
  const response = await fetch(url + "/functions/v1/" + fn, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ business_id: ui.state.businessId, ...(extra || {}) })
  });
  const payload = await response.json().catch(() => ({}));
  if (!payload.ok) ui.toast(payload.error || copy.empty, "bad");
  else ui.toast(done);
  if (ui.paint) ui.paint();
}

async function suggestPartnersUi(ui, copy, data) {
  if (ui.state && ui.state.preview) {
    ui.toast(copy.preview);
    return;
  }
  const sb = getSupabase();
  const pages = await sb.from("geo_pages").select("business_id, display_name, role, business_type, city, state, city_slug, name_slug, published").eq("published", true);
  if (pages.error) {
    ui.toast(pages.error.message, "bad");
    return;
  }
  const source = {
    business_id: ui.state.businessId,
    business_type: (data.profile && (data.profile.business_type || data.profile.role)) || "business",
    city: data.profile && data.profile.city,
    state: data.profile && data.profile.state
  };
  const candidates = (pages.data || []).map((row) => ({
    ...row,
    page_url: pageUrl(row.city_slug, row.name_slug)
  }));
  const suggested = suggestPartners(source, candidates, 5);
  for (const row of suggested) {
    const saved = await sb.from("geo_partner_links").upsert({
      business_id: ui.state.businessId,
      partner_business_id: row.partner_business_id,
      partner_name: row.partner_name,
      partner_type: row.partner_type,
      partner_city: row.partner_city,
      partner_state: row.partner_state,
      partner_url: row.partner_url,
      reason: row.reason,
      citation_en: row.reason,
      citation_es: row.reason,
      status: "suggested",
      updated_at: new Date().toISOString()
    }, { onConflict: "business_id,partner_business_id" });
    if (saved.error) {
      ui.toast(saved.error.message, "bad");
      return;
    }
  }
  ui.toast(copy.suggest);
  if (ui.paint) ui.paint();
}

async function decidePartner(ui, row, status) {
  if (ui.state && ui.state.preview) return;
  const sb = getSupabase();
  const patch = status === "approved"
    ? { status: row.partner_approved ? "live" : "approved", source_approved: true, updated_at: new Date().toISOString() }
    : { status: "rejected", updated_at: new Date().toISOString() };
  const saved = await sb.from("geo_partner_links").update(patch).eq("id", row.id);
  if (saved.error) ui.toast(saved.error.message, "bad");
  else if (ui.paint) ui.paint();
}

async function markThread(ui, row) {
  if (ui.state && ui.state.preview) return;
  const sb = getSupabase();
  await sb.from("geo_community_threads").update({ status: "posted", posted_at: new Date().toISOString() }).eq("id", row.id);
  if (ui.paint) ui.paint();
}

async function markGbp(ui, row) {
  if (ui.state && ui.state.preview) return;
  const sb = getSupabase();
  await sb.from("geo_gbp_posts").update({ status: "published", published_at: new Date().toISOString() }).eq("id", row.id);
  if (ui.paint) ui.paint();
}

export function hostedPreviewUrl(page) {
  if (!page || !page.city_slug || !page.name_slug) return "";
  const live = pageUrl(page.city_slug, page.name_slug);
  if (page.published) return live;
  return live + "?preview=1&token=" + encodeURIComponent(page.preview_token || "");
}
