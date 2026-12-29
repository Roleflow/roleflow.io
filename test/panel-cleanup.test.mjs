import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NAV_GROUPS, canonicalTab } from "../acquire/client-nav.mjs";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const exists = (file) => fs.existsSync(path.join(root, file));

const tabs = NAV_GROUPS.flatMap((group) => group.items.map((item) => item.tab));
assert.deepEqual(tabs, [
  "dashboard",
  "performance",
  "assistant",
  "chats",
  "opportunities",
  "calendar",
  "setter",
  "reels",
  "visibility",
  "settings"
]);

const removed = [
  "outreacher",
  "outbound",
  "agents",
  "overview",
  "warmer",
  "leadwarmer",
  "lead-warmer",
  "followup",
  "followups",
  "reminders",
  "ctas",
  "voice",
  "voicegen",
  "voice-gen",
  "commentvoice"
];
removed.forEach((alias) => {
  assert.equal(canonicalTab(alias), "dashboard", alias);
  assert.equal(canonicalTab(alias + "/manual"), "dashboard", alias + "/manual");
});
assert.equal(canonicalTab("content"), "reels");

assert.equal(canonicalTab("inbox"), "chats");
assert.equal(canonicalTab("pipeline"), "opportunities");
assert.equal(canonicalTab("prompts"), "setter");
assert.equal(canonicalTab("billing"), "settings");
assert.equal(canonicalTab("unknown-tab"), "dashboard");
assert.equal(canonicalTab(""), "dashboard");

const surviving = ["dashboard", "performance", "assistant", "visibility", "chats", "opportunities", "calendar", "reels", "setter", "settings"];
surviving.forEach((tab) => assert.equal(canonicalTab(tab), tab, tab));
assert.equal(canonicalTab("geo"), "visibility");
assert.equal(canonicalTab("geo-page"), "visibility");

assert.equal(exists("outreacher/index.html"), false);
assert.equal(exists("outreacher/landing.js"), false);
assert.equal(exists("acquire/outreacher-page.js"), false);
assert.equal(exists("acquire/cta-page.js"), false);
assert.equal(exists("acquire/followups-page.js"), false);
assert.equal(exists("acquire/voice-desk.js"), false);
assert.equal(exists("supabase/functions/outreach-checkout/index.ts"), false);
assert.equal(exists("supabase/functions/outreach-billing/index.ts"), false);
assert.equal(exists("supabase/functions/outreach-provisioner/index.ts"), false);
assert.equal(exists("supabase/functions/outreach-live/index.ts"), false);
assert.equal(exists("supabase/functions/outreach-usage/index.ts"), false);
assert.equal(exists("supabase/functions/_shared/outreacher-pricing.js"), false);

const vercel = read("vercel.json");
assert.match(vercel, /"source": "\/outreacher"/);
assert.match(vercel, /"destination": "\/"/);

const app = read("acquire/app.js");
assert.doesNotMatch(app, /renderOutreacher|renderCtaPage|renderFollowupsPage|renderVoiceDesk|outreach-checkout|outreach-live/);
assert.match(app, /state\.tab === "dashboard"/);
assert.match(app, /state\.tab === "performance"/);
assert.match(app, /state\.tab === "assistant"/);
assert.match(app, /state\.tab === "visibility"/);
assert.match(app, /renderAiVisibilityPanel/);
assert.match(read("acquire/ai-visibility-panel.js"), /renderGeoPagePanel/);
assert.match(read("acquire/ai-visibility-panel.js"), /Public AI Profile \/ Hosted Page/);
assert.match(app, /state\.tab === "chats"/);
assert.match(app, /state\.tab === "opportunities"/);
assert.match(app, /state\.tab === "calendar"/);
assert.doesNotMatch(app, /state\.tab === "sops"/);
assert.match(app, /state\.tab === "reels"/);
assert.match(app, /state\.tab === "setter"/);
assert.match(app, /state\.tab === "settings"/);

const businesses = read("businesses/app.js");
assert.match(businesses, /acq_workspaces/);
assert.match(read("test/legacy-cards-and-switch.test.mjs"), /Caleb Wat/);
assert.match(read("test/legacy-cards-and-switch.test.mjs"), /Value Add Marketing/);
assert.match(read("test/legacy-cards-and-switch.test.mjs"), /Roleflow/);

const machines = read("supabase/migrations/20261103190000_client_machines.sql");
assert.match(machines, /create table if not exists public\.client_machines/);
assert.doesNotMatch(machines, /drop table(?: if exists)? public\.client_machines/i);
const migrations = fs.readdirSync(path.join(root, "supabase/migrations"));
migrations.forEach((name) => {
  const sql = read("supabase/migrations/" + name);
  assert.doesNotMatch(sql, /drop table(?: if exists)? (?:public\.)?client_machines/i, name);
  assert.doesNotMatch(sql, /delete from (?:public\.)?client_machines/i, name);
});
assert.match(read("docs/outreacher-machines.md"), /client_machines/);
assert.match(read("docs/outreacher-machines.md"), /Do not drop that table/);

assert.equal(exists("acquire/followup-ladder.js"), true);
assert.equal(exists("supabase/functions/followup-boss/index.ts"), true);
assert.equal(exists("acquire/comment-cta.js"), true);
assert.equal(exists("workers/roleflow-dm/comment-cta.mjs"), true);
assert.equal(exists("acquire/voice-audio.js"), true);
assert.equal(exists("acquire/prompt-tokens.js"), true);
assert.equal(exists("supabase/functions/acquisition-bot/index.ts"), true);
assert.equal(exists("account/acquisition/index.html"), true);

console.log("panel cleanup tests passed");
