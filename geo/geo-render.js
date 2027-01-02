// Crawlable bilingual HTML for /agents/[city]/[name].
// Public copy never names model vendors, never guarantees income or rankings,
// and never invents client testimonials.

import { GEO_ORIGIN, GEO_ROLES, geoRoleLabel, geoRolePhrase } from "./geo-defaults.js";
import { resolveFaqs } from "./geo-faq.js";
import { citationHtml } from "./geo-partner-network.js";
import { pageJsonLd } from "./geo-schema.js";
import { llmsPath, pageUrl, slugify } from "./geo-slug.js";

export function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function pageTitle(profile) {
  const role = geoRoleLabel(profile.role, "es");
  const city = profile.city || "";
  return profile.display_name + " · " + role + " en " + city;
}

export function pageDescription(profile) {
  const role = geoRolePhrase(profile.role, "es");
  const county = profile.county ? "el condado de " + profile.county : "la zona local";
  const text = profile.display_name + " es " + role + " y atiende a la comunidad latina en " + (profile.city || "") + " y " + county + ". Lea preguntas locales en español e inglés, luego envíe una nota o agende una conversación.";
  if (text.length <= 160) return text;
  return text.slice(0, 157).replace(/\s+\S*$/, "") + "...";
}

export function normalizeProfile(raw) {
  const row = raw && typeof raw === "object" ? raw : {};
  const city = String(row.city || "").trim();
  const name = String(row.display_name || row.name || "").trim();
  return {
    id: row.id || null,
    business_id: row.business_id || null,
    role: GEO_ROLES.includes(row.role) ? row.role : "business",
    display_name: name,
    city,
    county: String(row.county || "").trim(),
    state: String(row.state || "").trim(),
    city_slug: slugify(row.city_slug || city),
    name_slug: slugify(row.name_slug || name),
    brokerage: String(row.brokerage || "").trim(),
    license_number: String(row.license_number || "").trim(),
    nmls_id: String(row.nmls_id || "").trim(),
    booking_url: String(row.booking_url || "").trim(),
    contact_email: String(row.contact_email || "").trim(),
    contact_phone: String(row.contact_phone || "").trim(),
    bio_en: String(row.bio_en || "").trim(),
    bio_es: String(row.bio_es || "").trim(),
    area_served: row.area_served || null,
    faqs: row.faqs || [],
    published: row.published !== false,
    county_rows: row.county_rows || [],
    reel_scripts: row.reel_scripts || []
  };
}

function credentialLine(profile, lang) {
  const bits = [];
  if (profile.brokerage) bits.push(profile.brokerage);
  if (profile.license_number) {
    bits.push((lang === "es" ? "Credencial " : "Credential ") + profile.license_number);
  }
  return bits.join(" · ");
}

function faqHtml(faqs, lang) {
  const heading = lang === "es" ? "Preguntas frecuentes" : "Common questions";
  const blocks = faqs.map((item) => {
    const q = lang === "es" ? item.question_es : item.question_en;
    const a = lang === "es" ? item.answer_es : item.answer_en;
    return "<details><summary>" + escapeHtml(q) + "</summary><p>" + escapeHtml(a) + "</p></details>";
  }).join("");
  return '<section class="faq" lang="' + lang + '"><h2>' + heading + "</h2>" + blocks + "</section>";
}

function leadForm(profile, leadEndpoint) {
  const action = escapeHtml(leadEndpoint || "");
  return `<section class="geo-lead" id="contact">
<h2>Haga una pregunta · Ask a question</h2>
<p class="note">Envíe una nota en español o inglés. Este formulario no promete una tarifa, un precio ni un ranking.</p>
<form method="post" action="${action}" data-geo-lead>
<input type="hidden" name="city_slug" value="${escapeHtml(profile.city_slug)}">
<input type="hidden" name="name_slug" value="${escapeHtml(profile.name_slug)}">
<input type="hidden" name="page_id" value="${escapeHtml(profile.id || "")}">
<label>Name · Nombre <input name="name" required maxlength="120" autocomplete="name"></label>
<label>Email <input name="email" type="email" required maxlength="320" autocomplete="email"></label>
<label>Phone · Teléfono <input name="phone" maxlength="40" autocomplete="tel"></label>
<label>Idioma · Language
<select name="lang"><option value="es">Español</option><option value="en">English</option></select>
</label>
<label>Message · Mensaje <textarea name="message" required maxlength="2000" rows="4"></textarea></label>
<label class="hp" aria-hidden="true">Company <input name="company_website" tabindex="-1" autocomplete="off"></label>
<button class="btn" type="submit">Send · Enviar</button>
<p class="lead-status" data-lead-status hidden></p>
</form>
</section>`;
}

