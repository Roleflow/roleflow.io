// Public GEO page lead capture. verify_jwt is false.
// Validates the form, drops honeypot spam, writes acq_contacts with
// lead_source = website, and stores an audit row in geo_lead_submissions.

import { adminClient, cors, json } from "../_shared/gateway-http.js";
import { attributionPatch, contactExternalId, validateLeadSubmission } from "../../../geo/geo-leads.js";
import { slugify } from "../../../geo/geo-slug.js";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: { ...cors, "Access-Control-Allow-Methods": "POST, OPTIONS" } });
  }
  if (req.method !== "POST") return json(405, { ok: false, error: "Use POST." });

  let body: Record<string, unknown> = {};
  const contentType = req.headers.get("content-type") || "";
  try {
    if (contentType.includes("application/json")) body = await req.json();
    else {
      const form = await req.formData();
      form.forEach((value, key) => {
        body[key] = String(value);
      });
    }
  } catch (_error) {
    return json(400, { ok: false, error: "The form could not be read." });
  }

  const checked = validateLeadSubmission(body);
  if (!checked.ok) {
    if (checked.spam) return json(200, { ok: true });
    return json(400, { ok: false, error: checked.error });
  }

  const admin = adminClient();
  const city = slugify(checked.lead.city_slug);
  const name = slugify(checked.lead.name_slug);
  const page = await admin.from("geo_pages").select("id, business_id, city_slug, name_slug, published").eq("city_slug", city).eq("name_slug", name).eq("published", true).maybeSingle();
  if (page.error || !page.data) return json(404, { ok: false, error: "This page is not available." });

  const lead = checked.lead;
  const patch = attributionPatch(lead, page.data);
  const externalId = contactExternalId(lead.email);
  const existing = await admin.from("acq_contacts").select("id").eq("business_id", page.data.business_id).eq("external_id", externalId).maybeSingle();

  let contactId = existing.data && existing.data.id ? existing.data.id : null;
  if (contactId) {
    await admin.from("acq_contacts").update({
      name: lead.name,
      contact: lead.email,
      lead_source: "website",
      geo_page_id: page.data.id,
      geo_page_slug: lead.page_slug,
      source_detail: patch.source_detail,
      updated_at: new Date().toISOString()
    }).eq("id", contactId);
  } else {
    const inserted = await admin.from("acq_contacts").insert({
      business_id: page.data.business_id,
      external_id: externalId,
      name: lead.name,
      contact: lead.email,
      lead_status: "warm",
      source_detail: patch.source_detail,
      lead_source: "website",
      geo_page_id: page.data.id,
      geo_page_slug: lead.page_slug,
      attributes: { phone: lead.phone, message: lead.message, lang: lead.lang, page_slug: lead.page_slug }
    }).select("id").maybeSingle();
    if (inserted.error || !inserted.data) return json(500, { ok: false, error: "The note was not saved." });
    contactId = inserted.data.id;
  }

  const audit = await admin.from("geo_lead_submissions").insert({
    business_id: page.data.business_id,
    page_id: page.data.id,
    contact_id: contactId,
    page_slug: lead.page_slug,
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    message: lead.message,
    lang: lead.lang,
    lead_source: "website",
    spam: false
  });
  if (audit.error) return json(500, { ok: false, error: "The note was not saved." });
  return json(200, { ok: true });
});
