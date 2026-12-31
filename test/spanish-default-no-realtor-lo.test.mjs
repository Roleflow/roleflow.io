import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { COPY, BUSINESS_TYPE_OPTIONS, ROLES, validateOnboarding } from "../account/onboarding/form-model.js";
import { buildRealtorSetterPrompt, starterFaqs } from "../acquire/realtor-client.mjs";
import { fallbackFaqs } from "../geo/geo-faq.js";
import { renderGeoPage } from "../geo/geo-render.js";
import { buildReelScript } from "../supabase/functions/_shared/realtor-script.js";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const FORBIDDEN = /\b(realtors?|real estate|loan officers?|mortgages?|brokerages?|nmls|bienes ra[ií]ces|hipotecas?|inmobiliarias?)\b/i;

function visibleCopy(text) {
  return String(text || "")
    .replace(/\/account\/onboarding\//g, "")
    .replace(/\/account\/realtor-onboarding\//g, "")
    .replace(/\/account\/realtor-lo\//g, "")
    .replace(/\/admin\/realtor-lo\//g, "")
    .replace(/\/signup\/realtor\//g, "")
    .replace(/renderRealtor[A-Za-z]*/g, "")
    .replace(/realtor[A-Za-z0-9_-]*/gi, "")
    .replace(/Realtor[A-Za-z0-9]*/g, "")
    .replace(/product_module = 'realtor_lo'/g, "")
    .replace(/["']realtor["']/g, "")
    .replace(/["']loan_officer["']/g, "")
    .replace(/["']both["']/g, "")
    .replace(/\bnmls(_id|_number)?\b/gi, "")
    .replace(/\bbrokerage(_or_lender)?\b/gi, "");
}

function assertClean(label, text) {
  assert.doesNotMatch(visibleCopy(text), FORBIDDEN, label);
}

function publicVisibleText(html) {
  const translated = [];
  for (const match of String(html).matchAll(/\sdata-(?:en|es)=("([^"]*)"|'([^']*)')/g)) {
    translated.push(match[2] ?? match[3] ?? "");
  }
  const withoutTags = String(html)
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/?script\b[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  return `${withoutTags}\n${translated.join("\n")}`;
}

const homepage = read("index.html");
const pricing = read("pricing/index.html");
const terms = read("terms/index.html");
[
  ["/", homepage],
  ["/pricing/", pricing],
  ["/terms/", terms]
].forEach(([route, html]) => {
  assert.doesNotMatch(publicVisibleText(html), /realtor/i, route);
});
assert.match(homepage, /href="\/account\/onboarding\/"/);
assert.match(homepage, /la configuración inicial/);
assert.match(homepage, /workspace onboarding/);
assert.match(homepage, /<html lang="es">/);
assert.match(pricing, /<html lang="es">/);
assert.match(terms, /<html lang="es">/);
assert.match(homepage, /data-lang-toggle="es"/);
assert.match(homepage, /data-lang-toggle="en"/);
assert.match(pricing, /\$797\/mes/);
assert.match(pricing, /\$997\/mes/);
assert.doesNotMatch(pricing, /\$397/);
assert.doesNotMatch(pricing, /\$497/);
assert.match(pricing, /<s>\$3,597\/mes<\/s>/);
assert.match(pricing, /<s>\$4,747\/mes<\/s>/);
assert.match(pricing, /Setter humano de DMs/);
assert.match(pricing, /Social Media Manager \/ contenido corto/);
assert.match(pricing, /SEO local \/ GEO/);
assert.match(pricing, /CRM \(GoHighLevel Agency Unlimited\)/);
assert.match(pricing, /\$2,000\/mes/);
assert.match(pricing, /\$10,000\/mes/);
assert.match(pricing, /\$1,300\/mes/);
assert.match(pricing, /\$5,600\/mes/);
assert.match(pricing, /\$1,150\/mes/);
assert.match(pricing, /\$1,819\/mes/);
assert.match(pricing, /\$297\/mes/);
assert.match(read("assets/site-config.js"), /https:\/\/buy\.stripe\.com\/bJeeVeenW9vhdRaeyTdAk0a/);
assert.match(read("assets/site-config.js"), /https:\/\/buy\.stripe\.com\/00waEY4Nm7n914oduPdAk0b/);
assert.match(read("account/onboarding/app.js"), /https:\/\/buy\.stripe\.com\/bJeeVeenW9vhdRaeyTdAk0a/);
assert.match(read("account/onboarding/app.js"), /https:\/\/buy\.stripe\.com\/00waEY4Nm7n914oduPdAk0b/);
assert.match(read("assets/home.css"), /\.hired-compare s\{font:700 clamp\(2\.1rem,4\.6vw,3rem\)/);

[
  "index.html",
  "pricing/index.html",
  "terms/index.html",
  "about/index.html",
  "faq/index.html",
  "llms.txt",
  "account/onboarding/index.html",
  "account/onboarding/form-model.js",
  "account/onboarding/app.js",
  "account/acquisition/index.html",
  "acquire/realtor-client.mjs",
  "acquire/realtor-pages.js",
  "acquire/geo-page-panel.js",
  "geo/geo-render.js",
  "geo/geo-faq.js",
  "geo/geo-defaults.js",
  "geo/geo-schema.js",
  "supabase/functions/geo-page/index.ts",
  "supabase/functions/realtor-reels/index.ts",
  "supabase/functions/_shared/realtor-script.js"
].forEach((file) => assertClean(file, read(file)));

assert.deepEqual(BUSINESS_TYPE_OPTIONS.map((row) => row[0]), [
  "coaching",
  "agency",
  "consulting",
  "local_service",
  "info_product",
  "business"
]);
assert.equal(ROLES.includes("realtor"), false);
assert.equal(ROLES.includes("loan_officer"), false);
assert.doesNotMatch(JSON.stringify(COPY), /Realtor|Loan Officer|Real Estate|Mortgage|Brokerage|NMLS|bienes raíces|hipoteca/i);
assert.match(read("account/onboarding/index.html"), /<html lang="es">/);
assert.match(read("account/acquisition/index.html"), /<html lang="es">/);
assert.doesNotMatch(read("account/onboarding/app.js"), /id: "license_id"|getElementById\("license_id"\)/);

const prompt = buildRealtorSetterPrompt({
  language: "es",
  full_name: "Maya Chen",
  company: "Chen Coaching",
  role: "realtor",
  market: "Harris, TX",
  booking_link: "https://calendly.com/maya/intro"
});
assert.match(prompt, /una pregunta de calificación por turno/);
assert.match(prompt, /https:\/\/calendly.com\/maya\/intro/);
assertClean("setter prompt", prompt);

const faqs = starterFaqs({ display_name: "Maya Chen", city: "Houston", county: "Harris", role: "loan_officer" });
assert.equal(faqs.length, 4);
assertClean("starter faqs", JSON.stringify(faqs));

const geoFaqs = fallbackFaqs({ role: "both", display_name: "Maya Chen", city: "Houston", county: "Harris", state: "TX" });
assertClean("geo fallback faqs", JSON.stringify(geoFaqs));

const page = renderGeoPage({
  role: "realtor",
  display_name: "Maya Chen",
  city: "Houston",
  county: "Harris",
  state: "TX",
  brokerage: "Chen Coaching",
  booking_url: "https://example.com/book",
  city_slug: "houston",
  name_slug: "maya-chen"
});
assert.match(page.html, /<html lang="es">/);
assertClean("geo page", page.html);
assert.equal(page.jsonld["@graph"][0]["@type"], "LocalBusiness");

const script = buildReelScript({
  language: "es",
  county: "Harris",
  state: "TX",
  city: "Houston",
  role: "loan_officer"
});
assertClean("reel script", JSON.stringify(script));
assert.doesNotMatch(script.voiceover, /Home in Five|FHA|comprar casa/i);

const migration = read("supabase/migrations/20261228235500_spanish_default_no_realtor_lo.sql");
assert.match(migration, /NOT APPLIED/);
assert.match(migration, /realtor_save_onboarding/);
assert.match(migration, /realtor_setter_prompt/);
assert.match(migration, /realtor_geo_faqs/);
assert.match(migration, /product_module = 'realtor_lo'/);
assert.match(migration, /alter column language set default 'es'/);
assert.doesNotMatch(migration, /drop table/i);
assertClean("sql seeded copy", migration.replace(/realtor_[a-z_]+/g, "").replace(/'realtor'/g, "").replace(/'loan_officer'/g, "").replace(/'both'/g, ""));

const checked = validateOnboarding({
  language: "es",
  role: "coaching",
  full_name: "Maya Chen",
  company: "Chen Studio",
  county: "Harris",
  state: "TX",
  timezone: "America/Chicago",
  website: "chen.example",
  instagram: "@mayachen",
  booking_link: "https://calendly.com/maya/intro"
});
assert.equal(checked.ok, true);

console.log("spanish default no realtor lo tests passed");
