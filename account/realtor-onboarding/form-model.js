export const ROLES = ["realtor", "loan_officer", "both"];

export function normalizeLanguage(value) {
  return value === "es" ? "es" : "en";
}

export function emptyAnswers(language) {
  return {
    language: normalizeLanguage(language),
    role: "realtor",
    full_name: "",
    company: "",
    license_id: "",
    market: "",
    phone: "",
    instagram: "",
    website: "",
    ideal_client: "",
    offer: ""
  };
}

export function validateOnboarding(input) {
  const answers = { ...emptyAnswers(input && input.language), ...(input || {}) };
  answers.language = normalizeLanguage(answers.language);
  answers.role = ROLES.includes(answers.role) ? answers.role : "";
  const errors = {};
  if (!answers.role) errors.role = "role";
  if (!String(answers.full_name || "").trim()) errors.full_name = "full_name";
  if (!String(answers.company || "").trim()) errors.company = "company";
  if (!String(answers.market || "").trim()) errors.market = "market";
  const website = String(answers.website || "").trim();
  if (website && !/^https?:\/\//i.test(website)) errors.website = "website";
  return {
    ok: Object.keys(errors).length === 0,
    errors,
    answers: {
      language: answers.language,
      role: answers.role,
      full_name: String(answers.full_name || "").trim().slice(0, 120),
      company: String(answers.company || "").trim().slice(0, 160),
      license_id: String(answers.license_id || "").trim().slice(0, 80),
      market: String(answers.market || "").trim().slice(0, 160),
      phone: String(answers.phone || "").trim().slice(0, 40),
      instagram: String(answers.instagram || "").trim().slice(0, 80),
      website: website.slice(0, 240),
      ideal_client: String(answers.ideal_client || "").trim().slice(0, 2000),
      offer: String(answers.offer || "").trim().slice(0, 2000)
    }
  };
}

export const COPY = {
  en: {
    title: "Realtor and loan officer onboarding",
    body: "Tell Roleflow about your market. Answers save to this workspace.",
    language: "Language",
    role: "I am a",
    realtor: "Real estate agent",
    loan_officer: "Loan officer",
    both: "Agent and loan officer",
    full_name: "Full name",
    company: "Brokerage or company",
    license_id: "License number",
    market: "Primary market",
    phone: "Phone",
    instagram: "Instagram handle",
    website: "Website",
    ideal_client: "Ideal client",
    offer: "What you want the pages to sell",
    save: "Save and continue",
    saved: "Onboarding saved.",
    signin: "Sign in to continue onboarding.",
    checkout: "Finish checkout to open this workspace.",
    waiting: "Payment received. Opening your workspace…",
    error: "Check the required fields and try again."
  },
  es: {
    title: "Onboarding para agentes y oficiales de préstamo",
    body: "Cuéntale a Roleflow tu mercado. Las respuestas se guardan en este espacio.",
    language: "Idioma",
    role: "Soy",
    realtor: "Agente de bienes raíces",
    loan_officer: "Oficial de préstamo",
    both: "Agente y oficial de préstamo",
    full_name: "Nombre completo",
    company: "Brokerage o empresa",
    license_id: "Número de licencia",
    market: "Mercado principal",
    phone: "Teléfono",
    instagram: "Usuario de Instagram",
    website: "Sitio web",
    ideal_client: "Cliente ideal",
    offer: "Qué deben vender las páginas",
    save: "Guardar y continuar",
    saved: "Onboarding guardado.",
    signin: "Inicia sesión para continuar el onboarding.",
    checkout: "Termina el checkout para abrir este espacio.",
    waiting: "Pago recibido. Abriendo tu espacio…",
    error: "Revisa los campos obligatorios e inténtalo de nuevo."
  }
};
