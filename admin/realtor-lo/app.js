import { getSupabase, isConfigured } from "../../auth/supabase.js";
import { resolveSession } from "../../auth/callback.js";
import {
  BUSINESS_TYPES,
  PILLAR_STATUSES,
  PLAN_TIERS,
  businessTypeLabel,
  clientCopy,
  companyLabel,
  dunningFromFailure,
  emptyRecord,
  missingFields,
  nmlsRequired,
  normalizeRole,
  otherBusinessRequired,
  previewClients,
  renderTemplate,
  slaStatus,
  upgradeReady
} from "../../acquire/realtor-lo-success.mjs";

const params = new URLSearchParams(location.search);
const preview = params.get("preview") === "1";
const root = document.getElementById("realtor-lo-admin");
const state = {
  supabase: null,
  rows: [],
  selected: "",
  filter: params.get("type") || "",
  ig: {},
  momentum: {},
  note: "",
  error: "",
  language: "en"
};

function el(tag, attrs, children) {
  const node = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([key, value]) => {
    if (value == null || value === false) return;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? "" : String(value));
  });
  (children || []).forEach((child) => {
    if (child == null || child === false) return;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  });
  return node;
}

function visibleRows() {
  const type = normalizeRole(state.filter);
  return type ? state.rows.filter((row) => row.role === type) : state.rows;
}

function selectedRow() {
  const rows = visibleRows();
  return rows.find((row) => row.business_id === state.selected) || rows[0] || null;
}

