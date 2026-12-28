import { getSupabase, isConfigured } from "../../auth/supabase.js";

const COPY = {
  en: {
    title: "Start Roleflow",
    body: "Create an account for a high-ticket business serving the Latino demographic, choose the introductory plan, and pick month 3 billing.",
    name: "Your name",
    email: "Email",
    password: "Password",
    intro: "Introductory plan",
    month3: "Month 3 and after",
    plan397: "$397 / month for months 1–2",
    plan497: "$497 / month for months 1–2",
    flat: "$797 / month flat",
    share: "10% of website sales",
    create: "Create account and continue",
    checkout: "Continue to checkout",
    login: "Already have an account? Sign in",
    unavailable: "Checkout is not available right now. Contact Roleflow support."
  },
  es: {
    title: "Empieza con Roleflow",
    body: "Crea una cuenta para un negocio de alto ticket que atiende a la comunidad latina, elige el plan introductorio y la facturación del mes 3.",
    name: "Tu nombre",
    email: "Correo",
    password: "Contraseña",
    intro: "Plan introductorio",
    month3: "Mes 3 en adelante",
    plan397: "$397 / mes en los meses 1–2",
    plan497: "$497 / mes en los meses 1–2",
    flat: "$797 / mes fijo",
    share: "10% de las ventas del sitio",
    create: "Crear cuenta y continuar",
    checkout: "Continuar al checkout",
    login: "¿Ya tienes cuenta? Inicia sesión",
    unavailable: "El checkout no está disponible ahora. Contacta a soporte de Roleflow."
  }
};

const root = document.getElementById("realtor-signup");
let language = localStorage.getItem("roleflow.lang") === "es" ? "es" : "en";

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

function paint(state) {
  const copy = COPY[language];
  root.replaceChildren();
  const card = el("section", { class: "panel" });
  card.append(el("p", { class: "proof-kicker", text: "Roleflow" }));
  card.append(el("h1", { text: copy.title }));
  card.append(el("p", { class: "sub", text: copy.body }));
  const langs = el("p", { class: "links" });
  ["en", "es"].forEach((code) => {
    const button = el("button", { type: "button", class: "btn ghost sm", text: code.toUpperCase() });
    button.addEventListener("click", () => {
      language = code;
      localStorage.setItem("roleflow.lang", code);
      paint(state);
    });
    langs.append(button);
  });
  card.append(langs);
  if (state.note) card.append(el("p", { role: "status", text: state.note }));
  const form = el("form", { id: "realtor-checkout-form", class: "auth-form" });
  if (!state.signedIn) {
    form.append(el("label", { text: copy.name }, [el("input", { id: "name", type: "text", required: true })]));
    form.append(el("label", { text: copy.email }, [el("input", { id: "email", type: "email", required: true })]));
    form.append(el("label", { text: copy.password }, [el("input", { id: "password", type: "password", minlength: "8", required: true })]));
  }
  const intro = el("select", { id: "intro_plan" });
  intro.append(el("option", { value: "intro_397", text: copy.plan397 }));
  intro.append(el("option", { value: "intro_497", text: copy.plan497 }));
  const month3 = el("select", { id: "month3_option" });
  month3.append(el("option", { value: "flat_797", text: copy.flat }));
  month3.append(el("option", { value: "share_10", text: copy.share }));
  form.append(el("label", { text: copy.intro }, [intro]));
  form.append(el("label", { text: copy.month3 }, [month3]));
  form.append(el("p", { class: "err", id: "form-error", role: "alert" }));
  form.append(el("button", { class: "btn", type: "submit", text: state.signedIn ? copy.checkout : copy.create }));
  form.addEventListener("submit", (event) => submit(event, state.signedIn));
  card.append(form);
  card.append(el("p", { class: "links" }, [el("a", { href: "/login/?next=/signup/realtor/", text: copy.login })]));
  root.append(card);
}

async function startCheckout(introPlan, month3Option) {
  const supabase = getSupabase();
  const invoked = await supabase.functions.invoke("realtor-checkout", {
    body: { intro_plan: introPlan, month3_option: month3Option }
  });
  const payload = invoked.data || {};
  if (!payload.ok || !payload.url) throw new Error(payload.error || COPY[language].unavailable);
  location.assign(payload.url);
}

async function submit(event, signedIn) {
  event.preventDefault();
  const errorEl = document.getElementById("form-error");
  const introPlan = document.getElementById("intro_plan").value;
  const month3Option = document.getElementById("month3_option").value;
  try {
    const supabase = getSupabase();
    if (!signedIn) {
      const created = await supabase.auth.signUp({
        email: document.getElementById("email").value.trim(),
        password: document.getElementById("password").value,
        options: {
          data: {
            full_name: document.getElementById("name").value.trim(),
            signup_product: "realtor_lo"
          },
          emailRedirectTo: location.origin + "/signup/realtor/"
        }
      });
      if (created.error) throw created.error;
    }
    await startCheckout(introPlan, month3Option);
  } catch (error) {
    if (errorEl) errorEl.textContent = error.message || COPY[language].unavailable;
  }
}

async function boot() {
  if (!isConfigured()) {
    paint({ signedIn: false, note: COPY[language].unavailable });
    return;
  }
  const supabase = getSupabase();
  const session = await supabase.auth.getSession();
  paint({ signedIn: Boolean(session.data.session) });
}

boot();
