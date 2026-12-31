import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

const pricing = read("pricing/index.html");
const homepage = read("index.html");
const terms = read("terms/index.html");
const vercel = JSON.parse(read("vercel.json"));
const llms = read("llms.txt");
const sitemap = read("sitemap.xml");
const siteConfig = read("assets/site-config.js");

assert.match(pricing, /<html lang="es">/);
assert.match(homepage, /<html lang="es">/);
assert.match(terms, /<html lang="es">/);
assert.match(pricing, /\$797\/mes/);
assert.match(pricing, /\$997\/mes/);
assert.match(pricing, /3 días gratis \(\$0 hoy\)\. Después \$797\/mes/);
assert.match(pricing, /3 días gratis \(\$0 hoy\)\. Después \$997\/mes/);
assert.doesNotMatch(pricing, /\$397/);
assert.doesNotMatch(pricing, /\$497/);
assert.doesNotMatch(pricing, /Month 3\+|mes 3\+|Mes 3\+/);
assert.match(pricing, /Sin garantía de ingresos/);
assert.match(pricing, /Contenido \+ Agente SDR de DMs/);
assert.match(pricing, /Más elegido/);
assert.match(pricing, /GEO local/);
assert.match(pricing, /4\.33/);
assert.match(pricing, /\$4,747\/mes/);
assert.match(pricing, /<s>\$3,597\/mes<\/s>/);
assert.match(pricing, /<s>\$4,747\/mes<\/s>/);
assert.match(pricing, /extremo bajo del equipo contratado/);
assert.match(pricing, /equipo contratado completo/);
assert.match(pricing, /\$2,000 \+ \$1,300 \+ \$1,150 \+ \$297 = \$4,747\/mes/);
assert.equal(2000 + 1300 + 297, 3597);
assert.equal(2000 + 1300 + 1150 + 297, 4747);
assert.match(pricing, /\$56,964\/año/);
assert.match(pricing, /\$17,716\/mes/);
assert.match(pricing, /\$212,592\/año/);
assert.equal(797 * 12, 9564);
assert.equal(997 * 12, 11964);
assert.match(pricing, /200 seguidores/);
assert.match(pricing, /Comment-to-DM/);
assert.match(pricing, /notas de voz/);
assert.match(pricing, /CSV/);
assert.match(pricing, /seguimiento/);
assert.match(pricing, /Todo lo incluido, en/);
assert.match(pricing, /ChatGPT, Claude, Gemini y Perplexity/);
assert.match(pricing, /data-plan-checkout/);
assert.match(pricing, /data-plan="starter"/);
assert.match(pricing, /data-plan="growth"/);
assert.match(pricing, /STRIPE_PLAN_397_PRICE_ID/);
assert.match(pricing, /negocios high-ticket/);
assert.match(pricing, /1 a 5 clientes high-ticket/);
assert.match(pricing, /sin contratar un equipo de marketing|sin contratar un <em class="serif">equipo de marketing<\/em>/);
assert.match(pricing, /mercado latino/);
assert.match(pricing, /coaching high-ticket, agencias, consultoría/);
assert.match(pricing, /no garantiza ingresos, rankings, leads ni cierres/);
assert.doesNotMatch(pricing, /real estate|mortgage|realtor|loan officer|brokerage|nmls/i);
assert.doesNotMatch(pricing, /service-based businesses/);
assert.doesNotMatch(pricing, /BabyLoveGrowth|Valiant|Zernio|Grok Bot|OpenAI|Anthropic|ElevenLabs/);
assert.doesNotMatch(pricing, /guaranteed (income|rankings|leads|#1)/i);
assert.doesNotMatch(pricing, /testimonial|5\.0 on Google|happy clients/i);
assert.doesNotMatch(pricing, /\$249 setup/);
assert.doesNotMatch(pricing, /Checkout opens when the matching price is configured/);
assert.doesNotMatch(pricing, /Until then, the button stays on this page/);
assert.doesNotMatch(terms, /Voice notes are recordings the customer uploads/);
assert.doesNotMatch(pricing, /County site/);
assert.doesNotMatch(pricing, /Site plus follow-up/);
assert.match(siteConfig, /https:\/\/buy\.stripe\.com\/bJeeVeenW9vhdRaeyTdAk0a/);
assert.match(siteConfig, /https:\/\/buy\.stripe\.com\/00waEY4Nm7n914oduPdAk0b/);
assert.doesNotMatch(siteConfig, /5kQ14obbK8rddRaduPdAk07|aFafZifs0bDp6oI8avdAk08/);
assert.match(read("account/onboarding/app.js"), /https:\/\/buy\.stripe\.com\/bJeeVeenW9vhdRaeyTdAk0a/);
assert.match(read("account/onboarding/app.js"), /https:\/\/buy\.stripe\.com\/00waEY4Nm7n914oduPdAk0b/);

const jsonLd = [...pricing.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
assert.equal(jsonLd.length, 1);
JSON.parse(jsonLd[0][1]);

assert.match(homepage, /href="\/pricing\/"/);
assert.match(homepage, /id="latino"/);
assert.match(homepage, /Contenido \+ Agente SDR de DMs/);
assert.match(homepage, /GEO local/);
assert.match(homepage, /Más que una agencia\. Sin nóminas ni/);
assert.match(homepage, /\$4,747\/mes/);
assert.match(homepage, /<s>\$3,597\/mes<\/s>/);
assert.match(homepage, /<s>\$4,747\/mes<\/s>/);
assert.match(homepage, /extremo bajo del equipo contratado/);
assert.match(homepage, /equipo contratado completo/);
assert.match(homepage, /Tu captación, en/);
assert.match(homepage, /id="what-you-get"/);
assert.match(homepage, /id="que-incluye"/);
assert.match(homepage, /id="precios"/);
assert.match(homepage, /id="plans"/);
assert.match(homepage, /data-plan-checkout/);
assert.match(homepage, /data-plan="starter"/);
assert.match(homepage, /data-plan="growth"/);
assert.match(homepage, /Ejemplo ilustrativo/);
assert.match(homepage, /enlace mágico|enlace de acceso/);
assert.match(homepage, /\/account\/onboarding\//);
assert.doesNotMatch(homepage, /Apply To Work Together/);
assert.doesNotMatch(homepage, /See pricing/);
assert.doesNotMatch(homepage, /100% revenue share/);
assert.doesNotMatch(homepage, /Only Pay <em class="serif">Per Close<\/em>/);
assert.doesNotMatch(homepage, /The bilingual county site, inquiry capture/);
assert.doesNotMatch(homepage, /BabyLoveGrowth|Valiant|Zernio|Grok Bot/);
assert.doesNotMatch(homepage, /Recorded voice notes/);
const homeCss = read("assets/home.css");
assert.match(homeCss, /\.edge-mark\{[^}]*clamp\(2\.1rem,4\.6vw,3rem\)/);
assert.match(homeCss, /\.hired-compare s\{font:700 clamp\(2\.1rem,4\.6vw,3rem\)/);

assert.match(terms, /\$797 al mes/);
assert.match(terms, /\$997 al mes/);
assert.match(terms, /Contenido \+ Agente SDR de DMs/);
assert.doesNotMatch(terms, /\$397/);
assert.doesNotMatch(terms, /\$497/);
assert.doesNotMatch(terms, /Month 3\+|mes 3\+|Mes 3\+/);

const pricingRedirect = vercel.redirects.find((row) => row.source === "/pricing");
assert.equal(pricingRedirect.destination, "/pricing/");
assert.equal(vercel.redirects.some((row) => row.source === "/pricing/" && row.destination === "/"), false);

assert.match(llms, /https:\/\/www\.roleflow\.io\/pricing\//);
assert.match(llms, /Content \+ DM SDR Agent/);
assert.match(sitemap, /https:\/\/www\.roleflow\.io\/pricing\//);

const publicFiles = [
  "index.html",
  "pricing/index.html",
  "terms/index.html",
  "llms.txt",
  "faq/index.html",
  "vs/mochi/index.html",
  "vs/ripdrip/index.html",
  "best-ai-dm-setters/index.html",
  "account/onboarding/app.js",
  "account/onboarding/form-model.js"
];
for (const file of publicFiles) {
  const text = read(file);
  assert.doesNotMatch(text, /100% revenue share/, file);
  assert.doesNotMatch(text, /No setup fee and no monthly retainer/, file);
  assert.doesNotMatch(text, /\$249 setup \+ 10% of growth/, file);
  assert.doesNotMatch(text, /BabyLoveGrowth|Valiant|Grok Bot/, file);
  assert.doesNotMatch(text, /\$397/, file);
  const withoutMochi = text
    .replaceAll("$149, $297, and $497", "")
    .replaceAll("$149, $297 y $497", "")
    .replaceAll("Pro $497", "")
    .replaceAll("Pro at $497", "")
    .replaceAll("$497/month", "");
  assert.doesNotMatch(withoutMochi, /\$497/, file);
}
assert.match(homepage, /\$797\/mes/);
assert.match(homepage, /\$997\/mes/);
assert.match(homepage, /\$9,564\/año/);
assert.match(homepage, /\$11,964\/año/);
assert.doesNotMatch(homepage, /\$397/);
assert.doesNotMatch(homepage, /\$497/);
assert.match(llms, /\$797\/mo/);
assert.match(llms, /\$997\/mo/);
assert.doesNotMatch(llms, /\$397|\$497/);

console.log("pricing page tests passed");
