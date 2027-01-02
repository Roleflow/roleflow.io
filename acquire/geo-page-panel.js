// GEO Page panel: preview, live URL, bilingual Q&As, website lead and deal stats.
// Safe to mount from acquire/app.js. Does not change core workspace navigation
// beyond the additive Insights items.

import { getSupabase, isConfigured } from "../auth/supabase.js";
import { resolveFaqs } from "../geo/geo-faq.js";
import { faqSyncPlan, faqWriteError, nextFaqRows } from "../geo/geo-faq-sync.js";
import { websiteSourcedClosedSales } from "../geo/geo-leads.js";
import { pageUrl } from "../geo/geo-slug.js";

const COPY = {
  en: {
    title: "Public AI Profile",
    lede: "Hosted bilingual page for this high-ticket business serving the Latino market. Preview uses the same renderer as the public URL.",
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
    published: "Published",
    previewEmpty: "No hosted page is saved in this preview. The fields below are the controls this workspace uses.",
    create: "Create hosted page",
    created: "Hosted page created.",
    previewDraft: "Preview draft",
    previewSave: "Preview does not write hosted page changes.",
    copyUrl: "Copy hosted page URL",
    copied: "Hosted page URL copied.",
    edit: "Edit hosted page",
    save: "Save page",
    saved: "GEO page saved.",
    publish: "Published on the live URL",
    display_name: "Display name",
    city: "City",
    county: "County",
    state: "State",
    brokerage: "Company / Brand",
    license: "Credential / License (optional)",
    nmls: "Credential (optional)",
    booking: "Booking link",
    phone: "Phone",
    bio_en: "English bio",
    bio_es: "Spanish bio"
  },
  es: {
    title: "Perfil público de IA",
    lede: "Página bilingüe hospedada para este negocio de alto ticket que atiende al mercado latino. La vista previa usa el mismo generador que la URL pública.",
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
    published: "Publicada",
    previewEmpty: "No hay una página hospedada en esta vista previa. Los campos de abajo son los controles de este espacio.",
    create: "Crear página hospedada",
    created: "Página hospedada creada.",
    previewDraft: "Vista previa del borrador",
    previewSave: "La vista previa no guarda cambios de la página hospedada.",
    copyUrl: "Copiar URL de la página hospedada",
    copied: "URL de la página hospedada copiada.",
    edit: "Editar página hospedada",
    save: "Guardar página",
    saved: "Página GEO guardada.",
    publish: "Publicada en la URL pública",
    display_name: "Nombre público",
    city: "Ciudad",
    county: "Condado",
    state: "Estado",
    brokerage: "Empresa / marca",
    license: "Credencial / licencia (opcional)",
    nmls: "Credencial (opcional)",
    booking: "Enlace de agenda",
    phone: "Teléfono",
    bio_en: "Biografía en inglés",
    bio_es: "Biografía en español"
  }
};

export function renderGeoPagePanel(ui, options) {
  const language = ui.language ? ui.language() : "en";
  const copy = COPY[language] || COPY.en;
  const editable = Boolean(options && options.editable);
  const embedded = Boolean(options && options.embedded);
  const root = ui.el("section", { class: embedded ? "geo-panel geo-panel-embedded" : "card geo-panel", id: "hosted-page-panel" });
  if (!embedded) {
    root.append(ui.el("h2", { text: copy.title }));
    root.append(ui.el("p", { class: "lede", text: copy.lede }));
  }
  const body = ui.el("div", { class: "geo-panel-body" });
  body.append(ui.el("p", { text: language === "es" ? "Cargando…" : "Loading…" }));
  root.append(body);
  loadGeoPanel(ui, body, copy, editable);
  return root;
}

