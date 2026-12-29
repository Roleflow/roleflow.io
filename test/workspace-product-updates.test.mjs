import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NAV_GROUPS, canonicalTab } from "../acquire/client-nav.mjs";
import { REALTOR_NAV_GROUPS, navGroupsForModule } from "../acquire/product-module.mjs";
import { postLoginDestination } from "../auth/landing.js";
import {
  handoffOnManualIgReply,
  isOwnBotEcho,
  lockOnOutbound,
  ownSendRecords,
  pauseOnManualIgReply
} from "../supabase/functions/_shared/setter-gate.js";
import { interpretSend, normalizeEvent } from "../supabase/functions/_shared/ig-gateway.js";
import { sentPayload } from "../supabase/functions/_shared/bubble-spacing.js";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const coreTabs = NAV_GROUPS.flatMap((group) => group.items.map((item) => item.tab));
assert.equal(coreTabs.includes("sops"), false);
assert.equal(NAV_GROUPS.some((group) => group.id === "strategy"), false);
assert.deepEqual(
  NAV_GROUPS.find((group) => group.id === "workforce").items.map((item) => item.tab),
  ["setter", "reels", "visibility"]
);
assert.equal(NAV_GROUPS.find((group) => group.id === "workforce").items[1].label.en, "Content Generator");
assert.equal(NAV_GROUPS.find((group) => group.id === "workforce").items[2].label.en, "AI GEO Visibility");
assert.equal(NAV_GROUPS.some((group) => group.items.some((item) => item.label.en === "GEO Page")), false);
assert.equal(canonicalTab("sops"), "dashboard");
assert.equal(canonicalTab("reels"), "reels");
assert.equal(canonicalTab("visibility"), "visibility");
assert.equal(canonicalTab("geo"), "visibility");
assert.equal(canonicalTab("geo-page"), "visibility");

assert.deepEqual(
  REALTOR_NAV_GROUPS[0].items.map((item) => item.tab),
  ["dm", "reels", "visibility"]
);
assert.equal(REALTOR_NAV_GROUPS[0].label.en, "Agent Workforce");
assert.equal(REALTOR_NAV_GROUPS[0].items[1].label.en, "Content Generator");
assert.equal(navGroupsForModule("realtor_lo")[0].id, "workforce");

const app = read("acquire/app.js");
assert.doesNotMatch(app, /state\.tab === "sops"/);
assert.match(app, /state\.tab === "reels"/);
assert.match(app, /renderManualIgHandoff/);
assert.match(app, /pause_on_manual_ig_reply/);
assert.match(app, /state\.isAdmin === true/);
assert.match(read("account/index.html"), /id="nav-businesses" hidden/);
assert.match(read("account/acquisition/index.html"), /id="nav-admin-home" href="\/admin\/" hidden>All businesses/);
assert.match(read("businesses/app.js"), /if \(!isAdmin\)/);
assert.match(read("businesses/app.js"), /location\.replace\("\/account\/acquisition\/"\)/);
assert.equal(postLoginDestination("/account/"), "/account/acquisition/");
assert.equal(postLoginDestination("/account/acquisition/"), "/account/acquisition/");

const settings = read("acquire/app.js");
assert.match(settings, /Pause the AI and hand the chat to manual when you reply from Instagram/);
assert.match(settings, /Pausar la IA y pasar el chat a manual cuando respondes desde Instagram/);
assert.doesNotMatch(settings, /Zernio|Grok Bot|BabyLoveGrowth|Valiant/);

const migration = read("supabase/migrations/20261229103000_manual_ig_reply_handoff.sql");
assert.match(migration, /pause_on_manual_ig_reply boolean not null default false/);
assert.match(migration, /add column if not exists pause_on_manual_ig_reply/);
assert.doesNotMatch(migration.replace(/^--.*$/gm, ""), /drop table/i);

assert.equal(pauseOnManualIgReply(false), false);
assert.equal(pauseOnManualIgReply(undefined), false);
assert.equal(pauseOnManualIgReply(true), true);

const own = ownSendRecords([
  { id: "row-1", payload: { text: "Sure, what do you sell?", sentMessageId: "mid-api" } }
]);
assert.equal(own.ids.includes("mid-api"), true);
assert.equal(own.texts.includes("Sure, what do you sell?"), true);

assert.equal(isOwnBotEcho({
  sentVia: "api",
  messageId: "mid-api",
  text: "Sure, what do you sell?",
  ownIds: own.ids,
  ownTexts: own.texts
}), true);
assert.equal(isOwnBotEcho({
  sentVia: "",
  messageId: "mid-api",
  text: "different body",
  ownIds: own.ids,
  ownTexts: own.texts
}), true);
assert.equal(isOwnBotEcho({
  sentVia: "human",
  messageId: "mid-human",
  text: "I'll take it from here",
  ownIds: own.ids,
  ownTexts: own.texts
}), false);

assert.equal(handoffOnManualIgReply({
  pauseOnManual: false,
  sentVia: "human",
  messageId: "mid-human",
  text: "I'll take it from here",
  ownIds: own.ids,
  ownTexts: own.texts
}), false);
assert.equal(handoffOnManualIgReply({
  pauseOnManual: true,
  sentVia: "api",
  messageId: "mid-api",
  text: "Sure, what do you sell?",
  ownIds: own.ids,
  ownTexts: own.texts
}), false);
assert.equal(handoffOnManualIgReply({
  pauseOnManual: true,
  sentVia: "",
  messageId: "mid-api",
  text: "echo body that does not match",
  ownIds: own.ids,
  ownTexts: own.texts
}), false);
assert.equal(handoffOnManualIgReply({
  pauseOnManual: true,
  sentVia: "human",
  messageId: "mid-human",
  text: "I'll take it from here",
  ownIds: own.ids,
  ownTexts: own.texts
}), true);
assert.equal(handoffOnManualIgReply({
  pauseOnManual: true,
  sentVia: "",
  messageId: "mid-typed",
  text: "talk tomorrow",
  ownIds: own.ids,
  ownTexts: own.texts
}), true);

assert.equal(lockOnOutbound({ stopOnHuman: true, sentVia: "api", text: "Sure, what do you sell?" }), false);
assert.equal(interpretSend(200, { id: "sent-1" }).messageId, "sent-1");
assert.equal(sentPayload({ text: "x" }, Date.parse("2026-12-15T11:00:00Z"), "sent-1").sentMessageId, "sent-1");

const sent = normalizeEvent({
  id: "evt-api",
  event: "message.sent",
  account: { accountId: "acct-1" },
  message: { id: "mid-api", text: "Sure", conversationId: "conv-1", recipient: { id: "sender-1" }, sentVia: "api" }
});
assert.equal(sent.messageId, "mid-api");

const webhook = read("supabase/functions/zernio-webhook/index.ts");
assert.match(webhook, /pause_on_manual_ig_reply/);
assert.match(webhook, /handoffOnManualIgReply/);
assert.match(webhook, /ai_enabled: false/);
assert.match(webhook, /recentOwnSends/);
assert.match(read("acquire/realtor-pages.js"), /Content Generator/);
assert.match(read("acquire/realtor-pages.js"), /Generador de contenido/);

console.log("workspace product updates tests passed");
