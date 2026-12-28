// GEO Page panel: preview, live URL, bilingual Q&As, website lead and deal stats.
// Safe to mount from acquire/app.js. Does not change core workspace navigation
// beyond the additive Insights items.

import { getSupabase, isConfigured } from "../auth/supabase.js";
import { resolveFaqs } from "../geo/geo-faq.js";
import { websiteSourcedClosedSales } from "../geo/geo-leads.js";
import { pageUrl } from "../geo/geo-slug.js";

const COPY = {
  en: {
    title: "GEO Page",
    lede: "Hosted bilingual page for this business. Preview uses the same renderer as the public URL.",
    missing: "GEO tables are not applied yet. Apply the Phase 4 migration, then reload.",
    empty: "No GEO page is saved for this business yet.",
    live: "Live URL",
    preview: "Preview",
    faqs: "Bilingual Q&As",
    leads: "Website leads",
    deals: "Website-sourced closed sales",
    volume: "Closed volume",
    share: "10% website-sales figure",
    unpublished: "This page is saved and not published.",
    published: "Published"
  },
  es: {
    title: "Página GEO",
    lede: "Página bilingüe hospedada para este negocio. La vista previa usa el mismo generador que la URL pública.",
    missing: "Las tablas GEO todavía no están aplicadas. Aplique la migración de la fase 4 y recargue.",
    empty: "Todavía no hay una página GEO para este negocio.",
    live: "URL pública",
    preview: "Vista previa",
    faqs: "Preguntas en ambos idiomas",
    leads: "Leads del sitio",
    deals: "Ventas cerradas originadas en el sitio",
    volume: "Volumen cerrado",
    share: "Cifra del 10% de ventas del sitio",
    unpublished: "Esta página está guardada y no está publicada.",
    published: "Publicada"
  }
};

export function renderGeoPagePanel(ui) {
  const language = ui.language ? ui.language() : "en";
  const copy = COPY[language] || COPY.en;
  const root = ui.el("section", { class: "card geo-panel" });
  root.append(ui.el("h2", { text: copy.title }));
  root.append(ui.el("p", { class: "lede", text: copy.lede }));
  const body = ui.el("div", { class: "geo-panel-body" });
  body.append(ui.el("p", { text: language === "es" ? "Cargando…" : "Loading…" }));
  root.append(body);
  loadGeoPanel(ui, body, copy);
  return root;
}

async function loadGeoPanel(ui, body, copy) {
  const businessId = ui.state && ui.state.businessId;
  if (!businessId || !isConfigured()) {
    body.replaceChildren(ui.el("p", { text: copy.empty }));
    return;
  }
  const sb = getSupabase();
  const pages = await sb.from("geo_pages").select("*").eq("business_id", businessId).order("updated_at", { ascending: false }).limit(1);
  if (pages.error) {
    body.replaceChildren(ui.el("p", { class: "note", text: copy.missing }));
    return;
  }
  const page = pages.data && pages.data[0];
  if (!page) {
    body.replaceChildren(ui.el("p", { text: copy.empty }));
    return;
  }
  const [faqRows, leads, deals, contacts] = await Promise.all([
    sb.from("geo_faq_items").select("*").eq("page_id", page.id).order("sort_order"),
    sb.from("geo_lead_submissions").select("id, name, email, lang, created_at, page_slug").eq("business_id", businessId).order("created_at", { ascending: false }).limit(20),
    sb.from("acq_deals").select("id, contact_id, amount_cents, lead_source, closed_on").eq("agent_id", businessId),
    sb.from("acq_contacts").select("id, lead_source").eq("business_id", businessId)
  ]);
  const faqs = resolveFaqs(page, { faqs: (faqRows.data && faqRows.data.length) ? faqRows.data : page.faqs });
  const sales = websiteSourcedClosedSales(deals.data || [], contacts.data || []);
  const live = pageUrl(page.city_slug, page.name_slug);
  body.replaceChildren();
  body.append(ui.el("p", { text: page.published ? copy.published : copy.unpublished }));
  const link = ui.el("p");
  link.append(ui.el("strong", { text: copy.live + ": " }));
  link.append(ui.el("a", { href: live, target: "_blank", rel: "noopener", text: live }));
  body.append(link);
  const stats = ui.el("div", { class: "geo-stats" });
  stats.append(stat(ui, copy.leads, String((leads.data || []).length)));
  stats.append(stat(ui, copy.deals, String(sales.deal_count)));
  stats.append(stat(ui, copy.volume, money(sales.volume_cents)));
  stats.append(stat(ui, copy.share, money(sales.website_share_cents)));
  body.append(stats);
  body.append(ui.el("h3", { text: copy.faqs }));
  faqs.forEach((item) => {
    const block = ui.el("article", { class: "geo-faq-item" });
    block.append(ui.el("p", { text: item.question_en }));
    block.append(ui.el("p", { class: "note", text: item.answer_en }));
    block.append(ui.el("p", { lang: "es", text: item.question_es }));
    block.append(ui.el("p", { class: "note", lang: "es", text: item.answer_es }));
    body.append(block);
  });
  body.append(ui.el("h3", { text: copy.preview }));
  const frame = ui.el("iframe", {
    class: "geo-preview",
    title: copy.preview,
    src: live,
    loading: "lazy"
  });
  body.append(frame);
}

function stat(ui, label, value) {
  const card = ui.el("div", { class: "card" });
  card.append(ui.el("p", { class: "note", text: label }));
  card.append(ui.el("strong", { text: value }));
  return card;
}

function money(cents) {
  return "$" + ((Number(cents) || 0) / 100).toLocaleString("en-US", { maximumFractionDigits: 0 });
}
