// Bilingual 30-day buyer-question calendar and Q&A article builder.
// Template-backed so a workspace can generate a plan without waiting on a model.
// Copy stays factual and never promises rankings, income, leads, or closings.

import { GEO_ORIGIN } from "./geo-defaults.js";
import { credentialLabel, visibilityRolePhrase } from "./geo-role-map.js";
import { articleUrl, pageUrl, slugify } from "./geo-slug.js";

const CLUSTERS = [
  { id: "local_fit", en: "Who helps clients in this city?", es: "¿Quién ayuda a clientes en esta ciudad?" },
  { id: "first_step", en: "What should someone prepare before the first conversation?", es: "¿Qué debe preparar alguien antes de la primera conversación?" },
  { id: "costs", en: "Which local costs or timelines should people ask about?", es: "¿Qué costos o plazos locales conviene preguntar?" },
  { id: "spanish", en: "Can the conversation happen in Spanish?", es: "¿La conversación puede ser en español?" },
  { id: "credentials", en: "Which credentials should a buyer verify?", es: "¿Qué credenciales debe verificar un comprador?" },
  { id: "compare", en: "How should someone compare local options?", es: "¿Cómo conviene comparar opciones locales?" }
];

export function thirtyDayCalendar(profile, startDate) {
  const src = normalizeProfile(profile);
  const start = startDate ? new Date(startDate + "T00:00:00Z") : new Date();
  const days = [];
  for (let index = 0; index < 30; index += 1) {
    const date = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + index));
    const cluster = CLUSTERS[index % CLUSTERS.length];
    const question = dayQuestion(src, cluster, index);
    days.push({
      day_index: index + 1,
      scheduled_for: date.toISOString().slice(0, 10),
      cluster: cluster.id,
      question_en: question.en,
      question_es: question.es,
      article_slug: slugify(question.en).slice(0, 72) || ("day-" + (index + 1)),
      status: "planned"
    });
  }
  return days;
}

export function buildArticle(profile, day, extras) {
  const src = normalizeProfile(profile);
  const item = day && typeof day === "object" ? day : {};
  const opts = extras || {};
  const slug = item.article_slug || slugify(item.question_en || "local-question");
  const faqs = articleFaqs(src, item);
  const answerEn = answerIsland(src, item, "en");
  const answerEs = answerIsland(src, item, "es");
  const bodyEn = articleBody(src, item, faqs, "en", opts.internalLinks);
  const bodyEs = articleBody(src, item, faqs, "es", opts.internalLinks);
  const jsonld = articleJsonLd(src, item, faqs, slug, opts.origin);
  return {
    article_slug: slug,
    scheduled_for: item.scheduled_for || "",
    cluster: item.cluster || "",
    title_en: item.question_en,
    title_es: item.question_es,
    question_en: item.question_en,
    question_es: item.question_es,
    answer_island_en: answerEn,
    answer_island_es: answerEs,
    body_en: bodyEn,
    body_es: bodyEs,
    faqs,
    jsonld,
    html_en: exportHtml(src, { title: item.question_en, answer: answerEn, body: bodyEn, faqs, lang: "en", jsonld }),
    html_es: exportHtml(src, { title: item.question_es, answer: answerEs, body: bodyEs, faqs, lang: "es", jsonld }),
    status: item.status || "draft"
  };
}

export function buildPlanArticles(profile, startDate, extras) {
  return thirtyDayCalendar(profile, startDate).map((day) => buildArticle(profile, day, extras));
}

export function llmsTxt(profile, articles, origin) {
  const src = normalizeProfile(profile);
  const base = String(origin || GEO_ORIGIN).replace(/\/$/, "");
  const hosted = pageUrl(src.city_slug, src.name_slug, base);
  const lines = [
    "# " + src.display_name,
    "",
    "> " + src.display_name + " is a " + visibilityRolePhrase(src, "en") + " serving the Latino community in " + src.city + (src.state ? ", " + src.state : "") + ". This file lists the hosted guide and published buyer-question articles. Rankings and business results are not guaranteed.",
    "",
    "## Guide",
    "- [" + src.display_name + "](" + hosted + ")",
    "",
    "## Articles"
  ];
  (Array.isArray(articles) ? articles : []).filter((row) => row && row.status === "published").forEach((row) => {
    lines.push("- [" + (row.title_en || row.article_slug) + "](" + articleUrl(src.city_slug, src.name_slug, row.article_slug, base) + ")");
  });
  if (src.booking_url) {
    lines.push("", "## Contact", "- [Book a conversation](" + src.booking_url + ")");
  }
  return lines.join("\n") + "\n";
}

