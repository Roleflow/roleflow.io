import assert from "node:assert/strict";
import fs from "node:fs";
import { fallbackFaqs, resolveFaqs } from "../geo/geo-faq.js";
import { mergeFaqsWithReels } from "../geo/geo-reel-adapter.js";
import { renderGeoPage, agentsSitemapXml } from "../geo/geo-render.js";
import { assertJsonLd, pageJsonLd } from "../geo/geo-schema.js";
import { pageUrl, slugify } from "../geo/geo-slug.js";

const realtor = {
  role: "realtor",
  display_name: "Luis Ortega",
  city: "Austin",
  county: "Travis",
  state: "TX",
  license_number: "TX-555111",
  brokerage: "Ortega Studio",
  booking_url: "https://example.com/book",
  city_slug: "austin",
  name_slug: "luis-ortega"
};

const loan = {
  role: "loan_officer",
  display_name: "Ana Morales",
  city: "Austin",
  county: "Travis",
  state: "TX",
  nmls_id: "123456",
  brokerage: "Hill Country Advisors"
};

assert.equal(slugify("Luis Ortega"), "luis-ortega");
assert.equal(pageUrl("austin", "luis-ortega"), "https://www.roleflow.io/agents/austin/luis-ortega");

const realtorFaqs = fallbackFaqs(realtor);
assert.equal(realtorFaqs.length, 5);
assert.match(realtorFaqs[0].question_en, /high-ticket business/);
assert.match(realtorFaqs[0].question_es, /negocio de alto ticket|comunidad latina/);
assert.doesNotMatch(JSON.stringify(realtorFaqs), /Realtor|loan officer|mortgage|NMLS|real estate/i);

const rendered = renderGeoPage(realtor, { leadEndpoint: "https://example.test/geo-lead" });
assert.match(rendered.html, /<html lang="es">/);
assert.match(rendered.html, /<link rel="canonical" href="https:\/\/www.roleflow.io\/agents\/austin\/luis-ortega">/);
assert.match(rendered.html, /hreflang="es"/);
assert.match(rendered.html, /LocalBusiness/);
assert.match(rendered.html, /FAQPage/);
assert.match(rendered.html, /Credencial TX-555111|Credential TX-555111/);
assert.match(rendered.html, /Preguntas frecuentes/);
assert.match(rendered.html, /Haga una pregunta/);
assert.match(rendered.html, /company_website/);
assert.doesNotMatch(rendered.html, /OpenAI|Anthropic|Gemini|ChatGPT|#1 ranking|testimonial/i);
assert.match(rendered.html, /no están garantizados/);
assert.doesNotMatch(rendered.html, /Realtor|Loan Officer|NMLS|real estate|mortgage|brokerage/i);
assertJsonLd(rendered.jsonld);
assert.equal(rendered.jsonld["@graph"][0]["@type"], "LocalBusiness");
assert.ok(rendered.jsonld["@graph"][0].areaServed.some((area) => area.name === "Austin"));
assert.ok(rendered.jsonld["@graph"][0].areaServed.some((area) => /Travis County/.test(area.name)));

const lo = renderGeoPage(loan);
assert.equal(lo.jsonld["@graph"][0]["@type"], "LocalBusiness");
assert.doesNotMatch(lo.html, /NMLS 123456/);
assertJsonLd(pageJsonLd(lo.profile, lo.faqs));

const stored = resolveFaqs(realtor, {
  faqs: [{ question_en: "Custom EN?", answer_en: "Custom answer.", question_es: "¿Personalizada?", answer_es: "Respuesta." }]
});
assert.equal(stored[0].question_en, "Custom EN?");

const merged = mergeFaqsWithReels([], [{
  id: "reel-1",
  question_en: "How do inspections work in Travis County?",
  answer_en: "Buyers usually schedule an inspection after an offer is accepted.",
  question_es: "¿Cómo funcionan las inspecciones en el condado de Travis?",
  answer_es: "Los compradores suelen programar la inspección después de aceptar una oferta."
}]);
assert.equal(merged[0].source, "reel_script");
assert.equal(merged[0].reel_script_id, "reel-1");

const sitemap = agentsSitemapXml([{ city_slug: "austin", name_slug: "luis-ortega", updated_at: "2026-12-27T00:00:00Z" }]);
assert.match(sitemap, /https:\/\/www.roleflow.io\/agents\/austin\/luis-ortega/);
assert.match(sitemap, /hreflang="es"/);

const vercel = fs.readFileSync(new URL("../vercel.json", import.meta.url), "utf8");
assert.match(vercel, /\/agents\/:city\/:name/);
assert.match(vercel, /sitemap-agents.xml/);
assert.match(fs.readFileSync(new URL("../robots.txt", import.meta.url), "utf8"), /sitemap-agents.xml/);
assert.match(fs.readFileSync(new URL("../acquire/ai-visibility-panel.js", import.meta.url), "utf8"), /renderGeoPagePanel/);
assert.match(fs.readFileSync(new URL("../acquire/geo-page-panel.js", import.meta.url), "utf8"), /geo-page-edit/);
assert.doesNotMatch(fs.readFileSync(new URL("../acquire/client-nav.mjs", import.meta.url), "utf8"), /tab: "geo"/);
assert.match(fs.readFileSync(new URL("../acquire/client-nav.mjs", import.meta.url), "utf8"), /AI GEO Visibility/);
assert.match(fs.readFileSync(new URL("../acquire/client-nav.mjs", import.meta.url), "utf8"), /Agent Workforce/);

console.log("geo page tests passed");
