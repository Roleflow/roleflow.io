import { GEO_ORIGIN } from "../../geo/geo-defaults.js";
import { agentsSitemapXml } from "../../geo/geo-render.js";
import { rpc } from "./db.mjs";

export default async function handler(_req, res) {
  const listed = await rpc("geo_public_sitemap", {});
  const xml = agentsSitemapXml(listed.error ? [] : listed.data || [], GEO_ORIGIN);
  res.statusCode = 200;
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300");
  res.end(xml);
}
