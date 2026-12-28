import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

const pricing = read("pricing/index.html");
const homepage = read("index.html");
const terms = read("terms/index.html");
const vercel = JSON.parse(read("vercel.json"));
const llms = read("llms.txt");
const sitemap = read("sitemap.xml");

assert.match(pricing, /\$397\/mo/);
assert.match(pricing, /\$497\/mo/);
assert.match(pricing, /\$797\/mo/);
assert.match(pricing, /10% of website sales|10% of each sale/);
assert.match(pricing, /Top-5 local market or county/);
assert.match(pricing, /No income guarantee/);
assert.match(pricing, /2025 Redfin/);
assert.match(pricing, /\$446,000/);
assert.match(pricing, /2\.42%/);
assert.match(pricing, /Content \+ DM SDR Agent/);
assert.match(pricing, /Most popular/);
assert.match(pricing, /Local GEO/);
assert.match(pricing, /4\.33/);
assert.match(pricing, /\$4,747\/mo/);
assert.match(pricing, /<s>\$3,597\/mo<\/s>/);
assert.match(pricing, /<s>\$4,747\/mo<\/s>/);
assert.match(pricing, /hired team low end/);
assert.match(pricing, /full hired team low end/);
assert.match(pricing, /\$2,000 \+ \$1,300 \+ \$1,150 \+ \$297 = \$4,747\/mo/);
assert.equal(2000 + 1300 + 297, 3597);
assert.equal(2000 + 1300 + 1150 + 297, 4747);
assert.match(pricing, /\$56,964\/yr/);
assert.match(pricing, /\$17,716\/mo/);
assert.match(pricing, /\$212,592\/yr/);
assert.match(pricing, /2 × \$497 \+ 10 × \$797 = \$8,964/);
assert.match(pricing, /200 followers/);
assert.match(pricing, /Comment-to-DM/);
assert.match(pricing, /voice notes/);
assert.match(pricing, /CSV/);
assert.match(pricing, /follow-up sequences/);
assert.match(pricing, /Everything included, in/);
assert.match(pricing, /ChatGPT, Claude, Gemini, and Perplexity/);
assert.match(pricing, /data-plan-checkout/);
assert.match(pricing, /data-plan="starter"/);
assert.match(pricing, /data-plan="growth"/);
assert.match(pricing, /STRIPE_PLAN_397_PRICE_ID/);
assert.match(pricing, /high-ticket businesses/);
assert.match(pricing, /1–5 extra high-ticket clients|Add 1–5 high-ticket clients/);
assert.match(pricing, /without hiring a marketing team/);
assert.match(pricing, /Latino demographic/);
assert.match(pricing, /coaches, agencies, consultants, local high-ticket services/);
assert.match(pricing, /does not guarantee income, rankings, leads, or closings/);
assert.match(pricing, /real estate, and mortgage|real estate and mortgage/);
assert.doesNotMatch(pricing, /service-based businesses/);
assert.match(pricing, /Top-5 local market/);
assert.doesNotMatch(pricing, /BabyLoveGrowth|Valiant|Zernio|Grok Bot|OpenAI|Anthropic|ElevenLabs/);
assert.doesNotMatch(pricing, /guaranteed (income|rankings|leads|#1)/i);
assert.doesNotMatch(pricing, /testimonial|5\.0 on Google|happy clients/i);
assert.doesNotMatch(pricing, /\$249 setup/);
assert.doesNotMatch(pricing, /Checkout opens when the matching price is configured/);
assert.doesNotMatch(pricing, /Until then, the button stays on this page/);
assert.doesNotMatch(terms, /Voice notes are recordings the customer uploads/);
assert.doesNotMatch(pricing, /County site/);
assert.doesNotMatch(pricing, /Site plus follow-up/);

const jsonLd = [...pricing.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
assert.equal(jsonLd.length, 1);
JSON.parse(jsonLd[0][1]);

assert.match(homepage, /href="\/pricing\/"/);
assert.match(homepage, /id="latino"/);
assert.match(homepage, /Content \+ DM SDR Agent/);
assert.match(homepage, /Local GEO/);
assert.match(homepage, /What Roleflow provides directly vs\. hiring a/);
assert.match(homepage, /\$4,747\/mo/);
assert.match(homepage, /<s>\$3,597\/mo<\/s>/);
assert.match(homepage, /<s>\$4,747\/mo<\/s>/);
assert.match(homepage, /hired team low end/);
assert.match(homepage, /full hired team low end/);
assert.match(homepage, /01 · Day 1/);
assert.match(homepage, /id="what-you-get"/);
assert.match(homepage, /id="plans"/);
assert.match(homepage, /data-plan-checkout/);
assert.match(homepage, /data-plan="starter"/);
assert.match(homepage, /data-plan="growth"/);
assert.match(homepage, /Illustrative preview/);
assert.match(homepage, /instant magic-link|instant magic link/);
assert.match(homepage, /\/account\/realtor-onboarding\//);
assert.doesNotMatch(homepage, /Apply To Work Together/);
assert.doesNotMatch(homepage, /See pricing/);
assert.doesNotMatch(homepage, /100% revenue share/);
assert.doesNotMatch(homepage, /Only Pay <em class="serif">Per Close<\/em>/);
assert.doesNotMatch(homepage, /The bilingual county site, inquiry capture/);
assert.doesNotMatch(homepage, /BabyLoveGrowth|Valiant|Zernio|Grok Bot/);
assert.doesNotMatch(homepage, /Recorded voice notes/);
const homeCss = read("assets/home.css");
assert.match(homeCss, /\.edge-mark\{[^}]*clamp\(2\.1rem,4\.6vw,3rem\)/);
assert.match(homeCss, /\.hired-compare s\{font:700 clamp\(2\.1rem,4\.6vw,3rem\)/);

assert.match(terms, /\$397 per month/);
assert.match(terms, /Content \+ DM SDR Agent/);
assert.match(terms, /10% of each sale coming from their website|10% of website sales/);
assert.match(terms, /stays at \$497 per month|stay at \$497/);

const pricingRedirect = vercel.redirects.find((row) => row.source === "/pricing");
assert.equal(pricingRedirect.destination, "/pricing/");
assert.equal(vercel.redirects.some((row) => row.source === "/pricing/" && row.destination === "/"), false);

assert.match(llms, /https:\/\/www\.roleflow\.io\/pricing\//);
assert.match(llms, /Content \+ DM SDR Agent/);
assert.match(sitemap, /https:\/\/www\.roleflow\.io\/pricing\//);

const publicFiles = [
  "index.html",
  "pricing/index.html",
  "terms/index.html",
  "llms.txt",
  "faq/index.html"
];
for (const file of publicFiles) {
  const text = read(file);
  assert.doesNotMatch(text, /100% revenue share/, file);
  assert.doesNotMatch(text, /No setup fee and no monthly retainer/, file);
  assert.doesNotMatch(text, /\$249 setup \+ 10% of growth/, file);
  assert.doesNotMatch(text, /BabyLoveGrowth|Valiant|Grok Bot/, file);
}

console.log("pricing page tests passed");
