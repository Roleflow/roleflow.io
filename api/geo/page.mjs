// Server-renders /agents/:city/:name for crawlers.
// vercel.json rewrites the public path here so the canonical host stays
// https://www.roleflow.io.

import { GEO_ORIGIN } from "../../geo/geo-defaults.js";
import { renderGeoPage, renderNotFound } from "../../geo/geo-render.js";
import { isSlug, slugify } from "../../geo/geo-slug.js";
import { leadEndpoint, rpc } from "./db.mjs";

export default async function handler(req, res) {
  const city = slugify(query(req, "city"));
  const name = slugify(query(req, "name"));
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  if (!isSlug(city) || !isSlug(name)) {
    res.statusCode = 404;
    res.end(renderNotFound(city, name, GEO_ORIGIN));
    return;
  }
  const loaded = await rpc("geo_public_page", { p_city: city, p_name: name });
  if (loaded.error || !loaded.data) {
    res.statusCode = 404;
    res.setHeader("Cache-Control", "no-store");
    res.end(renderNotFound(city, name, GEO_ORIGIN));
    return;
  }
  const rendered = renderGeoPage(loaded.data, {
    origin: GEO_ORIGIN,
    faqs: loaded.data.faqs,
    countyRows: loaded.data.county_rows,
    leadEndpoint: leadEndpoint()
  });
  res.statusCode = 200;
  res.setHeader("Cache-Control", "public, max-age=60");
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