function paint() {
  root.replaceChildren();
  root.append(el("div", { class: "realtor-top" }, [
    el("div", {}, [
      el("p", { class: "side-kicker", text: "Roleflow admin" }),
      el("h1", { text: "High-ticket business success" }),
      el("p", { class: "mute", text: "24-hour SLA, Week-1 pillars, billing, and Month-3 upgrade review." })
    ]),
    el("p", { class: "realtor-links" }, [
      el("a", { href: "/admin/", text: "Businesses" }),
      el("a", { href: "/account/realtor-lo/?preview=1", text: "Client preview" })
    ])
  ]));
  if (state.error) root.append(el("p", { class: "realtor-error", role: "alert", text: state.error }));
  if (state.note) root.append(el("p", { class: "realtor-note", role: "status", text: state.note }));
  if (!state.rows.length) {
    root.append(el("section", { class: "realtor-card" }, [
      el("h2", { text: "No high-ticket clients yet" }),
      el("p", { text: "A row appears after checkout initializes onboarding, or after a client starts /account/realtor-lo/." })
    ]));
    return;
  }

  const table = el("section", { class: "realtor-card" }, [el("h2", { text: "Clients" })]);
  const filter = el("select", { id: "business-filter" }, [
    el("option", { value: "", text: "All business types" })
  ]);
  BUSINESS_TYPES.forEach((slug) => filter.append(el("option", { value: slug, text: clientCopy("en")[slug] })));
  filter.value = normalizeRole(state.filter);
  filter.addEventListener("change", () => {
    state.filter = filter.value;
    state.selected = "";
    paint();
  });
  table.append(el("label", { class: "realtor-filter", text: "Filter by business type" }, [filter]));
  const rows = visibleRows();
  if (!rows.some((row) => row.business_id === state.selected)) {
    state.selected = rows[0] ? rows[0].business_id : "";
  }
  if (!rows.length) {
    table.append(el("p", { class: "mute", text: "No clients match this business type." }));
  }
  rows.forEach((row) => {
    const sla = slaStatus(row);
    const ig = state.ig[row.business_id] || {};
    const selected = row.business_id === state.selected;
    table.append(el("button", {
      type: "button",
      class: "realtor-client",
      "aria-pressed": selected ? "true" : "false",
      onclick: () => { state.selected = row.business_id; paint(); }
    }, [
      el("strong", { text: (row.full_name || "Unnamed") + " · " + (sla.complete ? "complete" : sla.checkpoint) + " · " + (row.payment_status || "incomplete") }),
      el("span", { class: "mute", text: [businessTypeLabel(row, "en") || "business type pending", ig.status || "instagram unknown", row.plan_tier, row.dunning_state].filter(Boolean).join(" · ") })
    ]));
  });
  root.append(table);

  const row = selectedRow();
  if (!row) return;
  state.selected = row.business_id;
  const sla = slaStatus(row);
  const ig = state.ig[row.business_id] || { status: "disconnected" };
  const momentum = state.momentum[row.business_id] || { reel_views: 0, dm_conversations: 0, booked_calls: 0, geo_page_leads: 0 };
  const upgrade = upgradeReady(row, momentum);
  const missing = missingFields(row, ig.status).join(", ");
  const dunning = row.payment_failed_at ? dunningFromFailure(row.payment_failed_at) : row.dunning_state;

  root.append(el("section", { class: "realtor-card" }, [
    el("h2", { text: row.full_name || "Client" }),
    el("p", { text: "Business type: " + (businessTypeLabel(row, "en") || "pending") }),
    el("p", { text: companyLabel(row.role, "en") + ": " + (row.brokerage_or_lender || "pending") }),
    nmlsRequired(row.role) ? el("p", { text: "NMLS #: " + (row.nmls_number || "pending") }) : null,
    el("p", { text: "SLA: " + sla.checkpoint + " · " + Math.floor(sla.hours) + "h · due " + (sla.due.join(", ") || "none") }),
    el("p", { text: "Missing: " + (missing || "none") }),
    el("p", { text: "Instagram: " + (ig.status || "disconnected") + (ig.username ? " @" + ig.username : "") }),
    el("p", { text: "Billing: " + row.payment_status + " · " + dunning + " · " + row.plan_tier }),
    el("p", { text: "Upgrade: " + ((upgrade.eligible || row.upgrade_eligible) ? ("ready · " + (upgrade.basis || row.upgrade_basis)) : "not yet") }),
    el("div", { class: "realtor-actions" }, [
      slaButton("t0_sent_at", "Mark T+0 sent"),
      slaButton("t6_nudge_at", "Mark T+6h nudge"),
      slaButton("t18_nudge_at", "Mark T+18h check-in"),
      slaButton("t24_escalated_at", "Mark T+24h escalation")
    ])
  ]));

  const business = el("section", { class: "realtor-card realtor-form" }, [el("h2", { text: "Business type" })]);
  const roleSelect = el("select", { id: "admin_role" });
  roleSelect.append(el("option", { value: "", text: "—" }));
  BUSINESS_TYPES.forEach((slug) => roleSelect.append(el("option", { value: slug, text: clientCopy("en")[slug] })));
  roleSelect.value = normalizeRole(row.role);
  business.append(el("label", { text: "Business type" }, [roleSelect]));
  const otherInput = el("input", { id: "admin_business_type_other", value: row.business_type_other || "" });
  const otherWrap = el("label", { text: "Custom business type" }, [otherInput]);
  otherWrap.hidden = !otherBusinessRequired(roleSelect.value);
  business.append(otherWrap);
  const companyInput = el("input", { id: "admin_brokerage_or_lender", value: row.brokerage_or_lender || "" });
  const companyWrap = el("label", { id: "admin-company-wrap" }, [
    el("span", { id: "admin-company-label", text: companyLabel(roleSelect.value, "en") }),
    companyInput
  ]);
  business.append(companyWrap);
  const nmlsInput = el("input", { id: "admin_nmls_number", inputmode: "numeric", value: row.nmls_number || "" });
  const nmlsWrap = el("label", { text: "NMLS #" }, [nmlsInput]);
  nmlsWrap.hidden = !nmlsRequired(roleSelect.value);
  business.append(nmlsWrap);
  roleSelect.addEventListener("change", () => {
    otherWrap.hidden = !otherBusinessRequired(roleSelect.value);
    nmlsWrap.hidden = !nmlsRequired(roleSelect.value);
    document.getElementById("admin-company-label").textContent = companyLabel(roleSelect.value, "en");
  });
  business.append(el("button", { class: "btn", type: "button", text: "Save business type", onclick: saveBusiness }));
  root.append(business);

  const pillars = el("section", { class: "realtor-card realtor-form" }, [el("h2", { text: "Week-1 pillars" })]);
  [
    ["pillar_trial_reels_status", "Trial Reels"],
    ["pillar_dm_setter_status", "Bilingual DM setter"],
    ["pillar_geo_page_status", "GEO page"],
    ["pillar_crm_status", "CRM pipeline"]
  ].forEach(([key, label]) => {
    const select = el("select", { id: key });
    PILLAR_STATUSES.forEach((status) => select.append(el("option", { value: status, text: status })));
    select.value = row[key] || "pending";
    pillars.append(el("label", { text: label }, [select]));
  });
  pillars.append(el("label", { text: "GEO page URL" }, [el("input", { id: "geo_page_url", value: row.geo_page_url || "" })]));
  pillars.append(el("label", { text: "AI rank" }, [el("input", { id: "geo_ai_rank", type: "number", min: "1", value: row.geo_ai_rank == null ? "" : String(row.geo_ai_rank) })]));
  pillars.append(el("button", { class: "btn", type: "button", text: "Save pillars", onclick: savePillars }));
  root.append(pillars);

  const billing = el("section", { class: "realtor-card realtor-form" }, [el("h2", { text: "Billing and upgrade" })]);
  const plan = el("select", { id: "plan_tier" });
  PLAN_TIERS.forEach((tier) => plan.append(el("option", { value: tier, text: tier })));
  plan.value = row.plan_tier;
  billing.append(el("label", { text: "Plan tier" }, [plan]));
  billing.append(el("label", { text: "Upgrade price (cents)" }, [el("input", { id: "upgrade_price_cents", type: "number", value: row.upgrade_price_cents == null ? "" : String(row.upgrade_price_cents) })]));
  billing.append(el("label", { text: "Cancellation reason" }, [el("input", { id: "cancellation_reason", value: row.cancellation_reason || "" })]));
  billing.append(el("div", { class: "realtor-actions" }, [
    el("button", { class: "btn", type: "button", text: "Save billing", onclick: saveBilling }),
    el("button", { class: "btn ghost", type: "button", text: "Mark upgrade verified", onclick: markUpgrade }),
    el("button", { class: "btn ghost", type: "button", text: "Pause after dunning", onclick: pauseDunning })
  ]));
  root.append(billing);

  const month = el("section", { class: "realtor-card realtor-form" }, [el("h2", { text: "Monthly momentum snapshot" })]);
  month.append(el("label", { text: "Reel views" }, [el("input", { id: "reel_views", type: "number", value: String(momentum.reel_views || 0) })]));
  month.append(el("label", { text: "DM conversations" }, [el("input", { id: "dm_conversations", type: "number", value: String(momentum.dm_conversations || 0) })]));
  month.append(el("label", { text: "Booked calls" }, [el("input", { id: "booked_calls", type: "number", value: String(momentum.booked_calls || 0) })]));
  month.append(el("label", { text: "GEO page leads" }, [el("input", { id: "geo_page_leads", type: "number", value: String(momentum.geo_page_leads || 0) })]));
  month.append(el("button", { class: "btn", type: "button", text: "Save snapshot", onclick: saveMomentum }));
  root.append(month);

  const templates = el("section", { class: "realtor-card" }, [el("h2", { text: "Bilingual templates" })]);
  const extras = {
    missing_fields: missing,
    reel_views: momentum.reel_views,
    dm_conversations: momentum.dm_conversations,
    booked_calls: momentum.booked_calls,
    geo_leads: momentum.geo_page_leads,
    upgrade_price: row.upgrade_price_cents ? ("$" + (row.upgrade_price_cents / 100)) : "$797",
    billing_link: "https://www.roleflow.io/account/realtor-lo/"
  };
  ["t0_email", "t0_dm", "t6", "t18", "t24", "pillars_live", "month_summary", "upgrade", "dunning_day0", "dunning_day3", "dunning_day5", "cancel_ask", "cancel_confirm"].forEach((id) => {
    ["en", "es"].forEach((lang) => {
      const text = renderTemplate(id, lang, row, {
        ...extras,
        month: new Date().toLocaleString(lang === "es" ? "es" : "en", { month: "long", year: "numeric" })
      });
      templates.append(el("details", {}, [
        el("summary", { text: id + " · " + lang.toUpperCase() }),
        el("pre", { text }),
        el("button", { class: "btn ghost sm", type: "button", text: "Copy", onclick: () => copyText(text) })
      ]));
    });
  });
  root.append(templates);
}

