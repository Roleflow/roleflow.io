// Find public Reddit and Quora buyer threads and store bilingual reply drafts.
// Does not post replies. verify_jwt is false; editor JWT is checked here.

import { createClient } from "npm:@supabase/supabase-js@2.117.3";
import { adminClient, json } from "../_shared/gateway-http.js";
import { draftReply, normalizeQuoraHits, normalizeRedditListing, scoreThread, scoutQueries } from "../../../geo/geo-community-scout.js";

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
  const success = await admin.from("realtor_lo_success").select("role, nmls_number, full_name").eq("business_id", businessId).maybeSingle();
  const profile = {
    ...(page.data || {}),
    business_type: (page.data && page.data.business_type) || (success.data && success.data.role) || "business",
    nmls_number: success.data && success.data.nmls_number,
    display_name: (page.data && page.data.display_name) || (success.data && success.data.full_name) || ""
  };

  const found = [];
  for (const query of scoutQueries(profile)) {
    const reddit = await searchReddit(query.q);
    reddit.forEach((thread) => found.push({ ...thread, lang: query.lang }));
    const quora = await searchQuora(query.q);
    quora.forEach((thread) => found.push({ ...thread, lang: query.lang }));
  }

  const saved = [];
  for (const thread of found) {
    const relevance = scoreThread(thread, profile);
    if (relevance < 20) continue;
    const replies = draftReply(thread, profile);
    const row = {
      business_id: businessId,
      source: thread.source,
      thread_id: thread.thread_id,
      title: thread.title,
      url: thread.url,
      snippet: String(thread.body || "").slice(0, 500),
      lang: thread.lang || "en",
      relevance,
      reply_en: replies.reply_en,
      reply_es: replies.reply_es,
      status: "draft",
      updated_at: new Date().toISOString()
    };
    const upserted = await admin.from("geo_community_threads").upsert(row, { onConflict: "business_id,url" }).select("id").maybeSingle();
    if (!upserted.error) saved.push(row);
  }
  return json(200, { ok: true, count: saved.length, threads: saved });
});

async function searchReddit(query: string) {
  try {
    const response = await fetch("https://www.reddit.com/search.json?limit=8&q=" + encodeURIComponent(query), {
      headers: { "User-Agent": "RoleflowGeoScout/1.0" }
    });
    if (!response.ok) return [];
    return normalizeRedditListing(await response.json());
  } catch (_error) {
    return [];
  }
}

async function searchQuora(query: string) {
  try {
    const response = await fetch("https://html.duckduckgo.com/html/?q=" + encodeURIComponent("site:quora.com " + query), {
      headers: { "User-Agent": "RoleflowGeoScout/1.0" }
    });
    if (!response.ok) return [];
    const html = await response.text();
    const hits = [];
    const pattern = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let match;
    while ((match = pattern.exec(html)) && hits.length < 5) {
      const url = decodeDuck(match[1]);
      if (!/quora\.com/i.test(url)) continue;
      hits.push({ url, title: stripTags(match[2]), snippet: "" });
    }
    return normalizeQuoraHits(hits);
  } catch (_error) {
    return [];
  }
}

function decodeDuck(href: string) {
  try {
    const url = new URL(href, "https://duckduckgo.com");
    return url.searchParams.get("uddg") || href;
  } catch (_error) {
    return href;
  }
}

function stripTags(value: string) {
  return String(value || "").replace(/<[^>]+>/g, "").trim();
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
