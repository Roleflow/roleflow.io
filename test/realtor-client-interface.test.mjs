import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { COPY, validateOnboarding } from "../account/onboarding/form-model.js";
import {
  REALTOR_NAV_GROUPS,
  canonicalTab,
  navGroupsForModule
} from "../acquire/product-module.mjs";
import {
  activationSteps,
  buildRealtorSetterPrompt,
  isGrowthPlan,
  isStarterPlan,
  starterFaqs
} from "../acquire/realtor-client.mjs";
import { renderRealtorBilling, renderRealtorDm, renderRealtorPlanGate } from "../acquire/realtor-pages.js";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

assert.deepEqual(
  navGroupsForModule("realtor_lo").flatMap((group) => group.items.map((item) => item.tab)),
  ["dm", "reels", "visibility", "billing"]
);
assert.equal(REALTOR_NAV_GROUPS[0].items[0].label.en, "DM SDR Agent");
assert.equal(REALTOR_NAV_GROUPS[0].label.en, "Agent Workforce");
assert.equal(REALTOR_NAV_GROUPS[0].items[1].label.en, "Content Generator");
assert.equal(canonicalTab("dm", "realtor_lo"), "dm");
assert.equal(canonicalTab("setter", "realtor_lo"), "dm");
assert.equal(canonicalTab("dashboard", "core"), "dashboard");
assert.equal(navGroupsForModule("core")[0].items[0].tab, "dashboard");

assert.equal(isStarterPlan({ active_plan: "intro_397" }), true);
assert.equal(isGrowthPlan({ active_plan: "intro_397" }), false);
assert.equal(isGrowthPlan({ active_plan: "intro_497" }), true);
assert.equal(isGrowthPlan({ active_plan: "flat_797" }), true);
assert.equal(isGrowthPlan({ active_plan: "share_10" }), true);

const starterSteps = activationSteps({
  realtorBilling: { active_plan: "intro_397" },
  gatewayIg: { status: "disconnected" },
  agentSwitches: [{ agent_key: "setter", enabled: false }],
  realtorPipeline: { followers_count: 40 },
  realtorJobs: []
});
assert.deepEqual(starterSteps.map((step) => step.id), ["instagram", "setter", "reel"]);
const growthSteps = activationSteps({
  realtorBilling: { active_plan: "intro_497" },
  gatewayIg: { status: "connected" },
  agentSwitches: [{ agent_key: "setter", enabled: true }],
  realtorPipeline: { followers_count: 240 },
  realtorJobs: [{ status: "rendered", render_url: "https://cdn.example/reel.mp4" }],
  realtorGeoPage: { published: true, city_slug: "maricopa", name_slug: "juan-grimaldo" }
});
assert.equal(growthSteps.every((step) => step.done), true);
assert.equal(growthSteps.some((step) => step.id === "geo"), true);

const promptEn = buildRealtorSetterPrompt({
  language: "en",
  full_name: "Ada Ruiz",
  company: "Ruiz Realty",
  role: "realtor",
  market: "Harris, TX",
  ideal_client: "First-time buyers",
  offer: "Buyer consults",
  booking_link: "https://calendly.com/ada/intro"
});
assert.match(promptEn, /Ada Ruiz/);
assert.match(promptEn, /Harris, TX/);
assert.match(promptEn, /one qualifying question per turn/);
assert.match(promptEn, /https:\/\/calendly.com\/ada\/intro/);
assert.match(promptEn, /Do not promise income, rankings, closings/);
const promptEs = buildRealtorSetterPrompt({
  language: "es",
  full_name: "Luis Ortega",
  company: "Ortega Lending",
  role: "loan_officer",
  county: "Travis",
  state: "TX",
  booking_link: "https://calendly.com/luis/intro"
});
assert.match(promptEs, /Luis Ortega/);
assert.match(promptEs, /una pregunta de calificación por turno/);
assert.doesNotMatch(promptEn + promptEs, /Zernio|Grok Bot|BabyLoveGrowth|Valiant/i);