function slaButton(column, label) {
  return el("button", { class: "btn ghost sm", type: "button", text: label, onclick: () => markSla(column) });
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    state.note = "Copied.";
  } catch (_error) {
    state.note = "Copy failed. Select the text instead.";
  }
  paint();
}

async function markSla(column) {
  const row = selectedRow();
  if (!row) return;
  if (preview) {
    row[column] = new Date().toISOString();
    state.note = "Preview save checked. Nothing is stored.";
    paint();
    return;
  }
  const saved = await state.supabase.from("realtor_lo_success").update({ [column]: new Date().toISOString() }).eq("business_id", row.business_id);
  if (saved.error) state.error = saved.error.message;
  else state.note = "Saved.";
  await load();
}

async function saveBusiness() {
  const row = selectedRow();
  if (!row) return;
  const role = normalizeRole(document.getElementById("admin_role").value);
  const patch = {
    role,
    business_type_other: role === "other" ? document.getElementById("admin_business_type_other").value.trim() : "",
    brokerage_or_lender: document.getElementById("admin_brokerage_or_lender").value.trim(),
    nmls_number: document.getElementById("admin_nmls_number").value.trim()
  };
  if (preview) {
    Object.assign(row, patch);
    state.note = "Preview save checked. Nothing is stored.";
    paint();
    return;
  }
  const saved = await state.supabase.from("realtor_lo_success").update(patch).eq("business_id", row.business_id);
  if (saved.error) state.error = saved.error.message;
  else state.note = "Business type saved.";
  await load();
}

