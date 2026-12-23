import assert from "node:assert/strict";
import fs from "node:fs";
import { crmProgress } from "../supabase/functions/_shared/crm-sync.js";
import { presentLeads } from "../acquire/pipeline.js";

// Warm qualification moves a new/null contact from open -> discovering
{
  const res = crmProgress({ threadState: "qualification", score: "Warm", currentCrmState: null, currentLeadStatus: "cold" });
  assert.equal(res.crm_state, "discovering");
  assert.equal(res.lead_status, "warm");
  assert.equal(res.is_converted, false);
  assert.equal(res.stageChanged, true);
  assert.equal(res.from_state, "open");
  assert.equal(res.to_state, "discovering");
}

// Hot qualification moves discovering -> qualifying
{
  const res = crmProgress({ threadState: "qualification", score: "hot", currentCrmState: "discovering", currentLeadStatus: "warm" });
  assert.equal(res.crm_state, "qualifying");
  assert.equal(res.lead_status, "hot");
  assert.equal(res.stageChanged, true);
  assert.equal(res.from_state, "discovering");
  assert.equal(res.to_state, "qualifying");
}

// Sending booking link or entering booking state moves -> proposal
{
  const res = crmProgress({ threadState: "qualification", score: "hot", currentCrmState: "qualifying", currentLeadStatus: "hot", sentBookingLink: true });
  assert.equal(res.crm_state, "proposal");
  assert.equal(res.stageChanged, true);
}

// Booked state moves -> booked and marks converted
{
  const res = crmProgress({ threadState: "booked", score: "hot", currentCrmState: "proposal", currentLeadStatus: "hot" });
  assert.equal(res.crm_state, "booked");
  assert.equal(res.lead_status, "converted");
  assert.equal(res.is_converted, true);
  assert.equal(res.stageChanged, true);
}

// Never downgrades forward progress (e.g. proposal stays proposal on warm reply)
{
  const res = crmProgress({ threadState: "qualification", score: "warm", currentCrmState: "proposal", currentLeadStatus: "hot" });
  assert.equal(res.crm_state, "proposal");
  assert.equal(res.stageChanged, false);
}

// Never overrides manual terminal states (paid, postponed, unqualified)
for (const manual of ["paid", "postponed", "unqualified"]) {
  const res = crmProgress({ threadState: "qualification", score: "hot", currentCrmState: manual, currentLeadStatus: "warm" });
  assert.equal(res.crm_state, manual);
  assert.equal(res.stageChanged, false);
}

// Dead moves non-booked leads to lost
{
  const res = crmProgress({ threadState: "dead", score: "cold", currentCrmState: "discovering", currentLeadStatus: "warm" });
  assert.equal(res.crm_state, "lost");
  assert.equal(res.lead_status, "dead");
  assert.equal(res.stageChanged, true);
}

// presentLeads orders newest activity first so recent IG DMs are never buried
{
  const ordered = presentLeads([
    { id: "old", kind: "contact", state: "qualifying", lastMessageAt: "2026-09-19T14:44:18Z" },
    { id: "none", kind: "contact", state: "open", lastMessageAt: null },
    { id: "newest", kind: "contact", state: "qualifying", lastMessageAt: "2026-12-21T20:46:39Z" },
    { id: "mid", kind: "contact", state: "discovering", lastMessageAt: "2026-12-21T15:53:26Z" }
  ], { deals: [], conversations: [], messages: [], events: [] });
  assert.deepEqual(ordered.map((row) => row.id), ["newest", "mid", "old", "none"]);
}

// Static contract checks on zernio-webhook and acquire/app.js
const root = new URL("../", import.meta.url);
const webhook = fs.readFileSync(new URL("supabase/functions/zernio-webhook/index.ts", root), "utf8");
assert.match(webhook, /crmProgress/);
assert.match(webhook, /crm_state:\s*progress\.crm_state/);
assert.match(webhook, /acq_stage_events/);
assert.match(webhook, /actor: "ai"[^_]/);

const app = fs.readFileSync(new URL("acquire/app.js", root), "utf8");
assert.match(app, /from\("acq_contacts"\)\.select\([^)]+\)\.eq\("business_id", id\)\.order\("last_message_at", \{ ascending: false, nullsFirst: false \}\)/);

console.log("crm sync and ordering tests passed");
