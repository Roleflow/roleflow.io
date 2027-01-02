// Technical GEO auditor. Scores six categories and returns copy-paste patches.
// Does not claim that a score produces rankings or citations.

import { llmsTxt } from "./geo-content-engine.js";
import { pageJsonLd } from "./geo-schema.js";

export const AI_CRAWLERS = [
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "Claude-SearchBot",
  "Googlebot"
];

export const GEO_SCORE_WEIGHTS = {
  citability: 25,
  authority: 20,
  content: 20,
  technical: 15,
  structured: 10,
  platform: 10
};

export function inspectRobots(text) {
  const src = String(text || "");
  const found = {};
  AI_CRAWLERS.forEach((bot) => {
    const block = new RegExp("user-agent:\\s*" + bot + "[\\s\\S]*?(?=user-agent:|$)", "i");
    const match = src.match(block);
    if (!match) {
      found[bot] = /user-agent:\s*\*/i.test(src) && !/disallow:\s*\/\s*$/im.test(src) ? "allowed_by_star" : "missing";
      return;
    }
    found[bot] = /disallow:\s*\/\s*$/im.test(match[0]) ? "blocked" : "allowed";
  });
  return found;
}

export function inspectHtml(html) {
  const src = String(html || "");
  return {
    canonical: /rel=["']canonical["']/i.test(src),
    hreflang: /hreflang=["']es["']/i.test(src) && /hreflang=["']en["']/i.test(src),
    jsonld: /application\/ld\+json/i.test(src) && /@graph/.test(src),
    h1: /<h1[\s>]/i.test(src),
    spanish: /lang=["']es["']/i.test(src) || /hreflang=["']es["']/i.test(src),
    llmsLink: /llms\.txt/i.test(src)
  };
}

export function scoreAudit(input) {
  const src = input && typeof input === "object" ? input : {};
  const robots = src.robots || {};
  const html = src.html || {};
  const crawlerHits = AI_CRAWLERS.filter((bot) => robots[bot] === "allowed" || robots[bot] === "allowed_by_star").length;
  const citability = Math.round((html.jsonld ? 40 : 0) + (src.llms ? 30 : 0) + (html.h1 ? 15 : 0) + (html.canonical ? 15 : 0));
  const authority = Math.round((src.https ? 40 : 0) + (html.canonical ? 30 : 0) + (src.sitemap ? 30 : 0));
  const content = Math.round((html.h1 ? 35 : 0) + (html.spanish ? 35 : 0) + (src.faq ? 30 : 0));
  const technical = Math.round((crawlerHits / AI_CRAWLERS.length) * 70 + (src.https ? 30 : 0));
  const structured = Math.round((html.jsonld ? 70 : 0) + (html.hreflang ? 30 : 0));
  const platform = Math.round((src.llms ? 50 : 0) + (html.hreflang ? 25 : 0) + (html.spanish ? 25 : 0));
  const categories = { citability, authority, content, technical, structured, platform };
  const score = Math.round(
    (citability * GEO_SCORE_WEIGHTS.citability +
      authority * GEO_SCORE_WEIGHTS.authority +
      content * GEO_SCORE_WEIGHTS.content +
      technical * GEO_SCORE_WEIGHTS.technical +
      structured * GEO_SCORE_WEIGHTS.structured +
      platform * GEO_SCORE_WEIGHTS.platform) / 100
  );
  return { score: Math.max(0, Math.min(100, score)), categories, robots, html };
}

export function auditPatches(profile, faqs) {
  return {
    jsonld: pageJsonLd(profile || {}, faqs || [], undefined),
    llms_txt: llmsTxt(profile || {}, [], undefined),
    robots_txt: AI_CRAWLERS.map((bot) => "User-agent: " + bot + "\nAllow: /").join("\n\n") + "\n\nUser-agent: *\nAllow: /\n"
  };
}

export function isPublicHttpUrl(value) {
  try {
    const url = new URL(String(value || ""));
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    if (host === "localhost" || host.endsWith(".local") || host === "127.0.0.1" || host === "::1") return false;
    if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.|169\.254\.)/.test(host)) return false;
    return true;
  } catch (_error) {
    return false;
  }
}
