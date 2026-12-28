import { getSupabase, isConfigured } from "../../auth/supabase.js";
import { resolveSession } from "../../auth/callback.js";
import { beginInstagramConnect } from "../../acquire/connect-instagram.js";
import {
  clientCopy,
  emptyRecord,
  missingFields,
  normalizeLanguage,
  onboardingComplete,
  parseCsv,
  previewRecord,
  slaStatus,
  upgradeReady
} from "../../acquire/realtor-lo-success.mjs";

const params = new URLSearchParams(location.search);
const preview = params.get("preview") === "1";
const root = document.getElementById("realtor-lo-app");
const state = {
  language: readLang(),
  supabase: null,
  user: null,
  businessId: params.get("business") || "",
  record: emptyRecord(),
  ig: { status: "disconnected", username: "" },
  momentum: { reel_views: 0, dm_conversations: 0, booked_calls: 0, geo_page_leads: 0 },
  note: "",
  error: "",
  workspaces: []
};

function readLang() {
  const query = params.get("lang");
  if (query === "es" || query === "en") return query;
  try {
    return localStorage.getItem("roleflow.lang") === "es" ? "es" : "en";
  } catch (_error) {
    return "en";
  }
}

function writeLang(language) {
  state.language = normalizeLanguage(language);
  try { localStorage.setItem("roleflow.lang", state.language); } catch (_error) { /* private mode */ }
  document.documentElement.lang = state.language;
}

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

function field(copy, key, label, value, type) {
  const input = el(type === "select" ? "select" : "input", { id: key, name: key, type: type === "select" ? null : (type || "text") });
  if (type === "select") return input;
  input.value = value || "";
  return el("label", { text: label }, [input]);
}

function statusLabel(copy, status) {
  return copy[status] || copy.pending;
}

function importLabel(copy, record) {
  const status = record.past_client_import_status || "none";
  const labels = {
    none: copy.csvNone,
    skipped: copy.csvSkipped,
    uploaded: copy.csvUploaded,
    imported: copy.csvImported,
    failed: copy.csvFailed
  };
  const count = record.past_client_import_count ? " · " + record.past_client_import_count : "";
  return (labels[status] || status) + count;
}