export function wordpressPayload(article) {
  const row = article && typeof article === "object" ? article : {};
  return {
    title: row.title_en || "",
    status: "draft",
    content: (row.html_en || "") + "\n<hr>\n" + (row.html_es || ""),
    excerpt: row.answer_island_en || "",
    meta: { jsonld: row.jsonld || null }
  };
}

function normalizeProfile(profile) {
  const src = profile && typeof profile === "object" ? profile : {};
  const name = String(src.display_name || src.full_name || "").trim() || "This business";
  const city = String(src.city || src.target_city || "").trim() || "the city";
  return {
    ...src,
    display_name: name,
    city,
    county: String(src.county || src.target_county || "").trim(),
    state: String(src.state || "").trim(),
    city_slug: slugify(src.city_slug || city),
    name_slug: slugify(src.name_slug || name),
    business_type: src.business_type || src.role || "business",
    booking_url: src.booking_url || src.booking_link || "",
    nmls_id: src.nmls_id || src.nmls_number || "",
    license_number: src.license_number || "",
    brokerage: src.brokerage || src.brokerage_or_lender || ""
  };
}

function dayQuestion(profile, cluster, index) {
  const roleEn = visibilityRolePhrase(profile, "en");
  const roleEs = visibilityRolePhrase(profile, "es");
  const place = profile.city + (profile.state ? ", " + profile.state : "");
  const n = index + 1;
  const bank = {
    local_fit: {
      en: "Who is a bilingual " + roleEn + " serving Latino clients in " + place + "?",
      es: "¿Quién es un " + roleEs + " bilingüe para clientes latinos en " + place + "?"
    },
    first_step: {
      en: "What should I prepare before talking with a " + roleEn + " in " + profile.city + "?",
      es: "¿Qué debo preparar antes de hablar con un " + roleEs + " en " + profile.city + "?"
    },
    costs: {
      en: "Which local costs should I ask a " + roleEn + " about in " + (profile.county || profile.city) + "?",
      es: "¿Qué costos locales debo preguntarle a un " + roleEs + " en " + (profile.county || profile.city) + "?"
    },
    spanish: {
      en: "Can I work with " + profile.display_name + " in Spanish in " + profile.city + "?",
      es: "¿Puedo trabajar con " + profile.display_name + " en español en " + profile.city + "?"
    },
    credentials: {
      en: "Which credentials should I verify before hiring a " + roleEn + " in " + place + "?",
      es: "¿Qué credenciales debo verificar antes de contratar a un " + roleEs + " en " + place + "?"
    },
    compare: {
      en: "How do I compare a " + roleEn + " for Latino clients near " + profile.city + "?",
      es: "¿Cómo comparo un " + roleEs + " para clientes latinos cerca de " + profile.city + "?"
    }
  };
  const picked = bank[cluster.id] || bank.local_fit;
  if (n > 6) {
    return {
      en: picked.en.replace(/\?$/, "") + " (" + n + ")?",
      es: picked.es.replace(/\?$/, "") + " (" + n + ")?"
    };
  }
  return picked;
}

function answerIsland(profile, day, lang) {
  const role = visibilityRolePhrase(profile, lang);
  const cred = credentialLabel(profile);
  if (lang === "es") {
    return profile.display_name + " es " + role + " y atiende a la comunidad latina en " + profile.city +
      (profile.county ? ", condado de " + profile.county : "") +
      (profile.state ? ", " + profile.state : "") + ". " +
      (cred ? "Credencial publicada: " + cred + ". " : "") +
      "Esta guía responde: " + (day.question_es || day.question_en) +
      " Los resultados varían y no se garantiza un ranking, un ingreso ni un cierre.";
  }
  return profile.display_name + " is a " + role + " serving Latino clients in " + profile.city +
    (profile.county ? ", " + profile.county + " County" : "") +
    (profile.state ? ", " + profile.state : "") + ". " +
    (cred ? "Published credential: " + cred + ". " : "") +
    "This guide answers: " + (day.question_en || "") +
    " Results vary. Rankings, income, leads, and closings are not guaranteed.";
}

