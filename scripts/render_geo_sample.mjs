#!/usr/bin/env node
// Render a sample bilingual GEO page for local review.
//   node scripts/render_geo_sample.mjs coaching
//   node scripts/render_geo_sample.mjs --out /tmp/geo-sample.html

import fs from "node:fs";
import path from "node:path";
import { renderGeoPage } from "../geo/geo-render.js";
import { assertJsonLd } from "../geo/geo-schema.js";

const outFlag = process.argv.indexOf("--out");
const outPath = outFlag >= 0 ? process.argv[outFlag + 1] : "";

const profile = {
  role: "coaching",
  display_name: "Ana Ruiz",
  city: "Austin",
  county: "Travis",
  state: "TX",
  brokerage: "Ruiz Coaching",
  booking_url: "https://www.roleflow.io/",
  bio_en: "Ana Ruiz is a coach serving Latino clients in Austin and Travis County. This sample page lists the service area and common consultation questions in English and Spanish.",
  bio_es: "Ana Ruiz es coach y atiende a clientes latinos en Austin y el condado de Travis. Esta página de muestra indica la zona de servicio y preguntas frecuentes en español e inglés."
};

const rendered = renderGeoPage(profile, { leadEndpoint: "https://xrsipofgofvjiskmsgij.supabase.co/functions/v1/geo-lead" });
assertJsonLd(rendered.jsonld);
if (outPath) {
  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  fs.writeFileSync(path.resolve(outPath), rendered.html);
  console.error("wrote", outPath);
} else {
  process.stdout.write(rendered.html);
}