export function renderGeoPage(rawProfile, options) {
  const opts = options || {};
  const origin = opts.origin || GEO_ORIGIN;
  const profile = normalizeProfile(rawProfile);
  const faqs = resolveFaqs(profile, {
    faqs: opts.faqs || profile.faqs,
    reelScripts: opts.reelScripts || profile.reel_scripts,
    countyRows: opts.countyRows || profile.county_rows
  });
  const canonical = pageUrl(profile.city_slug, profile.name_slug, origin);
  const title = pageTitle(profile);
  const desc = pageDescription(profile);
  const jsonld = pageJsonLd(profile, faqs, origin);
  const roleEn = geoRoleLabel(profile.role, "en");
  const roleEs = geoRoleLabel(profile.role, "es");
  const credEn = credentialLine(profile, "en");
  const credEs = credentialLine(profile, "es");
  const bioEn = profile.bio_en || (profile.display_name + " serves the Latino community in " + profile.city + " and " + profile.county + " County. This page answers common local questions and offers a direct way to get in touch.");
  const bioEs = profile.bio_es || (profile.display_name + " atiende a la comunidad latina en " + profile.city + " y el condado de " + profile.county + ". Esta página responde preguntas locales frecuentes y ofrece una vía directa de contacto.");
  const book = profile.booking_url
    ? '<p class="cta"><a class="btn" href="' + escapeHtml(profile.booking_url) + '">Book a conversation</a> <a class="btn ghost" href="' + escapeHtml(profile.booking_url) + '" lang="es">Agendar una conversación</a></p>'
    : "";
  const contactBits = [];
  if (profile.contact_phone) contactBits.push('<a href="tel:' + escapeHtml(profile.contact_phone) + '">' + escapeHtml(profile.contact_phone) + "</a>");
  if (profile.contact_email) contactBits.push('<a href="mailto:' + escapeHtml(profile.contact_email) + '">' + escapeHtml(profile.contact_email) + "</a>");
  const leadEndpoint = opts.leadEndpoint || "";
  const previewBanner = opts.preview
    ? '<p class="note" role="status">Draft preview. This hosted page is not published. · Vista previa de borrador. Esta página no está publicada.</p>'
    : "";
  const partners = citationHtml(opts.partnerLinks || [], "es");
  const llmsHref = llmsPath(profile.city_slug, profile.name_slug);
  const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(desc)}">