assert.equal(starterFaqs({ display_name: "Ada Ruiz", city: "Houston", county: "Harris", role: "realtor" }).length, 4);
assert.match(starterFaqs({ display_name: "Maya Chen", city: "Houston", county: "Harris", role: "coaching" })[0].question_en, /trusted bilingual coach serving the Latino community/);
assert.match(buildRealtorSetterPrompt({
  language: "en",
  full_name: "Maya Chen",
  company: "Chen Coaching",
  role: "coaching",
  market: "Harris, TX",
  booking_link: "https://calendly.com/maya/intro"
}), /as a coach in Harris, TX serving Latino clients/);

const missingBooking = validateOnboarding({
  language: "en",
  role: "realtor",
  full_name: "Ada Ruiz",
  company: "Ruiz Realty",
  county: "Harris",
  state: "TX",
  timezone: "America/Chicago",
  website: "https://ruiz.example",
  instagram: "@adaruiz"
});
assert.equal(missingBooking.ok, false);
assert.equal(missingBooking.errors.booking_link, "booking_link");
const valid = validateOnboarding({
  ...missingBooking.answers,
  booking_link: "https://calendly.com/ada/intro"
});
assert.equal(valid.ok, true);
assert.equal(valid.answers.booking_link, "https://calendly.com/ada/intro");
assert.equal(COPY.en.booking_link, "Booking link");
assert.equal(COPY.en.title, "Roleflow Workspace Setup");
assert.equal(COPY.en.company, "Company / Brand name");
assert.equal(COPY.en.license_id, "Optional credential");
assert.equal(COPY.en.role, "Business type");
assert.equal(validateOnboarding({
  language: "en",
  role: "coaching",
  full_name: "Maya Chen",
  company: "Chen Coaching",
  county: "Harris",
  state: "TX",
  timezone: "America/Chicago",
  website: "https://chen.example",
  instagram: "https://instagram.com/chencoaching",
  booking_link: "https://calendly.com/maya/intro"
}).ok, true);
assert.match(read("account/onboarding/app.js"), /booking_link/);
assert.match(read("account/onboarding/app.js"), /href: "\/pricing\/"/);
assert.doesNotMatch(read("account/onboarding/app.js"), /\/signup\/realtor\//);

const migration = read("supabase/migrations/20261228230000_realtor_client_interface_setup.sql");
assert.match(migration, /NOT APPLIED/);
assert.match(migration, /booking_link text not null default ''/);
assert.match(migration, /realtor_save_onboarding/);
assert.match(migration, /acq_agent_prompts/);
assert.match(migration, /acq_agent_switches/);
assert.match(migration, /agent_key = 'setter'|agent_key, enabled/);
assert.match(migration, /enabled, updated_at, updated_by/);
assert.match(migration, /false, now\(\), auth.uid\(\)/);
assert.match(migration, /geo_pages/);
assert.match(migration, /city_slug/);
assert.match(migration, /name_slug/);
assert.match(migration, /intro_497/);
assert.match(migration, /flat_797/);
assert.match(migration, /share_10/);
assert.match(migration, /product_module = 'realtor_lo'/);
assert.match(migration, /if not exists \(\s*select 1 from public.acq_agent_prompts where business_id = p_business/);
assert.match(migration, /published, published_at/);
assert.doesNotMatch(migration, /drop table/i);
assert.doesNotMatch(migration, /update public\.acq_workspaces\s+set product_module/i);
assert.match(migration, /Core workspaces stay unchanged/);

assert.match(read("acquire/app.js"), /renderRealtorDm/);
assert.match(read("acquire/app.js"), /renderRealtorActivation/);
assert.match(read("acquire/app.js"), /renderAiVisibilityPanel/);
assert.doesNotMatch(read("acquire/app.js"), /renderRealtorPlanGate/);
assert.match(read("acquire/app.js"), /editable: true/);
assert.match(read("acquire/realtor-pages.js"), /acq_agent_switches/);
assert.match(read("acquire/realtor-pages.js"), /acq_agent_prompts/);
assert.match(read("acquire/realtor-pages.js"), /renderChats/);
assert.match(read("acquire/geo-page-panel.js"), /geo-page-edit/);
assert.doesNotMatch(
  read("acquire/realtor-pages.js") + read("account/onboarding/app.js") + read("acquire/realtor-client.mjs"),
  /Zernio|Grok Bot|BabyLoveGrowth|Valiant|Lead Warmer|Outreacher|Follow-ups|Voice Gen/i
);
assert.doesNotMatch(read("acquire/realtor-pages.js"), /comment_voice|Lead Warmer|Outreacher/);

function recordingUi(state) {
  function el(tag, attrs, children) {
    const node = {
      tag,
      attrs: attrs || {},
      children: [],
      style: {},
      value: "",
      checked: false,
      hidden: false,
      append(child) { if (child) node.children.push(child); },
      prepend(child) { if (child) node.children.unshift(child); },
      addEventListener() {},
      setAttribute() {},
      querySelector() { return null; }
    };
    (children || []).forEach((child) => { if (child) node.children.push(child); });
    return node;
  }
  return {
    state,
    el,
    button(label, _click, type) { return el("button", { type: type || "button", text: label }); },
    toast() {},
    language() { return state.language || "en"; },
    collectLeads() { return []; }
  };
}

const dmPanel = renderRealtorDm(recordingUi({
  language: "en",
  canEdit: true,
  businessId: "biz",
  productModule: "realtor_lo",
  realtorBilling: { active_plan: "intro_397" },
  realtorOnboarding: { booking_link: "https://calendly.com/ada/intro" },
  setterPrompt: promptEn,
  agentSwitches: [{ agent_key: "setter", enabled: false }],
  contacts: [],
  targets: [],
  chatsPending: false,
  supabase: { from() { return { upsert: async () => ({ error: null }), update() { return { eq: async () => ({ error: null }) }; } }; } }
}));
const dmFlat = JSON.stringify(dmPanel);
assert.match(dmFlat, /DM SDR Agent/);
assert.match(dmFlat, /realtor-setter-prompt/);
assert.match(dmFlat, /realtor-booking-link/);
assert.match(dmFlat, /Turn ON/);
assert.doesNotMatch(dmFlat, /Lead Warmer|Outreacher|Follow-ups|Voice Gen|comment_voice/);

const starterBilling = renderRealtorBilling(recordingUi({
  language: "en",
  canEdit: true,
  realtorBilling: { active_plan: "intro_397", intro_plan: "intro_397", billing_status: "active", month3_option: "flat_797" }
}));
assert.doesNotMatch(JSON.stringify(starterBilling), /Month 3\+/);
assert.doesNotMatch(JSON.stringify(starterBilling), /\$797/);
const growthBilling = renderRealtorBilling(recordingUi({
  language: "en",
  canEdit: true,
  realtorBilling: { active_plan: "intro_497", intro_plan: "intro_497", billing_status: "active", month3_option: "flat_797" }
}));
assert.match(JSON.stringify(growthBilling), /Month 3\+/);

const gate = renderRealtorPlanGate(recordingUi({ language: "en", realtorBilling: { active_plan: "intro_397" } }), "geo");
assert.match(JSON.stringify(gate), /\$397\/mo/);
assert.match(JSON.stringify(gate), /\$797/);
assert.doesNotMatch(JSON.stringify(gate), /\$497\/mo Growth/);
assert.match(JSON.stringify(gate), /#billing/);

assert.match(read("acquire/geo-page-panel.js"), /export function renderGeoPagePanel/);
assert.match(read("acquire/app.js"), /state.tab === "dm"/);
assert.match(read("acquire/product-module.mjs"), /tab: "dm"/);

console.log("realtor client interface tests passed");
