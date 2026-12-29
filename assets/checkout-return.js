// Post-checkout state for /pricing/?checkout=success. The page renders this.
// Fulfillment stays on the Stripe webhook. This module only describes the banner.

export const ONBOARDING_PATH = "/account/realtor-onboarding/";
export const ACCOUNT_PATH = "/account/";

function lang() {
  try {
    return localStorage.getItem("roleflow.public.lang") === "en" ? "en" : "es";
  } catch (_error) {
    return "es";
  }
}

export function checkoutReturnState(search) {
  const params = search instanceof URLSearchParams
    ? search
    : new URLSearchParams(String(search || "").replace(/^\?/, ""));
  const value = params.get("checkout");
  const es = lang() !== "en";
  if (value === "success") {
    return {
      kind: "success",
      title: es ? "Prueba gratuita de 3 días activada" : "3-day free trial activated",
      body: es
        ? "Prueba gratuita de 3 días activada. Revisa tu correo para entrar y completar tu configuración inicial."
        : "3-day free trial activated. Check your email to sign in and complete your initial setup.",
      primaryHref: ONBOARDING_PATH,
      primaryLabel: es ? "Abrir onboarding" : "Open onboarding",
      secondaryHref: ACCOUNT_PATH,
      secondaryLabel: es ? "Iniciar sesión" : "Sign in"
    };
  }
  if (value === "cancel") {
    return {
      kind: "cancel",
      title: es ? "Checkout cancelado" : "Checkout canceled",
      body: es
        ? "No se cobró ningún pago. Puedes empezar un plan cuando quieras."
        : "No payment was taken. You can start a plan when you are ready.",
      primaryHref: "#plans",
      primaryLabel: es ? "Volver a los planes" : "Back to plans",
      secondaryHref: "",
      secondaryLabel: ""
    };
  }
  return null;
}