<link rel="canonical" href="${escapeHtml(canonical)}">
<link rel="alternate" hreflang="en" href="${escapeHtml(canonical)}">
<link rel="alternate" hreflang="es" href="${escapeHtml(canonical)}">
<link rel="alternate" hreflang="x-default" href="${escapeHtml(canonical)}">
<meta property="og:type" content="profile">
<meta property="og:site_name" content="Roleflow">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(desc)}">
<meta property="og:url" content="${escapeHtml(canonical)}">
<meta property="og:image" content="${escapeHtml(origin)}/og-image.png">
<meta property="og:locale" content="es_ES">
<meta property="og:locale:alternate" content="en_US">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${escapeHtml(desc)}">
<meta name="twitter:image" content="${escapeHtml(origin)}/og-image.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@500;700;800&family=Instrument+Sans:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/site.css">
<script type="application/ld+json">
${JSON.stringify(jsonld, null, 1)}
</script>
</head>
<body class="geo agent-page">
<a class="skip" href="#content">Saltar al contenido</a>
<header class="top">
<a class="brand" href="/"><img alt="" src="/assets/logo.jpg" width="34" height="34">Roleflow</a>
<p class="lang"><a href="#es" hreflang="es" lang="es">ES</a> <span aria-hidden="true">|</span> <a href="#en" hreflang="en" lang="en">EN</a></p>
</header>
<main id="content" class="wrap">
${previewBanner}
<nav class="crumbs" aria-label="Breadcrumb"><ol>
<li><a href="/">Roleflow</a></li>
<li><span>${escapeHtml(profile.city)}</span></li>
<li><span aria-current="page">${escapeHtml(profile.display_name)}</span></li>
</ol></nav>
<p class="kicker">${escapeHtml(roleEs)} · ${escapeHtml(profile.city)}, condado de ${escapeHtml(profile.county)}</p>
<h1>${escapeHtml(profile.display_name)}</h1>
<section id="es" lang="es">
<p class="answer">${escapeHtml(bioEs)}</p>
${credEs ? '<p class="note">' + escapeHtml(credEs) + "</p>" : ""}
<p>Atiende ${escapeHtml(profile.city)} y el condado de ${escapeHtml(profile.county)}${profile.state ? ", " + escapeHtml(profile.state) : ""}.</p>
${faqHtml(faqs, "es")}
</section>
<section id="en" lang="en">
<p class="kicker">${escapeHtml(roleEn)} · ${escapeHtml(profile.city)}, ${escapeHtml(profile.county)} County</p>
<p class="answer">${escapeHtml(bioEn)}</p>
${credEn ? '<p class="note">' + escapeHtml(credEn) + "</p>" : ""}
<p>Serves ${escapeHtml(profile.city)} and ${escapeHtml(profile.county)} County${profile.state ? ", " + escapeHtml(profile.state) : ""}.</p>
${faqHtml(faqs, "en")}
</section>
${book}
${contactBits.length ? '<p class="note">' + contactBits.join(" · ") + "</p>" : ""}
${partners}
${leadForm(profile, leadEndpoint)}
<p class="note"><a href="${escapeHtml(llmsHref)}">llms.txt</a></p>
<p class="note">Las páginas se publican en Roleflow. Los datos salen del perfil profesional y de preguntas locales. Los rankings y los resultados de negocio no están garantizados.</p>
</main>
<footer class="geo-foot"><div class="foot-in">
<p class="fine">© Roleflow. Página local publicada. <a href="mailto:diego@roleflow.io">diego@roleflow.io</a></p>
</div></footer>
<script>
(function () {
  var form = document.querySelector("[data-geo-lead]");
  if (!form) return;
  form.addEventListener("submit", function (event) {
    if (!form.getAttribute("action")) return;
    event.preventDefault();
    var status = form.querySelector("[data-lead-status]");
    var data = {};
    new FormData(form).forEach(function (value, key) { data[key] = String(value); });
    fetch(form.action, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) })
      .then(function (res) { return res.json().then(function (body) { return { ok: res.ok, body: body }; }); })
      .then(function (result) {
        if (!status) return;
        status.hidden = false;
        status.textContent = result.body && result.body.ok ? "Thanks. Your note was sent. · Gracias. Su mensaje fue enviado." : ((result.body && result.body.error) || "The note was not sent.");
        if (result.body && result.body.ok) form.reset();
      })
      .catch(function () {
        if (!status) return;
        status.hidden = false;
        status.textContent = "The note was not sent.";
      });
  });
})();
</script>
</body></html>
`;
  return { html, profile, faqs, jsonld, canonical, title, description: desc };
}

export function renderNotFound(city, name, origin) {
  const base = origin || GEO_ORIGIN;
  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Page not found · Roleflow</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="${escapeHtml(base)}/agents/${escapeHtml(city)}/${escapeHtml(name)}">
<link rel="stylesheet" href="/assets/site.css">
</head>
<body class="geo"><main class="wrap"><h1>Page not found</h1>
<p>No published local page matches this address.</p>
<p lang="es">No hay una página local publicada en esta dirección.</p>
</main></body></html>`;
}

export function agentsSitemapXml(pages, origin, articles) {
  const base = String(origin || GEO_ORIGIN).replace(/\/$/, "");
  const urls = (Array.isArray(pages) ? pages : []).filter((page) => page && page.city_slug && page.name_slug);
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'
  ];
  urls.forEach((page) => {
    const loc = pageUrl(page.city_slug, page.name_slug, base);
    const lastmod = String(page.updated_at || page.published_at || "").slice(0, 10);
    lines.push("  <url>");
    lines.push("    <loc>" + loc + "</loc>");
    if (lastmod) lines.push("    <lastmod>" + lastmod + "</lastmod>");
    lines.push('    <xhtml:link rel="alternate" hreflang="en" href="' + loc + '"/>');
    lines.push('    <xhtml:link rel="alternate" hreflang="es" href="' + loc + '"/>');
    lines.push('    <xhtml:link rel="alternate" hreflang="x-default" href="' + loc + '"/>');
    lines.push("  </url>");
  });
  (Array.isArray(articles) ? articles : []).forEach((article) => {
    if (!article || !article.city_slug || !article.name_slug || !article.article_slug) return;
    const loc = base + "/agents/" + article.city_slug + "/" + article.name_slug + "/articles/" + article.article_slug;
    const lastmod = String(article.updated_at || article.published_at || "").slice(0, 10);
    lines.push("  <url>");
    lines.push("    <loc>" + loc + "</loc>");
    if (lastmod) lines.push("    <lastmod>" + lastmod + "</lastmod>");
    lines.push('    <xhtml:link rel="alternate" hreflang="en" href="' + loc + '"/>');
    lines.push('    <xhtml:link rel="alternate" hreflang="es" href="' + loc + '"/>');
    lines.push('    <xhtml:link rel="alternate" hreflang="x-default" href="' + loc + '"/>');
    lines.push("  </url>");
  });
  lines.push("</urlset>");
  return lines.join("\n") + "\n";
}
