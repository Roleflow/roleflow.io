#!/usr/bin/env node
// Render a sample bilingual GEO page for local review.
//   node scripts/render_geo_sample.mjs realtor
//   node scripts/render_geo_sample.mjs loan_officer --out /tmp/geo-sample.html

import fs from "node:fs";
import path from "node:path";
import { renderGeoPage } from "../geo/geo-render.js";
import { assertJsonLd } from "../geo/geo-schema.js";

const role = process.argv[2] === "loan_officer" ? "loan_officer" : "realtor";
const outFlag = process.argv.indexOf("--out");
const outPath = outFlag >= 0 ? process.argv[outFlag + 1] : "";

const profile = role === "loan_officer"
  ? {
    role: "loan_officer",
    display_name: "Ana Morales",
    city: "Austin",
    county: "Travis",
    state: "TX",
    nmls_id: "123456",
    brokerage: "Hill Country Lending",
    booking_url: "https://www.roleflow.io/",
    bio_en: "Ana Morales is a loan officer serving purchase borrowers in Austin and Travis County. This sample page lists areas served and common buyer questions in English and Spanish.",
    bio_es: "Ana Morales es oficial de préstamos y atiende a compradores en Austin y el condado de Travis. Esta página de muestra indica las zonas y preguntas frecuentes en inglés y español."
  }
  : {
    role: "realtor",
    display_name: "Luis Ortega",
    city: "Austin",
    county: "Travis",
    state: "TX",
    license_number: "TX-555111",
    brokerage: "Ortega Realty",
    booking_url: "https://www.roleflow.io/",
    bio_en: "Luis Ortega is a Realtor serving buyers in Austin and Travis County. This sample page lists areas served and common buyer questions in English and Spanish.",
    bio_es: "Luis Ortega es Realtor y atiende a compradores en Austin y el condado de Travis. Esta página de muestra indica las zonas y preguntas frecuentes en inglés y español."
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
