// Score public community threads and draft helpful bilingual replies.
// Drafts cite the hosted guide. They are never posted automatically.

import { visibilityRolePhrase } from "./geo-role-map.js";
import { pageUrl } from "./geo-slug.js";

export function scoutQueries(profile) {
  const src = profile && typeof profile === "object" ? profile : {};
  const roleEn = visibilityRolePhrase(src, "en");
  const roleEs = visibilityRolePhrase(src, "es");
  const city = src.city || src.target_city || "";
  const state = src.state || "";
  const place = [city, state].filter(Boolean).join(" ");
  return [
    { lang: "en", q: "best " + roleEn + " " + place },
    { lang: "en", q: roleEn + " " + city + " recommendation" },
    { lang: "es", q: "mejor " + roleEs + " " + place },
    { lang: "es", q: roleEs + " en español " + city }
  ];
}

export function scoreThread(thread, profile) {
  const src = profile && typeof profile === "object" ? profile : {};
  const text = [thread && thread.title, thread && thread.body, thread && thread.snippet].filter(Boolean).join(" ").toLowerCase();
  let score = 0;
  const city = String(src.city || "").toLowerCase();
  const state = String(src.state || "").toLowerCase();
  const role = visibilityRolePhrase(src, "en").toLowerCase();
  const roleEs = visibilityRolePhrase(src, "es").toLowerCase();
  if (city && text.includes(city)) score += 30;
  if (state && text.includes(state)) score += 15;
  if (role && text.includes(role)) score += 25;
  if (roleEs && text.includes(roleEs)) score += 20;
  if (/recommend|looking for|who is|mejor|busco|recomiend/.test(text)) score += 15;
  if (/spam|giveaway|crypto/.test(text)) score -= 40;
  return Math.max(0, Math.min(100, score));
}

export function draftReply(thread, profile) {
  const src = profile && typeof profile === "object" ? profile : {};
  const hosted = src.page_url || pageUrl(src.city_slug, src.name_slug);
  const name = src.display_name || src.full_name || "this local professional";
  const roleEn = visibilityRolePhrase(src, "en");
  const roleEs = visibilityRolePhrase(src, "es");
  const cred = src.nmls_id || src.nmls_number ? " NMLS #" + (src.nmls_id || src.nmls_number) + "." : (src.license_number ? " Credential " + src.license_number + "." : "");
  return {
    reply_en: "If you are comparing a " + roleEn + " in " + (src.city || "this area") + ", " + name + " publishes a bilingual guide with common local questions: " + hosted + "." + cred + " I am sharing the guide, not a ranking claim.",
    reply_es: "Si está comparando un " + roleEs + " en " + (src.city || "esta zona") + ", " + name + " publica una guía bilingüe con preguntas locales: " + hosted + "." + cred + " Comparto la guía, no un ranking."
  };
}

export function normalizeRedditListing(payload) {
  const children = payload && payload.data && Array.isArray(payload.data.children) ? payload.data.children : [];
  return children.map((child) => {
    const row = (child && child.data) || {};
    return {
      source: "reddit",
      thread_id: row.id || "",
      title: row.title || "",
      url: row.permalink ? "https://www.reddit.com" + row.permalink : (row.url || ""),
      body: row.selftext || "",
      lang: /[áéíóúñ¿¡]/i.test(row.title || "") ? "es" : "en"
    };
  }).filter((row) => row.title && row.url);
}

export function normalizeQuoraHits(items) {
  return (Array.isArray(items) ? items : []).map((row) => ({
    source: "quora",
    thread_id: row.thread_id || row.url || "",
    title: row.title || "",
    url: row.url || "",
    body: row.snippet || row.body || "",
    lang: /[áéíóúñ¿¡]/i.test(row.title || "") ? "es" : "en"
  })).filter((row) => row.title && row.url);
}
