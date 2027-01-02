// Server-renders /agents/:city/:name/articles/:slug.

import { GEO_ORIGIN } from "../../geo/geo-defaults.js";
import { renderArticleNotFound, renderGeoArticle } from "../../geo/geo-article-render.js";
import { isSlug, slugify } from "../../geo/geo-slug.js";
import { rpc } from "./db.mjs";

export default async function handler(req, res) {
  const city = slugify(query(req, "city"));
  const name = slugify(query(req, "name"));
  const slug = slugify(query(req, "slug"));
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

function query(req, key) {
  if (req.query && req.query[key]) return String(req.query[key]);
  try {
    return new URL(req.url, "https://www.roleflow.io").searchParams.get(key) || "";
  } catch (_error) {
    return "";
  }
}