function paint() {
  const copy = clientCopy(state.language);
  document.documentElement.lang = state.language;
  root.replaceChildren();
  const top = el("div", { class: "realtor-top" }, [
    el("div", {}, [
      el("p", { class: "side-kicker", text: "Roleflow" }),
      el("h1", { text: copy.title }),
      el("p", { class: "mute", text: copy.lede })
    ]),
    el("div", { class: "realtor-lang", role: "group", "aria-label": copy.language }, [
      el("button", { type: "button", "aria-pressed": state.language === "en" ? "true" : "false", text: copy.english, onclick: () => { writeLang("en"); paint(); } }),
      el("button", { type: "button", "aria-pressed": state.language === "es" ? "true" : "false", text: copy.spanish, onclick: () => { writeLang("es"); paint(); } })
    ])
  ]);
  root.append(top);
  if (state.error) root.append(el("p", { class: "realtor-error", role: "alert", text: state.error }));
  if (state.note) root.append(el("p", { class: "realtor-note", role: "status", text: state.note }));

  if (!state.record.business_id && !preview) {
    const card = el("section", { class: "realtor-card" }, [
      el("h2", { text: copy.start }),
      el("p", { text: copy.startBody })
    ]);
    if (state.workspaces.length > 1) {
      const select = el("select", { id: "workspace-pick" });
      state.workspaces.forEach((row) => select.append(el("option", { value: row.id, text: row.name })));
      card.append(select);
    }
    card.append(el("button", { class: "btn", type: "button", text: copy.start, onclick: startOnboarding }));
    root.append(card);
    return;
  }

  const sla = slaStatus(state.record);
  const missing = missingFields(state.record, state.ig.status);
  root.append(el("section", { class: "realtor-card" }, [
    el("h2", { text: copy.sla }),
    el("p", { text: copy.hoursLeft + ": " + Math.floor(sla.hours) }),
    el("p", { class: "mute", text: copy.progress + ": " + Math.max(0, 8 - missing.length) + "/8" })
  ]));

  const form = el("form", { class: "realtor-card realtor-form", id: "realtor-lo-form" });
  form.append(el("h2", { text: copy.progress }));
  form.append(field(copy, "full_name", copy.full_name, state.record.full_name));
  const role = el("select", { id: "role", name: "role" }, [
    el("option", { value: "", text: "—" }),
    el("option", { value: "realtor", text: copy.realtor }),
    el("option", { value: "loan_officer", text: copy.loan_officer })
  ]);
  role.value = state.record.role || "";
  form.append(el("label", { text: copy.role }, [role]));
  form.append(field(copy, "brokerage_or_lender", copy.brokerage, state.record.brokerage_or_lender));
  const nmlsWrap = el("label", { text: copy.nmls, id: "nmls-wrap" }, [
    el("input", { id: "nmls_number", name: "nmls_number", inputmode: "numeric", value: state.record.nmls_number || "" }),
    el("span", { class: "mute", text: copy.nmlsHint })
  ]);
  nmlsWrap.hidden = role.value !== "loan_officer";
  role.addEventListener("change", () => { nmlsWrap.hidden = role.value !== "loan_officer"; });
  form.append(nmlsWrap);
  form.append(field(copy, "target_county", copy.county, state.record.target_county));
  form.append(field(copy, "target_city", copy.city, state.record.target_city));
  const preferred = el("select", { id: "preferred_language", name: "preferred_language" }, [
    el("option", { value: "en", text: copy.english }),
    el("option", { value: "es", text: copy.spanish }),
    el("option", { value: "both", text: copy.both })
  ]);
  preferred.value = state.record.preferred_language || "en";
  form.append(el("label", { text: copy.preferred }, [preferred]));
  form.append(field(copy, "booking_link", copy.booking, state.record.booking_link, "url"));
  form.append(el("p", { class: "mute", text: copy.bookingHint }));
  form.append(el("div", { class: "realtor-actions" }, [
    el("button", { class: "btn", type: "submit", text: copy.save }),
    el("button", { class: "btn ghost", type: "button", text: copy.complete, onclick: completeOnboarding })
  ]));
  form.addEventListener("submit", saveProgress);
  root.append(form);

  const igCard = el("section", { class: "realtor-card" }, [
    el("h2", { text: copy.instagram }),
    el("p", { text: state.ig.status === "connected" ? copy.igOn : copy.igOff }),
    state.ig.username ? el("p", { class: "mute", text: "@" + state.ig.username }) : null,
    el("button", { class: "btn", type: "button", text: copy.igConnect, onclick: connectInstagram })
  ]);
  root.append(igCard);

  const csvCard = el("section", { class: "realtor-card" }, [
    el("h2", { text: copy.csv }),
    el("p", { text: copy.csvHint }),
    el("input", { id: "csv-file", type: "file", accept: ".csv,text/csv,text/plain" }),
    el("div", { class: "realtor-actions" }, [
      el("button", { class: "btn", type: "button", text: copy.csvUpload, onclick: uploadCsv }),
      el("button", { class: "btn ghost", type: "button", text: copy.csvSkip, onclick: skipCsv })
    ]),
    el("p", { class: "mute", text: importLabel(copy, state.record) })
  ]);
  root.append(csvCard);

  const pillars = [
    ["trial", state.record.pillar_trial_reels_status],
    ["dm", state.record.pillar_dm_setter_status],
    ["geo", state.record.pillar_geo_page_status],
    ["crm", state.record.pillar_crm_status]
  ];
  root.append(el("section", { class: "realtor-card" }, [
    el("h2", { text: copy.pillars }),
    el("p", { text: copy.pillarsLede }),
    el("div", { class: "realtor-pillars" }, pillars.map(([key, status]) => el("div", { class: "realtor-pillar" }, [
      el("span", { class: "mute", text: copy[key] }),
      el("span", { class: "realtor-status " + status, text: statusLabel(copy, status) })
    ]))),
    state.record.geo_page_url ? el("p", {}, [copy.geoUrl + ": ", el("a", { href: state.record.geo_page_url, text: state.record.geo_page_url })]) : null
  ]));

  const upgrade = upgradeReady(state.record, state.momentum);
  root.append(el("section", { class: "realtor-card" }, [
    el("h2", { text: copy.momentum }),
    el("p", { text: copy.momentumLede }),
    el("div", { class: "realtor-metrics" }, [
      metric(copy.reelViews, state.momentum.reel_views),
      metric(copy.dms, state.momentum.dm_conversations),
      metric(copy.booked, state.momentum.booked_calls),
      metric(copy.geoLeads, state.momentum.geo_page_leads)
    ])
  ]));
  root.append(el("section", { class: "realtor-card" }, [
    el("h2", { text: copy.upgradeTitle }),
    el("p", { text: upgrade.eligible || state.record.upgrade_eligible ? copy.upgradeReady : copy.upgradeWait }),
    el("p", { class: "mute", text: copy.noPromise })
  ]));
  root.append(el("p", { class: "realtor-links" }, [
    el("a", { href: "/account/acquisition/" + (state.businessId ? "?business=" + encodeURIComponent(state.businessId) : ""), text: copy.panel }),
    el("a", { href: "/account/", text: copy.account })
  ]));
}

