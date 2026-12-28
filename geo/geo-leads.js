// Lead-capture validation, honeypot, CRM attribution, and website-sourced volume.

import { LEAD_SOURCES } from "./geo-defaults.js";
import { pageSlug, slugify } from "./geo-slug.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function clip(value, max) {
  return String(value == null ? "" : value).trim().slice(0, max);
}

export function isHoneypotTripped(body) {
  const trap = clip(body && (body.company_website || body.website || body.hp), 200);
  return trap.length > 0;
}

export function validateLeadSubmission(body) {
  const src = body && typeof body === "object" ? body : {};
  if (isHoneypotTripped(src)) return { ok: false, spam: true, error: "Rejected." };
  const name = clip(src.name, 120);
  const email = clip(src.email, 320).toLowerCase();
  const phone = clip(src.phone, 40);
  const message = clip(src.message, 2000);
  const lang = src.lang === "es" ? "es" : "en";
  const citySlug = slugify(src.city_slug || src.city);
  const nameSlug = slugify(src.name_slug || src.page_name);
  if (name.length < 2) return { ok: false, error: "Enter a name." };
  if (!EMAIL.test(email)) return { ok: false, error: "Enter a valid email." };
  if (message.length < 8) return { ok: false, error: "Enter a short message." };
  if (!citySlug || !nameSlug) return { ok: false, error: "This page is missing." };
  return {
    ok: true,
    lead: {
      name,
      email,
      phone,
      message,
      lang,
      city_slug: citySlug,
      name_slug: nameSlug,
      page_id: clip(src.page_id, 80),
      page_slug: pageSlug(citySlug, nameSlug),
      lead_source: "website"
    }
  };
}

export function contactExternalId(email) {
  return "website:" + clip(email, 320).toLowerCase();
}

export function attributionPatch(lead, page) {
  return {
    lead_source: "website",
    geo_page_slug: lead.page_slug,
    geo_page_id: page && page.id ? page.id : null,
    source_detail: "GEO page " + lead.page_slug
  };
}

export function normalizeLeadSource(value) {
  const source = String(value || "").trim().toLowerCase();
  return LEAD_SOURCES.includes(source) ? source : "manual";
}

export function dealAttribution(deal, contact) {
  const source = normalizeLeadSource(
    (deal && deal.lead_source) || (contact && contact.lead_source) || (deal && deal.source) || "manual"
  );
  return {
    contact_id: (deal && deal.contact_id) || (contact && contact.id) || null,
    lead_source: source
  };
}

export function websiteSourcedClosedSales(deals, contacts) {
  const byId = new Map((Array.isArray(contacts) ? contacts : []).map((row) => [row.id, row]));
  const closed = (Array.isArray(deals) ? deals : []).filter((deal) => deal && Number(deal.amount_cents) >= 0);
  let count = 0;
  let volume = 0;
  closed.forEach((deal) => {
    const contact = deal.contact_id ? byId.get(deal.contact_id) : null;
    const source = normalizeLeadSource(deal.lead_source || (contact && contact.lead_source) || "");
    if (source !== "website") return;
    count += 1;
    volume += Number(deal.amount_cents) || 0;
  });
  return {
    deal_count: count,
    volume_cents: volume,
    share_bps: 1000,
    website_share_cents: Math.round(volume * 0.1)
  };
}

export function month3WebsiteOption(startedAt, now, sales) {
  const start = startedAt ? new Date(startedAt).getTime() : NaN;
  const current = now ? new Date(now).getTime() : Date.now();
  if (!Number.isFinite(start)) {
    return { month_index: 0, eligible: false, website_sales: sales || websiteSourcedClosedSales([], []) };
  }
  const days = Math.max(0, (current - start) / 86400000);
  const monthIndex = Math.floor(days / 30) + 1;
  return {
    month_index: monthIndex,
    eligible: monthIndex >= 3,
    website_sales: sales || websiteSourcedClosedSales([], [])
  };
}