async function savePillars() {
  const row = selectedRow();
  if (!row) return;
  const patch = {
    pillar_trial_reels_status: document.getElementById("pillar_trial_reels_status").value,
    pillar_dm_setter_status: document.getElementById("pillar_dm_setter_status").value,
    pillar_geo_page_status: document.getElementById("pillar_geo_page_status").value,
    pillar_crm_status: document.getElementById("pillar_crm_status").value,
    geo_page_url: document.getElementById("geo_page_url").value.trim(),
    geo_ai_rank: document.getElementById("geo_ai_rank").value ? Number(document.getElementById("geo_ai_rank").value) : null
  };
  if (preview) {
    Object.assign(row, patch);
    state.note = "Preview save checked. Nothing is stored.";
    paint();
    return;
  }
  const saved = await state.supabase.from("realtor_lo_success").update(patch).eq("business_id", row.business_id);
  if (saved.error) state.error = saved.error.message;
  else state.note = "Pillars saved.";
  await load();
}

async function saveBilling() {
  const row = selectedRow();
  if (!row) return;
  const price = document.getElementById("upgrade_price_cents").value;
  const patch = {
    plan_tier: document.getElementById("plan_tier").value,
    upgrade_price_cents: price ? Number(price) : null,
    cancellation_reason: document.getElementById("cancellation_reason").value.trim()
  };
  if (patch.cancellation_reason) patch.cancellation_requested_at = new Date().toISOString();
  if (preview) {
    Object.assign(row, patch);
    state.note = "Preview save checked. Nothing is stored.";
    paint();
    return;
  }
  const saved = await state.supabase.from("realtor_lo_success").update(patch).eq("business_id", row.business_id);
  if (saved.error) state.error = saved.error.message;
  else state.note = "Billing saved. Do not change a live Stripe price until the client accepts in writing.";
  await load();
}

async function markUpgrade() {
  const row = selectedRow();
  const momentum = state.momentum[row.business_id] || {};
  const ready = upgradeReady(row, momentum);
  const patch = {
    upgrade_eligible: ready.eligible,
    upgrade_eligible_at: ready.eligible ? new Date().toISOString() : null,
    upgrade_basis: ready.basis,
    upgrade_verified_at: ready.eligible ? new Date().toISOString() : null
  };
  if (preview) {
    Object.assign(row, patch);
    state.note = "Preview save checked. Nothing is stored.";
    paint();
    return;
  }
  const saved = await state.supabase.from("realtor_lo_success").update(patch).eq("business_id", row.business_id);
  if (saved.error) state.error = saved.error.message;
  else state.note = ready.eligible ? "Upgrade eligibility recorded." : "Month-3 criteria are not met yet.";
  await load();
}

