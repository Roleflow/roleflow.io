import { getSupabase, isConfigured } from "../../auth/supabase.js";
import { COPY, emptyAnswers, normalizeLanguage, validateOnboarding } from "./form-model.js";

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
  const answers = state.answers || emptyAnswers(language);
  const form = el("form", { id: "realtor-onboarding-form", class: "auth-form" });
  const role = el("select", { id: "role" });
  [["realtor", copy.realtor], ["loan_officer", copy.loan_officer], ["both", copy.both]].forEach(([value, label]) => {
    const option = el("option", { value, text: label });
    if (answers.role === value) option.selected = true;
    role.append(option);
  });
  form.append(el("label", { text: copy.role }, [role]));
  form.append(field("full_name", copy.full_name, answers.full_name));
  form.append(field("company", copy.company, answers.company));
  form.append(field("license_id", copy.license_id, answers.license_id));
  form.append(field("market", copy.market, answers.market));
  form.append(field("phone", copy.phone, answers.phone));
  form.append(field("instagram", copy.instagram, answers.instagram));
  form.append(field("website", copy.website, answers.website));
  form.append(field("ideal_client", copy.ideal_client, answers.ideal_client, true));
  form.append(field("offer", copy.offer, answers.offer, true));
  form.append(el("p", { class: "err", id: "form-error", role: "alert" }));
  form.append(el("button", { class: "btn", type: "submit", text: copy.save }));
  form.addEventListener("submit", (event) => submit(event, state.businessId));
  card.append(form);
  root.append(card);
}

async function submit(event, businessId) {
  event.preventDefault();
  const copy = COPY[language];
  const errorEl = document.getElementById("form-error");
  const checked = validateOnboarding({
    language,
    role: document.getElementById("role").value,
    full_name: document.getElementById("full_name").value,
    company: document.getElementById("company").value,
    license_id: document.getElementById("license_id").value,
    market: document.getElementById("market").value,
    phone: document.getElementById("phone").value,
    instagram: document.getElementById("instagram").value,
    website: document.getElementById("website").value,
    ideal_client: document.getElementById("ideal_client").value,
    offer: document.getElementById("offer").value
  });
  if (!checked.ok) {
    if (errorEl) errorEl.textContent = copy.error;
    return;
  }
  const supabase = getSupabase();
  const saved = await supabase.rpc("realtor_save_onboarding", { p_business: businessId, p_answers: checked.answers });
  if (saved.error) {
    if (errorEl) errorEl.textContent = saved.error.message || copy.error;
    return;
  }
  location.replace("/account/acquisition/?business=" + encodeURIComponent(businessId) + "#reels");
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
  const session = await supabase.auth.getSession();
  const user = session.data.session && session.data.session.user;
  if (!user) {
    location.replace("/login/?next=" + encodeURIComponent("/account/realtor-onboarding/" + location.search));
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
    retry.append(el("a", { href: "/signup/realtor/", text: language === "es" ? "Ir al checkout" : "Go to checkout" }));
    root.append(retry);
    return;
  }
  const existing = await supabase.from("acq_realtor_onboarding").select("*").eq("business_id", workspace.id).maybeSingle();
  const answers = existing.data ? { ...emptyAnswers(language), ...existing.data } : emptyAnswers(language);
  if (existing.data && existing.data.language) language = normalizeLanguage(existing.data.language);
  paint({ ready: true, businessId: workspace.id, answers, note: existing.data && existing.data.completed_at ? COPY[language].saved : "" });
}

boot();
