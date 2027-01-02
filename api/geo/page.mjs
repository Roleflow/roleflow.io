// Server-renders /agents/:city/:name, article pages, and per-page llms.txt.
// vercel.json rewrites the public paths here so the canonical host stays
// https://www.roleflow.io. Unpublished pages render when preview=1 and the
// preview token matches. Article and llms routes share this function so the
// Hobby plan stays within the serverless function limit.

import { GEO_ORIGIN } from "../../geo/geo-defaults.js";
import { renderArticleNotFound, renderGeoArticle } from "../../geo/geo-article-render.js";
import { renderGeoPage, renderNotFound } from "../../geo/geo-render.js";
import { isSlug, slugify } from "../../geo/geo-slug.js";
import { leadEndpoint, rpc } from "./db.mjs";

export default async function handler(req, res) {
  const city = slugify(query(req, "city"));
  const name = slugify(query(req, "name"));
  const view = query(req, "view");
  const slug = slugify(query(req, "slug"));
  if (view === "llms") return serveLlms(res, city, name);
  if (view === "article" || slug) return serveArticle(req, res, city, name, slug);
  return servePage(req, res, city, name);
}

async function servePage(req, res, city, name) {
  const preview = query(req, "preview") === "1";
  const token = query(req, "token");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  if (!isSlug(city) || !isSlug(name)) {
    res.statusCode = 404;
    res.end(renderNotFound(city, name, GEO_ORIGIN));
    return;
  }
  const loaded = preview
    ? await rpc("geo_preview_page", { p_city: city, p_name: name, p_token: token })
    : await rpc("geo_public_page", { p_city: city, p_name: name });
  if (loaded.error || !loaded.data) {
    res.statusCode = 404;
    res.setHeader("Cache-Control", "no-store");
    res.end(renderNotFound(city, name, GEO_ORIGIN));
    return;
  }
  const partners = loaded.data.id
    ? await rpc("geo_public_partner_links", { p_page: loaded.data.id })
    : { data: [] };
  const rendered = renderGeoPage(loaded.data, {
    origin: GEO_ORIGIN,
    faqs: loaded.data.faqs,
    countyRows: loaded.data.county_rows,
    leadEndpoint: leadEndpoint(),
    preview: preview || loaded.data.preview === true,
    partnerLinks: partners.error ? [] : partners.data || []
  });
  res.statusCode = 200;
  res.setHeader("Cache-Control", preview ? "no-store" : "public, max-age=60");
  if (preview) res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.end(rendered.html);
}

async function serveArticle(req, res, city, name, slug) {
  const preview = query(req, "preview") === "1";
  const token = query(req, "token");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  if (!isSlug(city) || !isSlug(name) || !isSlug(slug)) {
    res.statusCode = 404;
    res.end(renderArticleNotFound(city, name, slug, GEO_ORIGIN));
    return;
  }
  const loaded = preview
    ? await rpc("geo_preview_article", { p_city: city, p_name: name, p_slug: slug, p_token: token })
    : await rpc("geo_public_article", { p_city: city, p_name: name, p_slug: slug });
  if (loaded.error || !loaded.data || !loaded.data.article) {
    res.statusCode = 404;
    res.setHeader("Cache-Control", "no-store");
    res.end(renderArticleNotFound(city, name, slug, GEO_ORIGIN));
    return;
  }
  const rendered = renderGeoArticle(loaded.data.page, loaded.data.article, {
    origin: GEO_ORIGIN,
    preview: preview || loaded.data.preview === true
  });
  res.statusCode = 200;
  res.setHeader("Cache-Control", preview ? "no-store" : "public, max-age=60");
  if (preview) res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.end(rendered.html);
}

async function serveLlms(res, city, name) {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  if (!isSlug(city) || !isSlug(name)) {
    res.statusCode = 404;
    res.end("Not found.\n");
    return;
  }
  const loaded = await rpc("geo_public_llms", { p_city: city, p_name: name });
  if (loaded.error || !loaded.data) {
    res.statusCode = 404;
    res.setHeader("Cache-Control", "no-store");
    res.end("Not found.\n");
    return;
  }
  res.statusCode = 200;
  res.setHeader("Cache-Control", "public, max-age=300");
  res.end(String(loaded.data));
}

function query(req, key) {
  if (req.query && req.query[key]) return String(req.query[key]);
  try {
    return new URL(req.url, "https://www.roleflow.io").searchParams.get(key) || "";
  } catch (_error) {
    return "";
  }
}
