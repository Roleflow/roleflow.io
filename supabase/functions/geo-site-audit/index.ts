// Crawl a client's public website and store a 0-100 GEO score plus patches.
// verify_jwt is false; editor JWT is checked here.

import { createClient } from "npm:@supabase/supabase-js@2.117.3";
import { adminClient, json } from "../_shared/gateway-http.js";
import { auditPatches, inspectHtml, inspectRobots, isPublicHttpUrl, scoreAudit } from "../../../geo/geo-site-audit.js";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return json(200, { ok: true });
  if (req.method !== "POST") return json(405, { ok: false, error: "Use POST." });
  const admin = adminClient();
  const auth = await authorize(req, admin);
  if (!auth.ok) return json(401, { ok: false, error: "Unauthorized." });
  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch (_error) { body = {}; }
  const businessId = auth.businessId || String(body.business_id || "");
  if (!businessId) return json(400, { ok: false, error: "business_id is required." });

  const page = await admin.from("geo_pages").select("*").eq("business_id", businessId).order("updated_at", { ascending: false }).limit(1).maybeSingle();
  const website = String(body.website_url || (page.data && page.data.website_url) || "").trim();
  if (!isPublicHttpUrl(website)) {
    return json(400, { ok: false, error: "Enter a public http or https website URL." });
  }

  try {
    const origin = new URL(website).origin;
    const [home, robots, llms] = await Promise.all([
      fetchText(website),
      fetchText(origin + "/robots.txt"),
      fetchText(origin + "/llms.txt")
    ]);
    const html = inspectHtml(home.text);
    const robotsMap = inspectRobots(robots.ok ? robots.text : "");
    const scored = scoreAudit({
      robots: robotsMap,
      html,
      llms: llms.ok && /#/.test(llms.text),
      https: origin.startsWith("https://"),
      sitemap: /sitemap/i.test(robots.text) || /sitemap/i.test(home.text),
      faq: /faq/i.test(home.text)
    });
    const faqs = page.data
      ? await admin.from("geo_faq_items").select("question_en, answer_en, question_es, answer_es").eq("page_id", page.data.id)
      : { data: [] };
    const patches = auditPatches(page.data || { display_name: "Local business", city: "", city_slug: "market", name_slug: "guide" }, faqs.data || []);
    const inserted = await admin.from("geo_site_audits").insert({
      business_id: businessId,
      website_url: website,
      score: scored.score,
      categories: scored.categories,
      findings: { robots: robotsMap, html, llms: llms.ok, home_status: home.status },
      patches,
      status: "completed"
    }).select("*").maybeSingle();
    if (page.data && website) {
      await admin.from("geo_pages").update({ website_url: website, updated_at: new Date().toISOString() }).eq("id", page.data.id);
    }
    return json(200, { ok: true, audit: inserted.data || { score: scored.score, categories: scored.categories, patches } });
  } catch (error) {
    await admin.from("geo_site_audits").insert({
      business_id: businessId,
      website_url: website,
      score: 0,
      status: "error",
      error: "The website could not be audited."
    });
    return json(200, { ok: false, error: "The website could not be audited." });
  }
});

async function fetchText(url: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, { redirect: "follow", signal: controller.signal, headers: { "User-Agent": "RoleflowGeoAudit/1.0" } });
    const text = await response.text();
    return { ok: response.ok, status: response.status, text: text.slice(0, 200000) };
  } catch (_error) {
    return { ok: false, status: 0, text: "" };
  } finally {
    clearTimeout(timer);
  }
}

async function authorize(req: Request, admin: ReturnType<typeof adminClient>) {
  const secret = await admin.rpc("acq_read_cron_secret");
  const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (secret.data && bearer && bearer === secret.data) return { ok: true, businessId: "" };
  const userClient = createClient(Deno.env.get("SUPABASE_URL") || "", Deno.env.get("SUPABASE_ANON_KEY") || "", {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const user = await userClient.auth.getUser();
  if (user.error || !user.data.user) return { ok: false, businessId: "" };
  let body: Record<string, unknown> = {};
  try { body = await req.clone().json(); } catch (_error) { body = {}; }
  const businessId = String(body.business_id || "");
  if (!businessId) return { ok: false, businessId: "" };
  const access = await userClient.rpc("acq_can_edit", { p_workspace: businessId });
  if (access.data !== true) return { ok: false, businessId: "" };
  return { ok: true, businessId };
}
