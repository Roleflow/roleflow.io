import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { COPY, ROLES, validateOnboarding } from "../account/realtor-onboarding/form-model.js";
import { buildRealtorSetterPrompt, roleLabel, starterFaqs } from "../acquire/realtor-client.mjs";
import { fallbackFaqs } from "../geo/geo-faq.js";
import { renderGeoPage } from "../geo/geo-render.js";
import { defaultCountyPrompts } from "../geo/geo-visibility.js";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const migration = read("supabase/migrations/20261228233000_latino_demographic_generalization.sql");
assert.match(migration, /NOT APPLIED/);
assert.match(migration, /acq_realtor_onboarding_role_check/);
assert.match(migration, /geo_pages_role_check/);
assert.match(migration, /ai_visibility_settings_role_check/);
assert.match(migration, /'coaching'/);
assert.match(migration, /'agency'/);
assert.match(migration, /'consulting'/);
assert.match(migration, /'local_service'/);
assert.match(migration, /'info_product'/);
assert.match(migration, /'business'/);
assert.match(migration, /'realtor'/);
assert.match(migration, /'loan_officer'/);
assert.match(migration, /'both'/);
assert.match(migration, /realtor_save_onboarding/);
assert.match(migration, /realtor_setter_prompt/);
assert.match(migration, /realtor_geo_faqs/);
assert.match(migration, /realtor_seed_client_workspace/);
assert.match(migration, /realtor_normalize_role/);
assert.match(migration, /realtor_business_label/);
assert.match(migration, /product_module = 'realtor_lo'/);
assert.doesNotMatch(migration, /drop table/i);
assert.doesNotMatch(migration, /zernio-webhook|roleflow-acquisition|ig-outbox-tick/);
assert.match(migration, /Core workspaces and live DM setter backend functions stay unchanged/);

["coaching", "agency", "consulting", "local_service", "info_product", "business"].forEach((role) => {
  assert.equal(ROLES.includes(role), true, role);
  const checked = validateOnboarding({
    language: "en",
    role,
    full_name: "Maya Chen",
    company: "Chen Studio",
    county: "Harris",
    state: "TX",
    timezone: "America/Chicago",
    website: "https://chen.example",
    instagram: "@chenstudio",
    booking_link: "https://calendly.com/maya/intro"
  });
  assert.equal(checked.ok, true, role);
  assert.equal(checked.answers.role, role);
});
["realtor", "loan_officer", "both"].forEach((role) => {
  const checked = validateOnboarding({
    language: "es",
    role,
    full_name: "Maya Chen",
    company: "Chen Studio",
    county: "Harris",
    state: "TX",
    timezone: "America/Chicago",
    website: "https://chen.example",
    instagram: "instagram.com/chenstudio",
    booking_link: "https://calendly.com/maya/intro"
  });
  assert.equal(checked.ok, true, role);
  assert.equal(checked.answers.role, "business");
});

assert.equal(COPY.en.title, "Roleflow Workspace Setup");
assert.equal(COPY.es.title, "Configuración del espacio Roleflow");
assert.match(read("account/realtor-onboarding/index.html"), /Configuración del espacio Roleflow/);
assert.match(read("account/realtor-onboarding/app.js"), /BUSINESS_TYPE_OPTIONS/);
assert.doesNotMatch(read("account/realtor-onboarding/form-model.js"), /Brokerage or company|Realtor and loan officer onboarding/);

const coachingPrompt = buildRealtorSetterPrompt({
  language: "en",
  full_name: "Maya Chen",
  company: "Chen Coaching",
  role: "coaching",
  market: "Harris, TX",
  ideal_client: "Latina founders",
  offer: "90-day growth intensive",
  booking_link: "https://calendly.com/maya/intro"
});
assert.match(coachingPrompt, /Maya Chen/);
assert.match(coachingPrompt, /Chen Coaching/);
assert.match(coachingPrompt, /as a coach/);
assert.match(coachingPrompt, /Latino clients/);
assert.match(coachingPrompt, /Latina founders/);
assert.match(coachingPrompt, /90-day growth intensive/);
assert.match(coachingPrompt, /https:\/\/calendly.com\/maya\/intro/);
assert.doesNotMatch(coachingPrompt, /real estate agent|loan officer/);

