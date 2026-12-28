import { checkoutReturnState } from "./checkout-return.js";

function config() {
  return window.ROLEFLOW_SUPABASE || {};
}

function publicLang() {
  try {
    return localStorage.getItem("roleflow.public.lang") === "en" ? "en" : "es";
  } catch (_error) {
    return "es";
  }
}

function paymentLink(plan) {
  const links = window.PLAN_PAYMENT_LINKS || {};
  const href = String(links[plan] || "").trim();
  return /^https:\/\//.test(href) ? href : "";
}

function setStatus(button, text) {
  const note = button.parentNode && button.parentNode.querySelector("[data-checkout-status]");
  if (note) note.textContent = text || "";
}

function showCheckoutReturn() {
  const state = checkoutReturnState(window.location.search);
  const mount = document.getElementById("checkout-result");
  if (!mount || !state) return;
  mount.hidden = false;
  mount.replaceChildren();
  const title = document.createElement("h2");
  title.id = "checkout-result-title";
  title.textContent = state.title;
  const body = document.createElement("p");
  body.textContent = state.body;
  const actions = document.createElement("div");
  actions.className = "actions";
  const primary = document.createElement("a");
  primary.className = "btn";
  primary.href = state.primaryHref;
  primary.textContent = state.primaryLabel;
  actions.append(primary);
  if (state.secondaryHref) {
    const secondary = document.createElement("a");
    secondary.className = "btn ghost";
    secondary.href = state.secondaryHref;
    secondary.textContent = state.secondaryLabel;
    actions.append(secondary);
  }
  mount.setAttribute("data-checkout-result", state.kind);
  mount.append(title, body, actions);
}

async function openCheckout(button) {
  const plan = button.getAttribute("data-plan");
  const link = paymentLink(plan);
  if (link) {
    window.location.href = link;
    return;
  }
  const supabase = config();
  if (!supabase.SUPABASE_URL || !supabase.SUPABASE_ANON_KEY) {
    setStatus(button, publicLang() === "en" ? "Checkout is not configured yet." : "El checkout todavía no está configurado.");
    return;
  }
  button.disabled = true;
  setStatus(button, publicLang() === "en" ? "Opening checkout…" : "Abriendo el checkout…");
  try {
    const response = await fetch(supabase.SUPABASE_URL + "/functions/v1/plan-checkout", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabase.SUPABASE_ANON_KEY,
        Authorization: "Bearer " + supabase.SUPABASE_ANON_KEY
      },
      body: JSON.stringify({ plan: plan })
    });
    const payload = await response.json().catch(function () { return {}; });
    if (payload && payload.ok && payload.url) {
      window.location.href = payload.url;
      return;
    }
    setStatus(button, (payload && payload.error) || (publicLang() === "en" ? "Checkout is not available right now." : "El checkout no está disponible ahora."));
  } catch (_error) {
    setStatus(button, publicLang() === "en" ? "Checkout is not available right now." : "El checkout no está disponible ahora.");
  }
  button.disabled = false;
}

showCheckoutReturn();

document.querySelectorAll("[data-plan-checkout]").forEach(function (button) {
  button.addEventListener("click", function () {
    openCheckout(button);
  });
});