function metric(label, value) {
  return el("div", { class: "realtor-metric" }, [
    el("span", { class: "mute", text: label }),
    el("strong", { text: String(value == null ? 0 : value) })
  ]);
}

function readForm() {
  const form = document.getElementById("realtor-lo-form");
  if (!form) return { ...state.record };
  return {
    ...state.record,
    full_name: form.full_name.value,
    role: form.role.value,
    brokerage_or_lender: form.brokerage_or_lender.value,
    nmls_number: form.nmls_number ? form.nmls_number.value : "",
    target_county: form.target_county.value,
    target_city: form.target_city.value,
    preferred_language: form.preferred_language.value,
    booking_link: form.booking_link.value
  };
}

async function saveProgress(event) {
  if (event) event.preventDefault();
  const copy = clientCopy(state.language);
  state.record = { ...state.record, ...readForm() };
  if (preview) {
    state.note = copy.previewSaved;
    paint();
    return;
  }
  const saved = await state.supabase.from("realtor_lo_success").update({
    full_name: state.record.full_name,
    role: state.record.role,
    brokerage_or_lender: state.record.brokerage_or_lender,
    nmls_number: state.record.nmls_number,
    target_county: state.record.target_county,
    target_city: state.record.target_city,
    preferred_language: state.record.preferred_language,
    booking_link: state.record.booking_link
  }).eq("business_id", state.businessId);
  if (saved.error) {
    state.error = saved.error.message;
    paint();
    return;
  }
  if (state.record.booking_link) {
    await state.supabase.rpc("realtor_lo_save_booking", { p_business: state.businessId, p_link: state.record.booking_link });
  }
  if (state.record.full_name) {
    await state.supabase.from("profiles").update({ full_name: state.record.full_name }).eq("id", state.user.id);
  }
  state.note = copy.saved;
  state.error = "";
  paint();
}

async function completeOnboarding() {
  const copy = clientCopy(state.language);
  await saveProgress();
  if (preview) {
    state.note = onboardingComplete(state.record, "connected") ? copy.completed : copy.incomplete;
    paint();
    return;
  }
  const done = await state.supabase.rpc("realtor_lo_complete_onboarding", { p_business: state.businessId });
  if (done.error) {
    state.error = copy.incomplete;
    paint();
    return;
  }
  state.record = { ...state.record, ...(done.data || {}), onboarding_completed_at: (done.data && done.data.onboarding_completed_at) || new Date().toISOString() };
  state.note = copy.completed;
  state.error = "";
  paint();
}

async function connectInstagram() {
  const copy = clientCopy(state.language);
  if (preview) {
    state.note = copy.preview;
    paint();
    return;
  }
  state.note = copy.igOpening;
  paint();
  const plan = await beginInstagramConnect({ businessId: state.businessId, state: { supabase: state.supabase, businessId: state.businessId } });
  if (plan.mode === "redirect" && plan.authUrl) {
    window.location.assign(plan.authUrl);
    return;
  }
  state.error = plan.error || copy.igRetry;
  state.note = "";
  paint();
}

async function skipCsv() {
  const copy = clientCopy(state.language);
  state.record.past_client_import_status = "skipped";
  if (preview) {
    state.note = copy.preview;
    paint();
    return;
  }
  await state.supabase.from("realtor_lo_success").update({ past_client_import_status: "skipped" }).eq("business_id", state.businessId);
  state.note = copy.saved;
  paint();
}

async function uploadCsv() {
  const copy = clientCopy(state.language);
  const input = document.getElementById("csv-file");
  const file = input && input.files && input.files[0];
  if (!file) return;
  const text = await file.text();
  const parsed = parseCsv(text);
  if (!parsed.ok) {
    state.error = copy.csvHint;
    paint();
    return;
  }
  if (preview) {
    state.record.past_client_import_status = "imported";
    state.record.past_client_import_count = parsed.rows.length;
    state.note = copy.preview;
    paint();
    return;
  }
  const path = state.businessId + "/past-clients.csv";
  const uploaded = await state.supabase.storage.from("realtor-lo-imports").upload(path, file, { upsert: true, contentType: "text/csv" });
  if (uploaded.error) {
    state.error = uploaded.error.message;
    paint();
    return;
  }
  await state.supabase.from("realtor_lo_past_clients").delete().eq("business_id", state.businessId);
  const inserted = await state.supabase.from("realtor_lo_past_clients").insert(parsed.rows.map((row) => ({ ...row, business_id: state.businessId })));
  if (inserted.error) {
    state.error = inserted.error.message;
    paint();
    return;
  }
  await state.supabase.from("realtor_lo_success").update({
    past_client_csv_path: path,
    past_client_import_status: "imported",
    past_client_import_count: parsed.rows.length
  }).eq("business_id", state.businessId);
  state.record.past_client_import_status = "imported";
  state.record.past_client_import_count = parsed.rows.length;
  state.note = copy.saved;
  state.error = "";
  paint();
}

