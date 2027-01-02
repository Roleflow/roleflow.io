// Crawlable GEO page HTML, articles, llms.txt, and agents sitemap. verify_jwt is false.
// Vercel rewrites /agents/:city/:name here when the Node renderer is not used.
// Canonical URLs stay on https://www.roleflow.io.
// preview=1 plus a matching token renders unpublished drafts.

import { adminClient } from "../_shared/gateway-http.js";
import { GEO_ORIGIN } from "../../../geo/geo-defaults.js";
import { renderArticleNotFound, renderGeoArticle } from "../../../geo/geo-article-render.js";
import { agentsSitemapXml, renderGeoPage, renderNotFound } from "../../../geo/geo-render.js";
import { isSlug, slugify } from "../../../geo/geo-slug.js";

const corsHtml = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type"
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHtml });
  if (req.method !== "GET") {
    return new Response("Use GET.", { status: 405, headers: { ...corsHtml, "Content-Type": "text/plain; charset=utf-8" } });
  }

  const url = new URL(req.url);
  const action = url.searchParams.get("action") || "";
  if (action === "sitemap" || url.pathname.endsWith("/sitemap")) {
    return sitemap();
  }

  const city = slugify(url.searchParams.get("city") || pathPart(url, 0));
  const name = slugify(url.searchParams.get("name") || pathPart(url, 1));
  const articleSlug = slugify(url.searchParams.get("slug") || articlePart(url));
  const preview = url.searchParams.get("preview") === "1";
  const token = url.searchParams.get("token") || "";

  if (url.searchParams.get("llms") === "1" || url.pathname.endsWith("/llms.txt") || action === "llms") {
    return llms(city, name);
  }
  if (articleSlug && (url.pathname.includes("/articles/") || url.searchParams.get("slug"))) {
    return article(city, name, articleSlug, preview, token);
  }
  if (!isSlug(city) || !isSlug(name)) {
    return html(404, renderNotFound(city, name, GEO_ORIGIN));
  }

  const admin = adminClient();
  const loaded = preview
    ? await admin.rpc("geo_preview_page", { p_city: city, p_name: name, p_token: token })
    : await admin.rpc("geo_public_page", { p_city: city, p_name: name });
  if (loaded.error || !loaded.data) return html(404, renderNotFound(city, name, GEO_ORIGIN));

  const partners = loaded.data.id
    ? await admin.rpc("geo_public_partner_links", { p_page: loaded.data.id })
    : { data: [] };
  const leadEndpoint = (Deno.env.get("SUPABASE_URL") || "").replace(/\/$/, "") + "/functions/v1/geo-lead";
  const rendered = renderGeoPage(loaded.data, {
    origin: GEO_ORIGIN,
    faqs: loaded.data.faqs,
    countyRows: loaded.data.county_rows,
    leadEndpoint,
    preview: preview || loaded.data.preview === true,
    partnerLinks: partners.error ? [] : partners.data || []
  });
  return html(200, rendered.html, preview);
});

async function article(city: string, name: string, slug: string, preview: boolean, token: string) {
  if (!isSlug(city) || !isSlug(name) || !isSlug(slug)) {
    return html(404, renderArticleNotFound(city, name, slug, GEO_ORIGIN));
  }
  const admin = adminClient();
  const loaded = preview
    ? await admin.rpc("geo_preview_article", { p_city: city, p_name: name, p_slug: slug, p_token: token })
    : await admin.rpc("geo_public_article", { p_city: city, p_name: name, p_slug: slug });
  if (loaded.error || !loaded.data || !loaded.data.article) {
    return html(404, renderArticleNotFound(city, name, slug, GEO_ORIGIN));
  }
  const rendered = renderGeoArticle(loaded.data.page, loaded.data.article, {
    origin: GEO_ORIGIN,
    preview: preview || loaded.data.preview === true
  });
  return html(200, rendered.html, preview);
}

async function llms(city: string, name: string) {
  if (!isSlug(city) || !isSlug(name)) {
    return new Response("Not found.\n", { status: 404, headers: { ...corsHtml, "Content-Type": "text/plain; charset=utf-8" } });
  }
  const admin = adminClient();
  const loaded = await admin.rpc("geo_public_llms", { p_city: city, p_name: name });
  if (loaded.error || !loaded.data) {
    return new Response("Not found.\n", { status: 404, headers: { ...corsHtml, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  }
  return new Response(String(loaded.data), {
    status: 200,
    headers: { ...corsHtml, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300" }
  });
}

async function sitemap() {
  const admin = adminClient();
  const listed = await admin.rpc("geo_public_sitemap");
  const articles = await admin.rpc("geo_public_article_sitemap");
  const xml = agentsSitemapXml(listed.error ? [] : listed.data || [], GEO_ORIGIN, articles.error ? [] : articles.data || []);
  return new Response(xml, {
    status: 200,
    headers: { ...corsHtml, "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300" }
  });
}

function pathPart(url: URL, index: number) {
  const parts = url.pathname.split("/").filter(Boolean);
  const agentsAt = parts.lastIndexOf("agents");
  if (agentsAt >= 0) return parts[agentsAt + 1 + index] || "";
  return parts[parts.length - 2 + index] || "";
}

function articlePart(url: URL) {
  const parts = url.pathname.split("/").filter(Boolean);
  const articlesAt = parts.lastIndexOf("articles");
  if (articlesAt >= 0) return parts[articlesAt + 1] || "";
  return "";
}

function html(status: number, body: string, preview = false) {
  return new Response(body, {
    status,
    headers: {
      ...corsHtml,
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": status === 200 && !preview ? "public, max-age=60" : "no-store",
      ...(preview ? { "X-Robots-Tag": "noindex, nofollow" } : {})
    }
  });
}
