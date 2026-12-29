import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ONBOARDING_PATH } from "../assets/checkout-return.js";
import { onboardingRedirect } from "../supabase/functions/_shared/self-serve-billing.js";
import { checkoutSessionParams } from "../supabase/functions/_shared/realtor-plan.js";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const publicFiles = [
  "index.html",
  "pricing/index.html",
  "llms.txt",
  "assets/checkout-return.js",
  "acquire/app.js",
  "acquire/realtor-pages.js",
  "account/onboarding/index.html",
  "account/onboarding/app.js",
  "supabase/functions/_shared/self-serve-billing.js",
  "supabase/functions/_shared/realtor-plan.js",
  "supabase/functions/_shared/realtor-billing-handler.js"
];

assert.equal(ONBOARDING_PATH, "/account/onboarding/");
assert.equal(onboardingRedirect("https://www.roleflow.io"), "https://www.roleflow.io/account/onboarding/");
assert.equal(
  checkoutSessionParams({
    introPlan: "intro_497",
    month3Option: "flat_797",
    userId: "11111111-1111-4111-8111-111111111111",
    email: "ada@example.com",
    origin: "https://www.roleflow.io",
    priceId: "price_497"
  }).params.get("success_url"),
  "https://www.roleflow.io/account/onboarding/?checkout=success"
);

publicFiles.forEach((file) => {
  assert.doesNotMatch(read(file), /\/account\/realtor-onboarding\//, file);
});

assert.match(read("index.html"), /href="\/account\/onboarding\/"/);
assert.match(read("llms.txt"), /\/account\/onboarding\//);
assert.match(read("acquire/app.js"), /href: "\/account\/onboarding\/"/);
assert.match(read("acquire/realtor-pages.js"), /href: "\/account\/onboarding\/"/);
assert.match(read("account/onboarding/index.html"), /\/account\/onboarding\/app\.js/);
assert.match(read("account/onboarding/index.html"), /\/account\/onboarding\/wizard\.css/);
assert.match(read("account/onboarding/app.js"), /realtor_save_onboarding/);
assert.match(read("account/onboarding/app.js"), /acq_realtor_onboarding/);
assert.match(read("account/onboarding/app.js"), /product_module", "realtor_lo"/);

const vercel = JSON.parse(read("vercel.json"));
const redirects = vercel.redirects.filter((row) => String(row.source).startsWith("/account/realtor-onboarding"));
assert.equal(redirects.length >= 3, true);
redirects.forEach((row) => {
  assert.equal(row.destination, "/account/onboarding/");
  assert.equal([301, 308].includes(row.statusCode), true);
});

const legacy = read("account/realtor-onboarding/index.html");
assert.match(legacy, /location\.replace\("\/account\/onboarding\/" \+ location\.search \+ location\.hash\)/);
assert.match(legacy, /url=\/account\/onboarding\//);
assert.match(legacy, /href="\/account\/onboarding\/"/);
assert.doesNotMatch(legacy, /realtor_save_onboarding|wizard-app/);

assert.match(read("account/intake/app.js"), /onboarding-link/);
assert.match(read("supabase/functions/client-dashboard/index.ts"), /\/account\/intake\/\?token=/);
assert.match(read("account/onboarding/index.html"), /\/account\/intake\//);

console.log("onboarding url tests passed");
