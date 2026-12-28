import { resolveSession } from "../../auth/callback.js";
import { getSupabase, isConfigured } from "../../auth/supabase.js";
import {
  BUSINESS_TYPE_OPTIONS,
  COPY,
  US_MARKETS,
  countiesForState,
  defaultTimezone,
  emptyAnswers,
  normalizeLanguage,
  validateOnboarding
} from "./form-model.js";

const root = document.getElementById("realtor-onboarding-app");
const params = new URLSearchParams(location.search);
let language = normalizeLanguage(params.get("lang") || localStorage.getItem("roleflow.lang"));

function el(tag, attrs, children) {
  const node = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([key, value]) => {
    if (value == null || value === false) return;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else node.setAttribute(key, value === true ? "" : String(value));
  });
  (children || []).forEach((child) => node.append(child.nodeType ? child : document.createTextNode(String(child))));
  return node;
}

function field(id, label, value, area) {
  const input = area ? el("textarea", { id, rows: "3" }) : el("input", { id, type: "text" });
  input.value = value || "";
  return el("label", { text: label }, [input]);
}

function selectField(id, label, options, value) {
  const select = el("select", { id });
  options.forEach(([optionValue, optionLabel]) => {
    const option = el("option", { value: optionValue, text: optionLabel });
    if (String(value || "") === String(optionValue)) option.selected = true;
    select.append(option);
  });
  return el("label", { text: label }, [select]);
}

function paint(state) {
  const copy = COPY[language];
  document.documentElement.lang = language;
  root.replaceChildren();
  const card = el("section", { class: "panel", id: "realtor-onboarding" });
  card.append(el("p", { class: "proof-kicker", text: "Roleflow" }));
  card.append(el("h1", { text: copy.title }));
  card.append(el("p", { class: "sub", text: copy.body }));
  const langRow = el("p", { class: "links" });
  ["en", "es"].forEach((code) => {
    const button = el("button", { type: "button", class: "btn ghost sm", text: code.toUpperCase() });
    button.addEventListener("click", () => {
      language = code;
      try { localStorage.setItem("roleflow.lang", code); } catch (_error) { /* private mode */ }
      paint(state);
    });
    langRow.append(button);
  });
  card.append(langRow);
  if (state.note) card.append(el("p", { id: "onboarding-note", role: "status", text: state.note }));
  if (!state.ready) {
    root.append(card);
    return;
  }
  if (state.step === "connect") {
    paintConnect(card, state, copy);
    root.append(card);
    return;
  }
  const answers = state.answers || emptyAnswers(language);
  const form = el("form", { id: "realtor-onboarding-form", class: "auth-form" });
  const role = el("select", { id: "role" });
  role.append(el("option", { value: "", text: copy.role_placeholder }));
  const options = BUSINESS_TYPE_OPTIONS.slice();
  if (answers.role === "both") options.push(["both", "both"]);
  options.forEach(([value]) => {
    const option = el("option", { value, text: copy[value] });
    if (answers.role === value) option.selected = true;
    role.append(option);
  });
  form.append(el("label", { text: copy.role }, [role]));
  form.append(field("full_name", copy.full_name, answers.full_name));
  form.append(field("company", copy.company, answers.company));
  form.append(field("license_id", copy.license_id, answers.license_id));
  const stateSelect = selectField(
    "state",
    copy.state,
    [["", language === "es" ? "Elige un estado" : "Choose a state"]].concat(
      (US_MARKETS.states || []).map((row) => [row.code, row.name])
    ),
    answers.state
  );
  form.append(stateSelect);
  const countySelect = selectField("county", copy.county, countyOptions(answers.state, answers.county), answers.county);
  form.append(countySelect);
  const timezoneSelect = selectField(
    "timezone",
    copy.timezone,
    (US_MARKETS.timezones || []).map((zone) => [zone, zone]),
    answers.timezone || defaultTimezone(answers.state)
  );
  form.append(timezoneSelect);
  form.append(field("phone", copy.phone, answers.phone));
  form.append(field("instagram", copy.instagram, answers.instagram));
  form.append(field("website", copy.website, answers.website));
  form.append(field("ideal_client", copy.ideal_client, answers.ideal_client, true));
  form.append(field("offer", copy.offer, answers.offer, true));
  const booking = field("booking_link", copy.booking_link, answers.booking_link);
  booking.querySelector("input").type = "url";
  booking.querySelector("input").placeholder = "https://calendly.com/...";
  form.append(booking);
  form.append(el("p", { class: "mute", text: copy.booking_hint }));
  form.append(el("p", { class: "err", id: "form-error", role: "alert" }));
  form.append(el("button", { class: "btn", type: "submit", text: copy.save }));
  form.addEventListener("submit", (event) => submit(event, state));
  const stateEl = form.querySelector("#state");
  const countyEl = form.querySelector("#county");
  const zoneEl = form.querySelector("#timezone");
  stateEl.addEventListener("change", () => {
    const nextCounties = countyOptions(stateEl.value, "");
    countyEl.replaceChildren();
    nextCounties.forEach(([value, label]) => countyEl.append(el("option", { value, text: label })));
    zoneEl.value = defaultTimezone(stateEl.value);
  });
  card.append(form);
  root.append(card);
}

