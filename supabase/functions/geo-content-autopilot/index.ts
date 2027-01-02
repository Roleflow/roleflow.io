// Generate or publish the bilingual 30-day GEO content plan.
// Editors POST { business_id, action }. verify_jwt is false; the function
// checks the user JWT or the acquisition cron secret.

import { createClient } from "npm:@supabase/supabase-js@2.117.3";
import { adminClient, json } from "../_shared/gateway-http.js";
import { buildPlanArticles, wordpressPayload } from "../../../geo/geo-content-engine.js";
import { weeklyGbpPosts } from "../../../geo/geo-gbp.js";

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

  const action = String(body.action || "generate");
  try {
    if (action === "generate") return json(200, await generatePlan(admin, businessId));
    if (action === "publish") return json(200, await publishArticle(admin, businessId, String(body.article_id || "")));
    if (action === "export") return json(200, await exportArticle(admin, businessId, String(body.article_id || "")));
    if (action === "wordpress") return json(200, await pushWordpress(admin, businessId, body));
    if (action === "gbp") return json(200, await generateGbp(admin, businessId));
    return json(400, { ok: false, error: "Unknown action." });
  } catch (error) {
    return json(500, { ok: false, error: String(error && (error as Error).message ? (error as Error).message : error) });
  }
});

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

async function loadProfile(admin: ReturnType<typeof adminClient>, businessId: string) {
  await admin.rpc("geo_ensure_page", { p_business: businessId });
  const page = await admin.from("geo_pages").select("*").eq("business_id", businessId).order("updated_at", { ascending: false }).limit(1).maybeSingle();
  const success = await admin.from("realtor_lo_success").select("*").eq("business_id", businessId).maybeSingle();
  return {
    ...(page.data || {}),
    business_type: (page.data && page.data.business_type) || (success.data && success.data.role) || (page.data && page.data.role) || "business",
    nmls_number: (success.data && success.data.nmls_number) || (page.data && page.data.nmls_id) || "",
    state: (page.data && page.data.state) || "",
    page_id: page.data && page.data.id
  };
}

async function generatePlan(admin: ReturnType<typeof adminClient>, businessId: string) {
  const profile = await loadProfile(admin, businessId);
  if (!profile.page_id) return { ok: false, error: "Hosted page is missing." };
  const articles = buildPlanArticles(profile, new Date().toISOString().slice(0, 10));
  for (const article of articles) {
    await admin.from("geo_articles").upsert({
      business_id: businessId,
      page_id: profile.page_id,
      article_slug: article.article_slug,
      scheduled_for: article.scheduled_for,
      cluster: article.cluster,
      title_en: article.title_en,
      title_es: article.title_es,
      question_en: article.question_en,
      question_es: article.question_es,
      answer_island_en: article.answer_island_en,
      answer_island_es: article.answer_island_es,
      body_en: article.body_en,
      body_es: article.body_es,
      faqs: article.faqs,
      jsonld: article.jsonld,
      html_en: article.html_en,
      html_es: article.html_es,
      status: "draft",
      updated_at: new Date().toISOString()
    }, { onConflict: "page_id,article_slug" });
  }
  await generateGbp(admin, businessId);
  return { ok: true, count: articles.length };
}

async function publishArticle(admin: ReturnType<typeof adminClient>, businessId: string, articleId: string) {
  if (!articleId) return { ok: false, error: "article_id is required." };
  const updated = await admin.from("geo_articles").update({
    status: "published",
    published_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  }).eq("id", articleId).eq("business_id", businessId).select("id").maybeSingle();
  if (updated.error || !updated.data) return { ok: false, error: "Could not publish the article." };
  return { ok: true, id: updated.data.id };
}

async function exportArticle(admin: ReturnType<typeof adminClient>, businessId: string, articleId: string) {
  const row = await admin.from("geo_articles").select("*").eq("id", articleId).eq("business_id", businessId).maybeSingle();
  if (row.error || !row.data) return { ok: false, error: "Article not found." };
  return { ok: true, html: row.data.html_en, html_es: row.data.html_es, jsonld: row.data.jsonld, wordpress: wordpressPayload(row.data) };
}

async function pushWordpress(admin: ReturnType<typeof adminClient>, businessId: string, body: Record<string, unknown>) {
  const exported = await exportArticle(admin, businessId, String(body.article_id || ""));
  if (!exported.ok) return exported;
  const endpoint = String(body.wordpress_url || "").replace(/\/$/, "");
  const user = String(body.wordpress_user || "");
  const password = String(body.wordpress_password || "");
  if (!endpoint || !user || !password) return { ok: false, error: "WordPress URL, user, and application password are required." };
  const response = await fetch(endpoint + "/wp-json/wp/v2/posts", {
    method: "POST",
    headers: {
      Authorization: "Basic " + btoa(user + ":" + password),
      "Content-Type": "application/json"
    },
    body: JSON.stringify(exported.wordpress)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) return { ok: false, error: "WordPress did not accept the draft." };
  await admin.from("geo_articles").update({ status: "exported", updated_at: new Date().toISOString() }).eq("id", String(body.article_id || "")).eq("business_id", businessId);
  return { ok: true, wordpress_id: payload.id || null, link: payload.link || "" };
}

async function generateGbp(admin: ReturnType<typeof adminClient>, businessId: string) {
  const profile = await loadProfile(admin, businessId);
  const posts = weeklyGbpPosts(profile);
  for (const post of posts) {
    await admin.from("geo_gbp_posts").upsert({
      business_id: businessId,
      week_start: post.week_start,
      lang: post.lang,
      kind: post.kind,
      title: post.title,
      body: post.body,
      cta: post.cta,
      status: "draft",
      updated_at: new Date().toISOString()
    }, { onConflict: "business_id,week_start,lang,kind" });
  }
  return { ok: true, count: posts.length };
}
