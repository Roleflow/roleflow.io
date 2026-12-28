// JSON-LD for hosted bilingual GEO pages.
// FAQPage markup is emitted only for questions that are also visible on the page.

import { GEO_ORIGIN } from "./geo-defaults.js";
import { pageUrl } from "./geo-slug.js";

export function areaServed(profile) {
  const areas = [];
  const seen = new Set();
  const push = (type, name) => {
    const label = String(name || "").trim();
    if (!label) return;
    const key = type + ":" + label.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    areas.push({ "@type": type, name: label });
  };
  push("City", profile.city);
  push("AdministrativeArea", profile.county ? profile.county + " County" : "");
  const extra = profile.area_served;
  if (Array.isArray(extra)) {
    extra.forEach((item) => {
      if (typeof item === "string") push("City", item);
      else if (item && item.name) push(item.type === "county" ? "AdministrativeArea" : "City", item.name);
    });
  } else if (extra && typeof extra === "object") {
    (extra.cities || []).forEach((name) => push("City", name));
    (extra.counties || []).forEach((name) => push("AdministrativeArea", /county$/i.test(name) ? name : name + " County"));
  }
  return areas;
}

export function professionalNode(profile, origin) {
  const url = pageUrl(profile.city_slug, profile.name_slug, origin || GEO_ORIGIN);
  const loan = profile.role === "loan_officer";
  const housing = profile.role === "realtor" || profile.role === "both";
  const node = {
    "@type": loan ? "FinancialService" : housing ? "RealEstateAgent" : "LocalBusiness",
    "@id": url + "#agent",
    name: profile.display_name,
    url,
    description: profile.bio_en || profile.bio_es || "",
    areaServed: areaServed(profile),
    address: {
      "@type": "PostalAddress",
      addressLocality: profile.city || "",
      addressRegion: profile.state || "",
      addressCountry: "US"
    }
  };
  if (profile.contact_phone) node.telephone = profile.contact_phone;
  if (profile.contact_email) node.email = profile.contact_email;
  if (profile.booking_url) node.potentialAction = { "@type": "ReserveAction", target: profile.booking_url };
  if (profile.brokerage) {
    node.worksFor = { "@type": loan ? "FinancialService" : housing ? "RealEstateAgent" : "Organization", name: profile.brokerage };
  }
  if (!loan && profile.license_number) {
    node.identifier = { "@type": "PropertyValue", name: housing ? "Real estate license" : "Credential", value: profile.license_number };
  }
  if (loan && profile.nmls_id) {
    node.identifier = { "@type": "PropertyValue", name: "NMLS", value: profile.nmls_id };
  }
  node.knowsLanguage = ["en", "es"];
  return node;
}

export function faqNode(faqs) {
  const items = (Array.isArray(faqs) ? faqs : []).filter((item) => item && item.question_en && item.answer_en);
  return {
    "@type": "FAQPage",
    mainEntity: items.flatMap((item) => {
      const rows = [{
        "@type": "Question",
        name: item.question_en,
        inLanguage: "en",
        acceptedAnswer: { "@type": "Answer", text: item.answer_en, inLanguage: "en" }
      }];
      if (item.question_es && item.answer_es) {
        rows.push({
          "@type": "Question",
          name: item.question_es,
          inLanguage: "es",
          acceptedAnswer: { "@type": "Answer", text: item.answer_es, inLanguage: "es" }
        });
      }
      return rows;
    })
  };
}

export function breadcrumbNode(profile, origin) {
  const base = String(origin || GEO_ORIGIN).replace(/\/$/, "");
  const url = pageUrl(profile.city_slug, profile.name_slug, base);
  return {
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Roleflow", item: base + "/" },
      { "@type": "ListItem", position: 2, name: profile.city || profile.city_slug, item: base + "/agents/" + profile.city_slug },
      { "@type": "ListItem", position: 3, name: profile.display_name, item: url }
    ]
  };
}

export function pageJsonLd(profile, faqs, origin) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      professionalNode(profile, origin),
      faqNode(faqs),
      breadcrumbNode(profile, origin)
    ]
  };
}

export function assertJsonLd(graph) {
  const data = typeof graph === "string" ? JSON.parse(graph) : graph;
  if (!data || data["@context"] !== "https://schema.org" || !Array.isArray(data["@graph"])) {
    throw new Error("JSON-LD graph is missing.");
  }
  const types = data["@graph"].map((node) => node["@type"]);
  if (!types.includes("FAQPage") || !types.includes("BreadcrumbList")) {
    throw new Error("JSON-LD is missing FAQPage or BreadcrumbList.");
  }
  if (!types.includes("RealEstateAgent") && !types.includes("FinancialService") && !types.includes("LocalBusiness")) {
    throw new Error("JSON-LD is missing RealEstateAgent, FinancialService, or LocalBusiness.");
  }
  const faq = data["@graph"].find((node) => node["@type"] === "FAQPage");
  if (!faq.mainEntity || !faq.mainEntity.length) throw new Error("FAQPage has no questions.");
  return data;
}
