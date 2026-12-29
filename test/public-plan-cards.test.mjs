import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

const homepage = read("index.html");
const pricing = read("pricing/index.html");

const publicFiles = [
  "index.html",
  "pricing/index.html",
  "terms/index.html",
  "faq/index.html",
  "about/index.html",
  "privacy/index.html",
  "resources/index.html",
  "login/index.html",
  "signup/index.html",
  "llms.txt",
  "sitemap.xml",
  "assets/site-config.js",
  "assets/home-motion.js",
  "assets/home.css",
  "assets/plan-checkout.js",
  "assets/public-i18n.js"
];

for (const file of publicFiles) {
  assert.doesNotMatch(read(file), /skool/i, file);
}

assert.doesNotMatch(read("assets/site-config.js"), /SKOOL_URL/);
assert.doesNotMatch(homepage, /skool-link|#skool|Skool Crew|comunidad en Skool/i);
assert.doesNotMatch(pricing, /skool-link|#skool|Skool Crew|comunidad en Skool/i);

const starterDeliverables = [
  "Agente SDR de Instagram DM 24/7 con Claude (en español e inglés)",
  "Máximo una pregunta por turno para cualificar sin parecer bot",
  "Envío exacto de tu enlace de agenda tras cualificar",
  "Opción de traspaso automático a manual cuando respondes tú desde Instagram",
  "Generador de Contenido / guiones bilingües de Trial Reels listos para grabar y subir (cuentas con 200+ seguidores para publicación orgánica)",
  "Onboarding guiado de 6 pasos con siembra automática del prompt y configuración de marca",
  "Panel unificado (Agent Workforce) con control total para editar prompts y activar o pausar el agente en cualquier momento",
  "Sin contratos de permanencia (cancela antes del día 3 sin coste)"
];

const growthDeliverables = [
  "Todo lo incluido en Starter",
  "Agente SDR de Instagram DM 24/7 con Claude (ES/EN, 1 pregunta por turno, tu enlace de agenda exacto y traspaso a manual desde Instagram)",
  "Generador de Contenido / guiones bilingües de Trial Reels (200+ seguidores para publicación orgánica)",
  "Onboarding guiado de 6 pasos y panel unificado Agent Workforce",
  "Visibilidad GEO en IA completa",
  "Página GEO pública bilingüe alojada y estructurada para motores de IA (ChatGPT, Claude, Gemini)",
  "4 preguntas frecuentes bilingües sembradas y editables + formulario de captación en tu página GEO",
  "Panel de AI GEO Visibility con scorecard de visibilidad, desglose por consulta y motor de IA, y checklist de mejoras",
  "Seguimiento de mercados locales y competidores configurados en tu onboarding",
  "Condición clara desde el Mes 3:",
  "Si alcanzas Top-5 en tu mercado local, eliges $797/mes o 10% por cada venta generada desde tu página GEO; si no, sigues en $497/mes."
];

function planCards(html, label) {
  const cards = [...html.matchAll(/<article class="plan-card[\s\S]*?<\/article>/g)].map((match) => match[0]);
  assert.equal(cards.length, 2, label + " should render two plan cards");
  return { starter: cards[0], growth: cards[1] };
}

function assertExpandedCards(html, label) {
  const { starter, growth } = planCards(html, label);
  assert.match(starter, /\$397\/mes/);
  assert.match(starter, /<s>\$3,597\/mes<\/s>/);
  assert.match(starter, /\$0 hoy/);
  assert.match(growth, /\$497\/mes/);
  assert.match(growth, /<s>\$4,747\/mes<\/s>/);
  assert.match(growth, /\$0 hoy/);
  assert.doesNotMatch(starter, /<details|<summary|plan-summary|hidden/);
  assert.doesNotMatch(growth, /<details|<summary|plan-summary|hidden/);
  for (const line of starterDeliverables) {
    assert.match(starter, new RegExp(line.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), label + " Starter: " + line);
    assert.match(starter, /data-en="/);
  }
  for (const line of growthDeliverables) {
    assert.match(growth, new RegExp(line.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), label + " Growth: " + line);
  }
  const starterItems = [...starter.matchAll(/<li\b/g)];
  const growthItems = [...growth.matchAll(/<li\b/g)];
  assert.equal(starterItems.length, starterDeliverables.length, label + " Starter should list every deliverable");
  assert.equal(growthItems.length, 7, label + " Growth should list Starter coverage plus GEO deliverables");
  assert.doesNotMatch(starter + growth, /Comment-to-DM|notas de voz|CSV|follow-up|seguimiento automático/i);
  assert.doesNotMatch(starter + growth, /BabyLoveGrowth|Valiant|Zernio|Grok Bot|Realtor|Atlas/i);
}

assertExpandedCards(homepage, "/");
assertExpandedCards(pricing, "/pricing/");

assert.match(read("assets/site-config.js"), /https:\/\/buy\.stripe\.com\/5kQ14obbK8rddRaduPdAk07/);
assert.match(read("assets/site-config.js"), /https:\/\/buy\.stripe\.com\/aFafZifs0bDp6oI8avdAk08/);
assert.match(read("assets/home.css"), /\.hired-compare s\{font:700 clamp\(2\.1rem,4\.6vw,3rem\)/);
assert.match(read("assets/home.css"), /\.edge-mark\{[^}]*clamp\(2\.1rem,4\.6vw,3rem\)/);

console.log("public plan cards tests passed");
