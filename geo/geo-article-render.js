// Crawlable bilingual HTML for hosted GEO articles and per-page llms.txt.

import { GEO_ORIGIN } from "./geo-defaults.js";
import { citationHtml } from "./geo-partner-network.js";
import { articleUrl, pageUrl } from "./geo-slug.js";
import { escapeHtml } from "./geo-render.js";

export function renderGeoArticle(page, article, options) {
  const opts = options || {};
  const origin = opts.origin || GEO_ORIGIN;
  const profile = page || {};
  const row = article || {};
  const canonical = articleUrl(profile.city_slug, profile.name_slug, row.article_slug, origin);
  const hosted = pageUrl(profile.city_slug, profile.name_slug, origin);
  const jsonld = row.jsonld || {};
  const faqs = Array.isArray(row.faqs) ? row.faqs : [];
  const partners = citationHtml(opts.partnerLinks || [], "es") + citationHtml(opts.partnerLinks || [], "en");
  const preview = opts.preview ? '<p class="note">Draft preview. This article is not published.</p>' : "";
  const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${escapeHtml(row.title_es || row.title_en || profile.display_name)}</title>
<meta name="description" content="${escapeHtml((row.answer_island_es || row.answer_island_en || "").slice(0, 160))}">
<link rel="canonical" href="${escapeHtml(canonical)}">
<link rel="alternate" hreflang="en" href="${escapeHtml(canonical)}">
<link rel="alternate" hreflang="es" href="${escapeHtml(canonical)}">
<link rel="alternate" hreflang="x-default" href="${escapeHtml(canonical)}">
<link rel="stylesheet" href="/assets/site.css">
<script type="application/ld+json">
${JSON.stringify(jsonld, null, 1)}
</script>
</head>
<body class="geo agent-page">
<header class="top"><a class="brand" href="/">Roleflow</a></header>
<main class="wrap">
${preview}
<nav class="crumbs"><a href="${escapeHtml(hosted)}">${escapeHtml(profile.display_name || "")}</a></nav>
<section id="es" lang="es">
<h1>${escapeHtml(row.title_es || "")}</h1>
<p class="answer">${escapeHtml(row.answer_island_es || "")}</p>
${paragraphs(row.body_es)}
${faqBlock(faqs, "es")}
</section>
<section id="en" lang="en">
<h1>${escapeHtml(row.title_en || "")}</h1>
<p class="answer">${escapeHtml(row.answer_island_en || "")}</p>
${paragraphs(row.body_en)}
${faqBlock(faqs, "en")}
</section>
${partners}
<p class="note">Los rankings y los resultados de negocio no están garantizados. Rankings and business results are not guaranteed.</p>
</main>
</body></html>`;
  return { html, canonical, jsonld };
}

export function renderArticleNotFound(city, name, slug, origin) {
  const base = origin || GEO_ORIGIN;
  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Article not found · Roleflow</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="${escapeHtml(base)}/agents/${escapeHtml(city)}/${escapeHtml(name)}/articles/${escapeHtml(slug)}">
<link rel="stylesheet" href="/assets/site.css">
</head>
<body class="geo"><main class="wrap"><h1>Article not found</h1>
<p>No published article matches this address.</p>
<p lang="es">No hay un artículo publicado en esta dirección.</p>
</main></body></html>`;
}

function paragraphs(text) {
  return String(text || "").split(/\n\n+/).filter(Boolean).map((part) => "<p>" + escapeHtml(part) + "</p>").join("");
}

function faqBlock(faqs, lang) {
  const heading = lang === "es" ? "Preguntas frecuentes" : "Common questions";
  const blocks = faqs.map((item) => {
    const q = lang === "es" ? item.question_es : item.question_en;
    const a = lang === "es" ? item.answer_es : item.answer_en;
    return "<details><summary>" + escapeHtml(q) + "</summary><p>" + escapeHtml(a) + "</p></details>";
  }).join("");
  return '<section class="faq"><h2>' + heading + "</h2>" + blocks + "</section>";
}
