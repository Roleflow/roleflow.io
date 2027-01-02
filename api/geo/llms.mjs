// Serves /agents/:city/:name/llms.txt for published hosted pages.

import { isSlug, slugify } from "../../geo/geo-slug.js";
import { rpc } from "./db.mjs";

export default async function handler(req, res) {
  const city = slugify(query(req, "city"));
  const name = slugify(query(req, "name"));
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
