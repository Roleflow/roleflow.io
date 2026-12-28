// Phase 5 Trial Reel scripts (P5.10) are not in the repo yet.
// Map a future script row into the FAQ shape the GEO renderer already reads.

import { faqsFromReelScripts, normalizeFaqItem } from "./geo-faq.js";

export const REEL_SCRIPT_FIELDS = [
  "id",
  "business_id",
  "geo_page_id",
  "question_en",
  "answer_en",
  "question_es",
  "answer_es",
  "hook_en",
  "hook_es",
  "script_en",
  "script_es"
];

export function adaptReelScripts(scripts) {
  return faqsFromReelScripts(scripts);
}

export function mergeFaqsWithReels(existing, scripts) {
  const current = (Array.isArray(existing) ? existing : []).map(normalizeFaqItem).filter(Boolean);
  const incoming = adaptReelScripts(scripts);
  const seen = new Set(current.map((item) => item.question_en.toLowerCase()));
  incoming.forEach((item) => {
    if (seen.has(item.question_en.toLowerCase())) return;
    seen.add(item.question_en.toLowerCase());
    current.push(item);
  });
  return current.map((item, index) => ({ ...item, sort_order: index }));
}
