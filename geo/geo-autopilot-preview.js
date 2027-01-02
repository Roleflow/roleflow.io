// Sample Autopilot workspace for ?preview=1. Nothing here is saved.

import { buildPlanArticles } from "./geo-content-engine.js";
import { weeklyGbpPosts } from "./geo-gbp.js";
import { draftReply, scoreThread } from "./geo-community-scout.js";
import { auditPatches, scoreAudit } from "./geo-site-audit.js";
import { suggestPartners } from "./geo-partner-network.js";

export const PREVIEW_PROFILE = {
  display_name: "Lot Alvarez Garcia",
  full_name: "Lot Alvarez Garcia",
  brokerage: "Prime Equity Financial Corporation",
  brokerage_or_lender: "Prime Equity Financial Corporation",
  city: "Miami",
  target_city: "Miami",
  county: "Miami-Dade",
  target_county: "Miami-Dade",
  state: "FL",
  role: "loan_officer",
  business_type: "loan_officer",
  nmls_id: "123456",
  nmls_number: "123456",
  city_slug: "miami",
  name_slug: "lot-alvarez-garcia",
  booking_url: "https://primeeq.com",
  website_url: "https://primeeq.com",
  published: false,
  preview_token: "preview-token"
};

export function previewAutopilotWorkspace() {
  const articles = buildPlanArticles(PREVIEW_PROFILE, "2027-01-02").slice(0, 6).map((article, index) => ({
    ...article,
    id: "preview-article-" + (index + 1),
    status: index === 0 ? "published" : "draft"
  }));
  const thread = {
    source: "reddit",
    title: "Looking for a bilingual loan officer in Florida",
    url: "https://www.reddit.com/r/florida/comments/preview",
    body: "Need a loan officer who can walk through the process in Spanish.",
    lang: "en"
  };
  const replies = draftReply(thread, PREVIEW_PROFILE);
  const audit = scoreAudit({
    robots: { "OAI-SearchBot": "allowed", "ChatGPT-User": "missing", PerplexityBot: "allowed", "Claude-SearchBot": "missing", Googlebot: "allowed_by_star" },
    html: { canonical: true, hreflang: false, jsonld: false, h1: true, spanish: true },
    llms: false,
    https: true,
    sitemap: true,
    faq: true
  });
  return {
    profile: PREVIEW_PROFILE,
    articles,
    partners: suggestPartners(PREVIEW_PROFILE, [
      { business_id: "partner-1", display_name: "Orlando Home Studio", business_type: "realtor", city: "Orlando", state: "FL", page_url: "https://www.roleflow.io/agents/orlando/orlando-home-studio" },
      { business_id: "partner-2", display_name: "Boca Roofing Co", business_type: "roofing", city: "Boca Raton", state: "FL", page_url: "https://www.roleflow.io/agents/boca-raton/boca-roofing-co" }
    ]),
    threads: [{
      id: "preview-thread-1",
      ...thread,
      relevance: scoreThread(thread, PREVIEW_PROFILE),
      reply_en: replies.reply_en,
      reply_es: replies.reply_es,
      status: "draft"
    }],
    audit: {
      website_url: "https://primeeq.com",
      score: audit.score,
      categories: audit.categories,
      patches: auditPatches(PREVIEW_PROFILE, [])
    },
    gbp: weeklyGbpPosts(PREVIEW_PROFILE, "2026-12-29").map((post, index) => ({ ...post, id: "preview-gbp-" + index, status: "draft" })),
    prompts: [
      { prompt: "best Latino loan officer in Florida", lang: "en" },
      { prompt: "mejor loan officer latino en Florida", lang: "es" },
      { prompt: "mejor oficial de préstamos en español en Florida", lang: "es" },
      { prompt: "Who is a bilingual loan officer in Miami, Florida?", lang: "en" }
    ]
  };
}
