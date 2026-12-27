// Crawlable GEO page HTML and agents sitemap. verify_jwt is false.
// Vercel rewrites /agents/:city/:name here when the Node renderer is not used.
// Canonical URLs stay on https://www.roleflow.io.

import { adminClient } from "../_shared/gateway-http.js";
import { GEO_ORIGIN } from "../../../geo/geo-defaults.js";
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
  if (!isSlug(city) || !isSlug(name)) {
    return html(404, renderNotFound(city, name, GEO_ORIGIN));
  }

  const admin = adminClient();
  const loaded = await admin.rpc("geo_public_page", { p_city: city, p_name: name });
  if (loaded.error || !loaded.data) return html(404, renderNotFound(city, name, GEO_ORIGIN));

  const leadEndpoint = (Deno.env.get("SUPABASE_URL") || "").replace(/\/$/, "") + "/functions/v1/geo-lead";
  const rendered = renderGeoPage(loaded.data, {
    origin: GEO_ORIGIN,
    faqs: loaded.data.faqs,
    countyRows: loaded.data.county_rows,
    leadEndpoint
  });
  return html(200, rendered.html);
});

async function sitemap() {
  const admin = adminClient();
  const listed = await admin.rpc("geo_public_sitemap");
  const xml = agentsSitemapXml(listed.error ? [] : listed.data || [], GEO_ORIGIN);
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

function html(status: number, body: string) {
  return new Response(body, {
    status,
    headers: {
      ...corsHtml,
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": status === 200 ? "public, max-age=60" : "no-store"
    }
  });
}
