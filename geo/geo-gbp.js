// Weekly bilingual Google Business Profile posts and review-request templates.
// Copy stays factual. No ranking, income, lead, or closing promises.

import { credentialLabel, visibilityRolePhrase } from "./geo-role-map.js";

export function weeklyGbpPosts(profile, weekStart) {
  const src = profile && typeof profile === "object" ? profile : {};
  const name = src.display_name || src.full_name || "This business";
  const city = src.city || src.target_city || "the local market";
  const state = src.state || "";
  const roleEn = visibilityRolePhrase(src, "en");
  const roleEs = visibilityRolePhrase(src, "es");
  const cred = credentialLabel(src);
  const week = weekStart || mondayUtc(new Date());
  const place = city + (state ? ", " + state : "");
  return [
    {
      week_start: week,
      lang: "en",
      kind: "update",
      title: name + " in " + place,
      body: name + " is a " + roleEn + " serving clients in " + place + ". " +
        (cred ? cred + ". " : "") +
        "Ask a question in English or Spanish and book a conversation when you are ready. Results vary.",
      cta: src.booking_url || src.booking_link || ""
    },
    {
      week_start: week,
      lang: "es",
      kind: "update",
      title: name + " en " + place,
      body: name + " es " + roleEs + " y atiende a clientes en " + place + ". " +
        (cred ? cred + ". " : "") +
        "Haga una pregunta en español o inglés y agende una conversación cuando esté listo. Los resultados varían.",
      cta: src.booking_url || src.booking_link || ""
    },
    {
      week_start: week,
      lang: "en",
      kind: "review_request",
      title: "Review request",
      body: "If " + name + " helped you, a short Google review about the conversation is appreciated. Please mention the city if you want. There is no incentive attached.",
      cta: ""
    },
    {
      week_start: week,
      lang: "es",
      kind: "review_request",
      title: "Pedido de reseña",
      body: "Si " + name + " le ayudó, una reseña breve en Google sobre la conversación es bienvenida. Puede mencionar la ciudad si desea. No hay ningún incentivo.",
      cta: ""
    }
  ];
}

function mondayUtc(date) {
  const copy = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = copy.getUTCDay() || 7;
  copy.setUTCDate(copy.getUTCDate() - day + 1);
  return copy.toISOString().slice(0, 10);
}