async function pauseDunning() {
  const row = selectedRow();
  const patch = { payment_status: "paused", dunning_state: "paused" };
  if (preview) {
    Object.assign(row, patch);
    state.note = "Preview save checked. Nothing is stored.";
    paint();
    return;
  }
  const saved = await state.supabase.from("realtor_lo_success").update(patch).eq("business_id", row.business_id);
  if (saved.error) state.error = saved.error.message;
  else state.note = "Marked paused. Keep client data.";
  await load();
}

async function saveMomentum() {
  const row = selectedRow();
  const month = new Date();
  const period = month.getUTCFullYear() + "-" + String(month.getUTCMonth() + 1).padStart(2, "0") + "-01";
  const patch = {
    business_id: row.business_id,
    period_month: period,
    reel_views: Number(document.getElementById("reel_views").value || 0),
    dm_conversations: Number(document.getElementById("dm_conversations").value || 0),
    booked_calls: Number(document.getElementById("booked_calls").value || 0),
    geo_page_leads: Number(document.getElementById("geo_page_leads").value || 0)
  };
  if (preview) {
    state.momentum[row.business_id] = patch;
    state.note = "Preview save checked. Nothing is stored.";
    paint();
    return;
  }
  const saved = await state.supabase.from("realtor_lo_momentum").upsert(patch, { onConflict: "business_id,period_month" });
  if (saved.error) state.error = saved.error.message;
  else state.note = "Snapshot saved.";
  await load();
}

async function load() {
  const listed = await state.supabase.from("realtor_lo_success").select("*").order("updated_at", { ascending: false });
  if (listed.error) {
    state.error = /schema cache|does not exist|PGRST205/i.test(listed.error.message || "")
      ? "Apply supabase/migrations/20261228180000_realtor_lo_high_ticket_business_types.sql, then refresh."
      : listed.error.message;
    paint();
    return;
  }
  state.rows = (listed.data || []).map((row) => ({ ...emptyRecord(), ...row }));
  const ids = state.rows.map((row) => row.business_id);
  if (ids.length) {
    const [ig, momentum] = await Promise.all([
      state.supabase.from("ig_connections").select("business_id, status, username").in("business_id", ids),
      state.supabase.from("realtor_lo_momentum").select("business_id, reel_views, dm_conversations, booked_calls, geo_page_leads, period_month").in("business_id", ids).order("period_month", { ascending: false })
    ]);
    state.ig = Object.fromEntries((ig.data || []).map((row) => [row.business_id, row]));
    state.momentum = {};
    (momentum.data || []).forEach((row) => {
      if (!state.momentum[row.business_id]) state.momentum[row.business_id] = row;
    });
  }
  if (!state.selected && state.rows[0]) state.selected = state.rows[0].business_id;
  paint();
}

async function boot() {
  if (preview) {
    state.rows = previewClients();
    state.selected = state.rows[0].business_id;
    state.rows.forEach((row, index) => {
      state.ig[row.business_id] = { status: index === 0 ? "connected" : "disconnected", username: index === 0 ? "ana.ruiz" : "" };
      state.momentum[row.business_id] = { reel_views: 1280, dm_conversations: 14, booked_calls: 3, geo_page_leads: 1 };
    });
    state.note = clientCopy("en").preview;
    paint();
    return;
  }
  if (!isConfigured()) {
    state.error = "Add the Supabase keys in supabase/config.js.";
    paint();
    return;
  }
  state.supabase = getSupabase();
  const resolved = await resolveSession(state.supabase, location.href);
  if (!resolved.session) {
    location.replace("/login/?next=" + encodeURIComponent("/admin/realtor-lo/"));
    return;
  }
  const admin = await state.supabase.from("admins").select("user_id").eq("user_id", resolved.session.user.id).maybeSingle();
  if (!admin.data) {
    state.error = "This page is only for Roleflow admins.";
    paint();
    return;
  }
  await load();
}

boot();