async function startOnboarding() {
  const pick = document.getElementById("workspace-pick");
  const businessId = (pick && pick.value) || state.businessId || (state.workspaces[0] && state.workspaces[0].id);
  if (!businessId) return;
  const ensured = await state.supabase.rpc("realtor_lo_ensure", { p_business: businessId });
  if (ensured.error) {
    state.error = ensured.error.message;
    paint();
    return;
  }
  state.businessId = businessId;
  await loadRecord();
}

async function loadMomentum() {
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const iso = monthStart.toISOString();
  const [snapshot, conversations, bookings, contacts] = await Promise.all([
    state.supabase.from("realtor_lo_momentum").select("reel_views, dm_conversations, booked_calls, geo_page_leads").eq("business_id", state.businessId).order("period_month", { ascending: false }).limit(1).maybeSingle(),
    state.supabase.from("acq_conversations").select("id", { count: "exact", head: true }).eq("business_id", state.businessId),
    state.supabase.from("acq_bookings").select("id", { count: "exact", head: true }).eq("agent_id", state.businessId),
    state.supabase.from("acq_contacts").select("id, source_detail, tags").eq("business_id", state.businessId).limit(1000)
  ]);
  const geoLeads = (contacts.data || []).filter((row) => /geo|website|local/i.test(String(row.source_detail || "") + " " + (row.tags || []).join(" "))).length;
  state.momentum = {
    reel_views: snapshot.data ? snapshot.data.reel_views : 0,
    dm_conversations: snapshot.data ? snapshot.data.dm_conversations : (conversations.count || 0),
    booked_calls: snapshot.data ? snapshot.data.booked_calls : (bookings.count || 0),
    geo_page_leads: snapshot.data ? snapshot.data.geo_page_leads : geoLeads
  };
}

async function loadRecord() {
  const copy = clientCopy(state.language);
  const [record, ig, booking] = await Promise.all([
    state.supabase.from("realtor_lo_success").select("*").eq("business_id", state.businessId).maybeSingle(),
    state.supabase.from("ig_connections").select("status, username").eq("business_id", state.businessId).maybeSingle(),
    state.supabase.from("acq_onboarding").select("booking_link").eq("business_id", state.businessId).maybeSingle()
  ]);
  if (record.error && /schema cache|does not exist|PGRST205/i.test(record.error.message || "")) {
    state.error = copy.missingTable;
    paint();
    return;
  }
  state.record = record.data ? { ...emptyRecord(), ...record.data } : emptyRecord();
  if (!state.record.booking_link && booking.data && booking.data.booking_link) state.record.booking_link = booking.data.booking_link;
  state.ig = ig.data || { status: "disconnected", username: "" };
  if (state.record.business_id) await loadMomentum();
  paint();
}

async function boot() {
  writeLang(state.language);
  if (preview) {
    state.record = previewRecord();
    state.businessId = state.record.business_id;
    state.ig = { status: "disconnected", username: "" };
    state.momentum = { reel_views: 1280, dm_conversations: 14, booked_calls: 3, geo_page_leads: 1 };
    state.note = clientCopy(state.language).preview;
    paint();
    return;
  }
  if (!isConfigured()) {
    state.error = clientCopy(state.language).missingTable;
    paint();
    return;
  }
  state.supabase = getSupabase();
  const resolved = await resolveSession(state.supabase, location.href);
  if (!resolved.session) {
    location.replace("/login/?next=" + encodeURIComponent("/account/realtor-lo/" + location.search));
    return;
  }
  state.user = resolved.session.user;
  const listed = await state.supabase.from("acq_workspaces").select("id, name, owner_id").eq("owner_id", state.user.id).order("created_at", { ascending: true });
  state.workspaces = listed.data || [];
  if (!state.businessId && state.workspaces[0]) state.businessId = state.workspaces[0].id;
  if (!state.businessId) {
    state.error = clientCopy(state.language).startBody;
    paint();
    return;
  }
  await loadRecord();
}

boot();