async function loadGeoPanel(ui, body, copy, editable) {
  const businessId = ui.state && ui.state.businessId;
  if (ui.state && ui.state.preview) {
    paintPreviewHostedPage(ui, body, copy, editable);
    return;
  }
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
    if (editable && ui.state.canEdit) {
      body.append(ui.button(copy.create, () => createHostedPage(ui, copy)));
    }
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
  const live = page.city_slug && page.name_slug ? pageUrl(page.city_slug, page.name_slug) : "";
  body.replaceChildren();
  body.append(ui.el("p", { text: page.published ? copy.published : copy.unpublished }));
  if (live) {
    const link = ui.el("p");
    link.append(ui.el("strong", { text: copy.live + ": " }));
    link.append(ui.el("a", { href: live, target: "_blank", rel: "noopener", text: live }));
    body.append(link);
    body.append(ui.button(copy.copyUrl, async () => {
      try {
        await navigator.clipboard.writeText(live);
        ui.toast(copy.copied);
      } catch (_error) {
        ui.toast(live);
      }
    }));
  }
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
  if (live) {
    const previewHref = page.published
      ? live
      : live + "?preview=1&token=" + encodeURIComponent(page.preview_token || "");
    body.append(ui.el("h3", { text: page.published ? copy.preview : copy.previewDraft }));
    if (!page.published) {
      body.append(ui.el("p", {}, [ui.el("a", { href: previewHref, target: "_blank", rel: "noopener", text: previewHref })]));
    }
    const frame = ui.el("iframe", {
      class: "geo-preview",
      title: copy.preview,
      src: previewHref,
      loading: "lazy"
    });
    body.append(frame);
  }
  if (editable && ui.state.canEdit) body.append(editForm(ui, page, faqs, copy));
}

function paintPreviewHostedPage(ui, body, copy, editable) {
  const page = {
    id: "preview-page",
    display_name: "",
    city: "",
    county: "",
    state: "",
    brokerage: "",
    license_number: "",
    booking_url: "",
    contact_phone: "",
    bio_en: "",
    bio_es: "",
    published: false,
    city_slug: "",
    name_slug: ""
  };
  const faqs = [0, 1, 2, 3].map((index) => ({
    question_en: "",
    answer_en: "",
    question_es: "",
    answer_es: "",
    source: "manual",
    sort_order: index
  }));
  body.replaceChildren();
  body.append(ui.el("p", { class: "note", text: copy.previewEmpty }));
  if (editable && ui.state.canEdit) body.append(editForm(ui, page, faqs, copy));
}

function editForm(ui, page, faqs, copy) {
  const form = ui.el("form", { class: "agent geo-edit", id: "geo-page-edit" });
  form.append(ui.el("h3", { text: copy.edit }));
  const fields = [
    ["display_name", copy.display_name, page.display_name],
    ["city", copy.city, page.city],
    ["county", copy.county, page.county],
    ["state", copy.state, page.state],
    ["brokerage", copy.brokerage, page.brokerage],
    ["license_number", copy.license, page.license_number],
    ["booking_url", copy.booking, page.booking_url],
    ["contact_phone", copy.phone, page.contact_phone]
  ];
  fields.forEach(([key, label, value]) => {
    const input = ui.el("input", { id: "geo-" + key, name: key, type: key === "booking_url" ? "url" : "text" });
    input.value = value || "";
    form.append(ui.el("label", { text: label }, [input]));
  });
  [["bio_en", copy.bio_en, page.bio_en], ["bio_es", copy.bio_es, page.bio_es]].forEach(([key, label, value]) => {
    const area = ui.el("textarea", { id: "geo-" + key, name: key, rows: "4" });
    area.value = value || "";
    form.append(ui.el("label", { text: label }, [area]));
  });
  const faqSlots = (faqs || []).slice(0, 4);
  while (faqSlots.length < 4) faqSlots.push({ question_en: "", answer_en: "", question_es: "", answer_es: "", source: "manual" });
  faqSlots.forEach((item, index) => {
    const qEn = ui.el("input", { name: "faq_q_en_" + index });
    const aEn = ui.el("textarea", { name: "faq_a_en_" + index, rows: "3" });
    const qEs = ui.el("input", { name: "faq_q_es_" + index });
    const aEs = ui.el("textarea", { name: "faq_a_es_" + index, rows: "3" });
    qEn.value = item.question_en || "";
    aEn.value = item.answer_en || "";
    qEs.value = item.question_es || "";
    aEs.value = item.answer_es || "";
    form.append(ui.el("label", { text: "Q" + (index + 1) + " EN" }, [qEn]));
    form.append(ui.el("label", { text: "A" + (index + 1) + " EN" }, [aEn]));
    form.append(ui.el("label", { text: "Q" + (index + 1) + " ES" }, [qEs]));
    form.append(ui.el("label", { text: "A" + (index + 1) + " ES" }, [aEs]));
  });
  const published = ui.el("input", { id: "geo-published", name: "published", type: "checkbox" });
  published.checked = page.published === true;
  form.append(ui.el("label", { class: "geo-publish" }, [published, document.createTextNode(" " + copy.publish)]));
  form.append(ui.button(copy.save, null, "submit"));
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    await saveGeoPage(ui, page, form, faqs, copy);
  });
  return form;
}

