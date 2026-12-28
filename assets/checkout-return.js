// Post-checkout state for /pricing/?checkout=success. The page renders this.
// Fulfillment stays on the Stripe webhook. This module only describes the banner.

export const ONBOARDING_PATH = "/account/realtor-onboarding/";
export const ACCOUNT_PATH = "/account/";

export function checkoutReturnState(search) {
  const params = search instanceof URLSearchParams
    ? search
    : new URLSearchParams(String(search || "").replace(/^\?/, ""));
  const value = params.get("checkout");
  if (value === "success") {
    return {
      kind: "success",
      title: "Payment received",
      body: "Check your email for your instant workspace sign-in link. The link opens onboarding.",
      primaryHref: ONBOARDING_PATH,
      primaryLabel: "Open onboarding",
      secondaryHref: ACCOUNT_PATH,
      secondaryLabel: "Sign in"
    };
  }
  if (value === "cancel") {
    return {
      kind: "cancel",
      title: "Checkout canceled",
      body: "No payment was taken. You can start a plan when you are ready.",
      primaryHref: "#plans",
      primaryLabel: "Back to plans",
      secondaryHref: "",
      secondaryLabel: ""
    };
  }
  return null;
}