function countyOptions(state, selected) {
  const placeholder = language === "es" ? "Elige un condado" : "Choose a county";
  return [["", placeholder]].concat(countiesForState(state).map((name) => [name, name]));
}

function paintConnect(card, state, copy) {
  card.append(el("p", { text: copy.connect_body }));
  const connect = el("button", { class: "btn", type: "button", text: copy.connect });
  connect.addEventListener("click", () => startConnect(state.businessId, connect));
  const skip = el("a", {
    class: "btn ghost",
    href: "/account/acquisition/?business=" + encodeURIComponent(state.businessId) + "#reels",
    text: copy.skip_connect
  });
  card.append(connect, skip);
}

async function startConnect(businessId, button) {
  button.disabled = true;
  const supabase = getSupabase();
  const invoked = await supabase.functions.invoke("ig-connect-start", { body: { business_id: businessId } });
  const authUrl = invoked.data && invoked.data.authUrl;
  if (authUrl && String(authUrl).startsWith("https://")) {
    location.assign(authUrl);
    return;
  }
  button.disabled = false;
  const note = document.getElementById("onboarding-note");
  if (note) note.textContent = (invoked.data && invoked.data.error) || COPY[language].error;
}

async function submit(event, state) {
  event.preventDefault();
  const copy = COPY[language];
  const errorEl = document.getElementById("form-error");
  const checked = validateOnboarding({
    language,
    role: document.getElementById("role").value,
    full_name: document.getElementById("full_name").value,
    company: document.getElementById("company").value,
    license_id: document.getElementById("license_id").value,
    county: document.getElementById("county").value,
    state: document.getElementById("state").value,
    timezone: document.getElementById("timezone").value,
    phone: document.getElementById("phone").value,
    instagram: document.getElementById("instagram").value,
    website: document.getElementById("website").value,
    ideal_client: document.getElementById("ideal_client").value,
    offer: document.getElementById("offer").value,
    booking_link: document.getElementById("booking_link").value
  });
  if (!checked.ok) {
    if (errorEl) errorEl.textContent = copy.error;
    return;
  }
  const supabase = getSupabase();
  const saved = await supabase.rpc("realtor_save_onboarding", { p_business: state.businessId, p_answers: checked.answers });
  if (saved.error) {
    if (errorEl) errorEl.textContent = saved.error.message || copy.error;
    return;
  }
  const ig = await supabase.from("ig_gateway_accounts").select("status").eq("business_id", state.businessId).maybeSingle();
  if (ig.data && ig.data.status === "connected") {
    location.replace("/account/acquisition/?business=" + encodeURIComponent(state.businessId) + "#reels");
    return;
  }
  paint({ ...state, answers: checked.answers, step: "connect", note: copy.saved });
}

async function findWorkspace(supabase, userId) {
  const listed = await supabase.from("acq_workspaces").select("id, name, product_module, owner_id").eq("owner_id", userId).eq("product_module", "realtor_lo").order("created_at", { ascending: true });
  if (listed.error) return null;
  return (listed.data && listed.data[0]) || null;
}

async function boot() {
  const copy = COPY[language];
  if (!isConfigured()) {
    paint({ ready: false, note: copy.checkout });
    return;
  }
  const supabase = getSupabase();
  const resolved = await resolveSession(supabase, location.href);
  const user = resolved.session && resolved.session.user;
  if (!user) {
    const next = "/account/realtor-onboarding/" + location.search;
    const notice = resolved.errorMessage ? "&notice=" + encodeURIComponent(resolved.errorMessage) : "";
    location.replace("/login/?next=" + encodeURIComponent(next) + notice);
    return;
  }
  paint({ ready: false, note: params.get("checkout") === "success" ? copy.waiting : copy.body });
  let workspace = await findWorkspace(supabase, user.id);
  if (!workspace && params.get("checkout") === "success") {
    for (let attempt = 0; attempt < 8 && !workspace; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 750));
      workspace = await findWorkspace(supabase, user.id);
    }
  }
  if (!workspace) {
    paint({ ready: false, note: copy.checkout });
    const retry = el("p", { class: "links" });
    retry.append(el("a", { href: "/pricing/", text: language === "es" ? "Ver precios" : "See pricing" }));
    root.append(retry);
    return;
  }
  const existing = await supabase.from("acq_realtor_onboarding").select("*").eq("business_id", workspace.id).maybeSingle();
  const answers = existing.data ? { ...emptyAnswers(language), ...existing.data } : emptyAnswers(language);
  if (existing.data && existing.data.language) language = normalizeLanguage(existing.data.language);
  const ig = await supabase.from("ig_gateway_accounts").select("status").eq("business_id", workspace.id).maybeSingle();
  const step = existing.data && existing.data.completed_at && !(ig.data && ig.data.status === "connected") ? "connect" : "";
  paint({
    ready: true,
    businessId: workspace.id,
    answers,
    step,
    note: existing.data && existing.data.completed_at ? COPY[language].saved : ""
  });
}

boot();