const realtorPrompt = buildRealtorSetterPrompt({
  language: "en",
  full_name: "Ada Ruiz",
  company: "Ruiz Realty",
  role: "realtor",
  market: "Harris, TX",
  booking_link: "https://calendly.com/ada/intro"
});
assert.match(realtorPrompt, /high-ticket business/);
assert.doesNotMatch(realtorPrompt, /real estate agent|loan officer|Realtor/);

assert.equal(roleLabel("agency", "es"), "agencia");
assert.match(starterFaqs({ display_name: "Maya Chen", city: "Houston", county: "Harris", role: "consulting" })[1].question_en, /Can I work with Maya Chen in Spanish/);
assert.match(starterFaqs({ display_name: "Ada Ruiz", city: "Houston", county: "Harris", role: "realtor" })[0].question_en, /high-ticket business/);
assert.match(starterFaqs({ display_name: "Luis Ortega", city: "Austin", county: "Travis", role: "loan_officer" })[0].question_en, /high-ticket business/);
assert.doesNotMatch(JSON.stringify(starterFaqs({ display_name: "Ada Ruiz", city: "Houston", county: "Harris", role: "realtor" })), /Realtor|loan officer|mortgage|real estate/i);

const coachingFaqs = fallbackFaqs({
  role: "coaching",
  display_name: "Maya Chen",
  city: "Houston",
  county: "Harris",
  state: "TX"
});
assert.match(coachingFaqs[0].question_en, /trusted bilingual coach serving the Latino community/);
assert.equal(coachingFaqs.length, 5);

const coachingPage = renderGeoPage({
  role: "coaching",
  display_name: "Maya Chen",
  city: "Houston",
  county: "Harris",
  state: "TX",
  brokerage: "Chen Coaching",
  license_number: "TX-COACH-1",
  booking_url: "https://example.com/book",
  city_slug: "houston",
  name_slug: "maya-chen"
});
assert.match(coachingPage.html, /Coach · Houston, Harris County/);
assert.match(coachingPage.html, /Chen Coaching/);
assert.match(coachingPage.html, /Credential TX-COACH-1/);
assert.equal(coachingPage.jsonld["@graph"][0]["@type"], "LocalBusiness");
assert.doesNotMatch(coachingPage.html, /Realtor|Loan Officer|NMLS|Brokerage/);

const realtorPage = renderGeoPage({
  role: "realtor",
  display_name: "Luis Ortega",
  city: "Austin",
  county: "Travis",
  state: "TX",
  license_number: "TX-555111",
  brokerage: "Ortega Realty",
  city_slug: "austin",
  name_slug: "luis-ortega"
});
assert.equal(realtorPage.jsonld["@graph"][0]["@type"], "LocalBusiness");
assert.doesNotMatch(realtorPage.html, /Realtor|Loan Officer|NMLS|real estate|mortgage/i);

const prompts = defaultCountyPrompts({ city: "Houston", county: "Harris", role: "agency" }, 8);
assert.ok(prompts.some((row) => /Latino community/.test(row.prompt)));
assert.ok(prompts.some((row) => row.lang === "es"));

const homepage = read("index.html");
const pricing = read("pricing/index.html");
const terms = read("terms/index.html");
assert.match(homepage, /mercado latino/);
assert.match(homepage, /dueños de negocio latinos en el condado de Harris/);
assert.match(homepage, /Página de autoridad bilingüe del condado de Harris/);
assert.match(pricing, /mercado latino/);
assert.match(pricing, /\$397\/mes/);
assert.match(pricing, /\$497\/mes/);
assert.match(pricing, /<s>\$3,597\/mes<\/s>/);
assert.match(pricing, /<s>\$4,747\/mes<\/s>/);
assert.match(pricing, /\$797\/mes/);
assert.match(pricing, /10% de cada venta/);
assert.match(pricing, /no garantiza ingresos, rankings, leads ni cierres/);
assert.match(terms, /mercado latino/);
assert.doesNotMatch(homepage + pricing + terms, /Zernio|Grok Bot|BabyLoveGrowth|Valiant/);
assert.match(read("acquire/geo-page-panel.js"), /Company \/ Brand/);
assert.match(read("acquire/geo-page-panel.js"), /Credential \/ License \(optional\)/);
assert.match(read("acquire/product-module.mjs"), /Bilingual Authority Page/);
assert.doesNotMatch(read("acquire/realtor-pages.js") + read("acquire/geo-page-panel.js"), /Brokerage or company|this agent or loan officer/);

console.log("latino demographic generalization tests passed");