async function saveGeoPage(ui, page, form, faqs, copy) {
  if (ui.state && ui.state.preview) {
    ui.toast(copy.previewSave);
    return;
  }
  const sb = getSupabase();
  const patch = {
    display_name: form.display_name.value.trim(),
    city: form.city.value.trim(),
    county: form.county.value.trim(),
    state: form.state.value.trim().toUpperCase().slice(0, 2),
    brokerage: form.brokerage.value.trim(),
    license_number: form.license_number.value.trim(),
    nmls_id: form.nmls_id ? form.nmls_id.value.trim() : (page.nmls_id || ""),
    booking_url: form.booking_url.value.trim(),
    contact_phone: form.contact_phone.value.trim(),
    bio_en: form.bio_en.value.trim(),
    bio_es: form.bio_es.value.trim(),
    published: form.published.checked === true,
    published_at: form.published.checked ? (page.published_at || new Date().toISOString()) : null,
    updated_at: new Date().toISOString()
  };
  const faqSlots = (faqs || []).slice(0, 4);
  while (faqSlots.length < 4) faqSlots.push({ source: "manual" });
  const nextFaqs = nextFaqRows(faqSlots.map((item, index) => ({
    id: item.id || null,
    question_en: form["faq_q_en_" + index].value.trim(),
    answer_en: form["faq_a_en_" + index].value.trim(),
    question_es: form["faq_q_es_" + index].value.trim(),
    answer_es: form["faq_a_es_" + index].value.trim(),
    source: item.source || "manual"
  })));
  patch.faqs = nextFaqs;
  const saved = await sb.from("geo_pages").update(patch).eq("id", page.id).eq("business_id", ui.state.businessId);
  if (saved.error) {
    ui.toast(saved.error.message, "bad");
    return;
  }
  const existingRows = await sb.from("geo_faq_items").select("id, sort_order").eq("page_id", page.id);
  if (existingRows.error) {
    ui.toast(existingRows.error.message, "bad");
    return;
  }
  const plan = faqSyncPlan(existingRows.data || [], nextFaqs);
  for (const item of plan.updates) {
    const updated = await sb.from("geo_faq_items").update({
      question_en: item.patch.question_en,
      answer_en: item.patch.answer_en,
      question_es: item.patch.question_es,
      answer_es: item.patch.answer_es,
      sort_order: item.patch.sort_order,
      updated_at: new Date().toISOString()
    }).eq("id", item.id);
    const message = faqWriteError(updated, "FAQ update failed.");
    if (message) {
      ui.toast(message, "bad");
      return;
    }
  }
  for (const item of plan.inserts) {
    const inserted = await sb.from("geo_faq_items").insert({
      page_id: page.id,
      business_id: ui.state.businessId,
      ...item
    });
    const message = faqWriteError(inserted, "FAQ insert failed.");
    if (message) {
      ui.toast(message, "bad");
      return;
    }
  }
  if (plan.deleteIds.length) {
    const removed = await sb.from("geo_faq_items").delete().in("id", plan.deleteIds);
    const message = faqWriteError(removed, "FAQ delete failed.");
    if (message) {
      ui.toast(message, "bad");
      return;
    }
  }
  ui.toast(copy.saved);
  if (ui.bootBusiness) await ui.bootBusiness(ui.state.businessId);
  if (ui.paint) ui.paint();
}

async function createHostedPage(ui, copy) {
  if (ui.state && ui.state.preview) {
    ui.toast(copy.previewSave);
    return;
  }
  const sb = getSupabase();
  const created = await sb.rpc("geo_ensure_page", { p_business: ui.state.businessId });
  if (created.error) {
    ui.toast(created.error.message, "bad");
    return;
  }
  ui.toast(copy.created);
  if (ui.bootBusiness) await ui.bootBusiness(ui.state.businessId);
  if (ui.paint) ui.paint();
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
