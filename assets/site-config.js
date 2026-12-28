/* Confirmed social profile URLs. Crawlers read the same three URLs in the
   static footer HTML and in the Organization sameAs JSON-LD. */
/* Empty until the Skool community has a public URL. The homepage marks the
   nav item Coming soon while this stays blank. */
var SKOOL_URL = "";

var SOCIAL_LINKS = {
  instagram: "https://www.instagram.com/roleflow.io",
  tiktok: "https://www.tiktok.com/@roleflow.io",
  youtube: "https://www.youtube.com/@roleflow"
};

/* Optional hosted payment links.
   PLAN_PAYMENT_LINKS.starter  → $397/mo
   PLAN_PAYMENT_LINKS.growth   → $497/mo
   PLAN_PAYMENT_LINKS.county   → $797/mo (blank: Month 3+ upgrade, not a public start button) */
var PLAN_PAYMENT_LINKS = {
  starter: "https://buy.stripe.com/5kQ14obbK8rddRaduPdAk07",
  growth: "https://buy.stripe.com/aFafZifs0bDp6oI8avdAk08",
  county: ""
};
