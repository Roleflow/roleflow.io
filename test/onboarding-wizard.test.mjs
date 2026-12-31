import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  BUSINESS_TYPE_OPTIONS,
  COPY,
  normalizeInstagram,
  normalizeWebsite,
  previewAnswers,
  validateOnboarding,
  validateStep
} from "../account/onboarding/form-model.js";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

assert.equal(normalizeWebsite("ruizstudio.example"), "https://ruizstudio.example");
assert.equal(normalizeWebsite("https://ruizstudio.example/path"), "https://ruizstudio.example/path");
assert.equal(normalizeWebsite("not a domain"), "");
assert.equal(normalizeInstagram("@RuizStudio"), "ruizstudio");
assert.equal(normalizeInstagram("https://instagram.com/RuizStudio/"), "ruizstudio");
assert.equal(normalizeInstagram("instagram.com/ruiz.studio"), "ruiz.studio");

assert.equal(validateStep(1, { website: "", instagram: "@ruiz" }).ok, false);
assert.equal(validateStep(1, { website: "ruizstudio.example", instagram: "" }).ok, false);
assert.equal(validateStep(1, { website: "ruizstudio.example", instagram: "@ruizstudio" }).ok, true);
assert.equal(validateStep(1, { website: "", instagram: "" }).errors.website, "website");
assert.equal(validateStep(1, { website: "", instagram: "" }).errors.instagram, "instagram");

const preview = previewAnswers("es");
assert.equal(validateOnboarding(preview).ok, true);
assert.equal(validateOnboarding({ ...preview, website: "", instagram: preview.instagram }).ok, false);
assert.equal(validateOnboarding({ ...preview, instagram: "" }).ok, false);

assert.deepEqual(BUSINESS_TYPE_OPTIONS.map((row) => row[0]), [
  "coaching",
  "agency",
  "consulting",
  "local_service",
  "info_product",
  "business"
]);
assert.equal(COPY.es.step1_title, "Tu web, Instagram y meta");
assert.equal(COPY.es.step1_kicker, "Web, Instagram y meta");
assert.equal(COPY.es.step2_kicker, "Mercado e idioma");
assert.equal(COPY.es.step3_kicker, "Tu negocio");
assert.equal(COPY.es.step4_kicker, "Competidores");
assert.equal(COPY.es.step5_kicker, "Plan personalizado, marca y voz");
assert.equal(COPY.es.step6_kicker, "Prueba gratis de 3 días");
assert.equal(COPY.es.step6_title, "Prueba tu configuración gratis durante 3 días");
assert.equal(COPY.en.step6_title, "Try your setup free for 3 days");
assert.equal(COPY.es.step6_body, "Primeros 3 días gratis, después $797/mes (Starter) o $997/mes (Growth)");
assert.equal(COPY.en.step6_body, "First 3 days free, then $797/mo (Starter) or $997/mo (Growth).");
assert.equal(COPY.es.plan_starter, "Starter · $797/mes");
assert.equal(COPY.es.plan_growth, "Growth · $997/mes");
assert.equal(COPY.en.plan_starter, "Starter · $797/mo");
assert.equal(COPY.en.plan_growth, "Growth · $997/mo");
assert.equal(COPY.es.step_of, "Paso {n} de 6");
assert.equal(COPY.es.start, "Empezar");
assert.equal(COPY.es.next, "Continuar");
assert.equal(COPY.es.save, "Guardar y abrir mi espacio");
assert.equal(COPY.es.start_trial, "Empezar mi prueba gratis de 3 días");
assert.equal(COPY.es.see_plans, "Ver todos los planes");
assert.equal(COPY.es.plan_title, "Tu plan de activación en Roleflow");
assert.equal(COPY.es.see_why, "Ver por qué");
assert.equal(COPY.es.illustrative, "Ejemplo ilustrativo");
assert.equal(COPY.es.activate_eyebrow, "LO QUE ROLEFLOW ACTIVA PARA TI");
assert.equal(COPY.es.trial_today, "Hoy: $0 y acceso inmediato");
assert.equal(COPY.es.trial_day3, "Día 3: primer cobro si no cancelas");
assert.equal(validateStep(2, { market_tags: [], markets: "" }).ok, false);
assert.equal(validateStep(2, { market_tags: ["Texas"], primary_language: "es" }).ok, true);
assert.equal(validateStep(4, {}).ok, true);
assert.equal(COPY.es.coaching, "Coaching high-ticket");
assert.equal(COPY.es.agency, "Agencia");
assert.equal(COPY.es.consulting, "Consultoría");
assert.equal(COPY.es.local_service, "Servicio local / Clínica");
assert.equal(COPY.es.info_product, "Infoproducto");
assert.equal(COPY.es.business, "Otro negocio high-ticket");

const html = read("account/onboarding/index.html");
const app = read("account/onboarding/app.js");
const model = read("account/onboarding/form-model.js");
assert.match(html, /<html lang="es">/);
assert.match(html, /wizard.css/);
assert.match(app, /preview.*=== "1"|params.get\("preview"\) === "1"/);
assert.match(app, /realtor_save_onboarding/);
assert.match(app, /bJeeVeenW9vhdRaeyTdAk0a/);
assert.match(app, /00waEY4Nm7n914oduPdAk0b/);
assert.match(read("assets/site-config.js"), /bJeeVeenW9vhdRaeyTdAk0a/);
assert.match(read("assets/site-config.js"), /00waEY4Nm7n914oduPdAk0b/);
assert.doesNotMatch(JSON.stringify(COPY), /\+21%|\+79%|testimonial|garant/i);
assert.match(app, /Paso|step_of/);
assert.match(app, /workspace-preview/);
assert.match(app, /wizard-app/);
assert.match(read("account/onboarding/wizard.css"), /grid-template-columns:1fr 1fr/);
assert.doesNotMatch(html + app + JSON.stringify(COPY), /G2|g2\.com/);
function visibleCopy(text) {
  return String(text || "")
    .replace(/\/account\/onboarding\//g, "")
    .replace(/realtor-onboarding/g, "")
    .replace(/realtor_save_onboarding/g, "")
    .replace(/realtor_lo/g, "")
    .replace(/acq_realtor_onboarding/g, "")
    .replace(/["']realtor["']/g, "")
    .replace(/["']loan_officer["']/g, "")
    .replace(/["']both["']/g, "");
}
assert.doesNotMatch(visibleCopy(html + app + model + JSON.stringify(COPY)), /Realtor|Loan Officer|Real Estate|Mortgage|Brokerage|NMLS|bienes raíces|hipoteca/i);
assert.doesNotMatch(html + app + model + JSON.stringify(COPY), /BabyLoveGrowth|Valiant|Zernio|Grok Bot/);
assert.doesNotMatch(html + app + model + JSON.stringify(COPY), /\$397|\$497/);
assert.match(app, /\$797\/mes/);
assert.match(app, /\$997\/mes/);
assert.doesNotMatch(JSON.stringify(COPY), /—/);
assert.doesNotMatch(COPY.es.title + COPY.en.title + COPY.es.body + COPY.en.body, /[\u{1F300}-\u{1FAFF}]/u);

console.log("onboarding wizard tests passed");
