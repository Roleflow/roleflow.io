// Opt-in partner co-citation matching. Non-competing clients only.
// Links render only after both sides approve. No vendor credit links.

import { competingTypes, normalizeBusinessType } from "./geo-role-map.js";

export const PARTNER_STATUSES = ["suggested", "approved", "live", "rejected"];

export function partnerEligible(source, candidate) {
  if (!source || !candidate) return false;
  if (source.business_id && candidate.business_id && source.business_id === candidate.business_id) return false;
  if (competingTypes(source.business_type || source.role, candidate.business_type || candidate.role)) return false;
  const sourceState = String(source.state || "").trim().toUpperCase();
  const candidateState = String(candidate.state || "").trim().toUpperCase();
  if (sourceState && candidateState && sourceState !== candidateState) return false;
  return true;
}

export function suggestPartners(source, candidates, limit) {
  const max = Math.max(1, Number(limit) || 5);
  return (Array.isArray(candidates) ? candidates : [])
    .filter((row) => partnerEligible(source, row))
    .map((row) => ({
      partner_business_id: row.business_id,
      partner_name: row.display_name || row.full_name || "",
      partner_type: normalizeBusinessType(row.business_type || row.role, "business"),
      partner_city: row.city || "",
      partner_state: row.state || "",
      partner_url: row.page_url || row.geo_page_url || "",
      status: "suggested",
      credits_earned: 0,
      credits_spent: 0,
      reason: citationReason(source, row)
    }))
    .slice(0, max);
}

export function citationReason(source, partner) {
  const from = (source && (source.city || source.county)) || "this market";
  const to = (partner && (partner.city || partner.county)) || "a nearby market";
  return "Non-competing local citation between " + from + " and " + to + ".";
}

export function citationHtml(links, language) {
  const live = (Array.isArray(links) ? links : []).filter((row) => row && (row.status === "approved" || row.status === "live") && row.partner_url);
  if (!live.length) return "";
  const heading = language === "es" ? "Profesionales locales relacionados" : "Related local professionals";
  const items = live.map((row) => {
    const name = escapeText(row.partner_name || row.partner_url);
    const note = escapeText(row.citation_en && language !== "es" ? row.citation_en : (row.citation_es || row.reason || ""));
    return '<li><a href="' + escapeText(row.partner_url) + '" rel="noopener">' + name + "</a>" + (note ? " — " + note : "") + "</li>";
  }).join("");
  return '<section class="geo-partners"><h2>' + heading + "</h2><ul>" + items + "</ul></section>";
}

export function applyPartnerDecision(row, decision) {
  const current = row && typeof row === "object" ? { ...row } : {};
  if (decision === "approve") {
    current.status = current.partner_approved ? "live" : "approved";
    current.source_approved = true;
  } else if (decision === "partner_approve") {
    current.partner_approved = true;
    current.status = current.source_approved ? "live" : "approved";
  } else if (decision === "reject") {
    current.status = "rejected";
  }
  if (current.status === "live") {
    current.credits_earned = Number(current.credits_earned || 0) + (current.credited ? 0 : 1);
    current.credited = true;
  }
  return current;
}

function escapeText(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