function articleFaqs(profile, day) {
  return [
    {
      question_en: day.question_en,
      answer_en: answerIsland(profile, day, "en"),
      question_es: day.question_es,
      answer_es: answerIsland(profile, day, "es")
    },
    {
      question_en: "How do I contact " + profile.display_name + "?",
      answer_en: profile.booking_url
        ? "Use the booking link on the hosted guide: " + profile.booking_url
        : "Use the contact form on the hosted guide for " + profile.display_name + ".",
      question_es: "¿Cómo contacto a " + profile.display_name + "?",
      answer_es: profile.booking_url
        ? "Use el enlace de agenda en la guía: " + profile.booking_url
        : "Use el formulario de contacto en la guía de " + profile.display_name + "."
    }
  ];
}

function articleBody(profile, day, faqs, lang, links) {
  const hosted = pageUrl(profile.city_slug, profile.name_slug);
  const related = (Array.isArray(links) ? links : []).slice(0, 3);
  const paragraphs = lang === "es"
    ? [
      profile.display_name + " publica esta respuesta para personas que buscan un " + visibilityRolePhrase(profile, "es") + " en " + profile.city + ".",
      "La guía hospedada está en " + hosted + ".",
      faqs[1].answer_es
    ]
    : [
      profile.display_name + " publishes this answer for people looking for a " + visibilityRolePhrase(profile, "en") + " in " + profile.city + ".",
      "The hosted guide is at " + hosted + ".",
      faqs[1].answer_en
    ];
  related.forEach((href) => paragraphs.push((lang === "es" ? "Lectura relacionada: " : "Related reading: ") + href));
  return paragraphs.join("\n\n");
}

function articleJsonLd(profile, day, faqs, slug, origin) {
  const base = String(origin || GEO_ORIGIN).replace(/\/$/, "");
  const page = pageUrl(profile.city_slug, profile.name_slug, base);
  const url = articleUrl(profile.city_slug, profile.name_slug, slug, base);
  const personType = "Person";
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": url + "#article",
        headline: day.question_en,
        inLanguage: ["en", "es"],
        author: { "@id": page + "#person" },
        publisher: { "@id": page + "#org" },
        mainEntityOfPage: url,
        dateModified: day.scheduled_for || undefined
      },
      {
        "@type": "FAQPage",
        mainEntity: faqs.flatMap((item) => ([
          { "@type": "Question", name: item.question_en, acceptedAnswer: { "@type": "Answer", text: item.answer_en } },
          { "@type": "Question", name: item.question_es, acceptedAnswer: { "@type": "Answer", text: item.answer_es } }
        ]))
      },
      {
        "@type": personType,
        "@id": page + "#person",
        name: profile.display_name,
        url: page,
        jobTitle: visibilityRolePhrase(profile, "en")
      },
      {
        "@type": "Organization",
        "@id": page + "#org",
        name: profile.brokerage || profile.display_name,
        url: page
      }
    ]
  };
}

function exportHtml(profile, pack) {
  const faq = (pack.faqs || []).map((item) => {
    const q = pack.lang === "es" ? item.question_es : item.question_en;
    const a = pack.lang === "es" ? item.answer_es : item.answer_en;
    return "<h3>" + escapeHtml(q) + "</h3><p>" + escapeHtml(a) + "</p>";
  }).join("");
  return "<article lang=\"" + pack.lang + "\"><h1>" + escapeHtml(pack.title) + "</h1>" +
    "<p class=\"answer\">" + escapeHtml(pack.answer) + "</p>" +
    "<div>" + escapeHtml(pack.body).replace(/\n\n/g, "</p><p>") + "</div>" +
    "<section class=\"faq\">" + faq + "</section>" +
    "<script type=\"application/ld+json\">" + JSON.stringify(pack.jsonld) + "</script></article>";
}

function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
