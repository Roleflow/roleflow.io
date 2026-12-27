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
assert.match(pricing, /10% of website sales/);
assert.match(pricing, /Top-5 county/);
assert.match(pricing, /No income guarantee/);
assert.match(pricing, /2025 Redfin/);
assert.match(pricing, /\$446,000/);
assert.match(pricing, /2\.42%/);
assert.match(pricing, /four-role/);
assert.match(pricing, /data-plan-checkout/);
assert.match(pricing, /data-plan="starter"/);
assert.match(pricing, /data-plan="growth"/);
assert.match(pricing, /data-plan="county"/);
assert.match(pricing, /STRIPE_PLAN_397_PRICE_ID/);
assert.match(pricing, /Latino realtors and loan/);
assert.doesNotMatch(pricing, /OpenAI|Anthropic|Claude|GPT-|Zernio|Supabase|Vercel|ElevenLabs/);
assert.doesNotMatch(pricing, /guaranteed (income|rankings|leads|#1)/i);
assert.doesNotMatch(pricing, /testimonial|5\.0 on Google|happy clients/i);

const jsonLd = [...pricing.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
assert.equal(jsonLd.length, 1);
JSON.parse(jsonLd[0][1]);

assert.match(homepage, /href="\/pricing\/"/);
assert.match(homepage, /id="latino"/);
assert.doesNotMatch(homepage, /100% revenue share/);
assert.doesNotMatch(homepage, /Only Pay <em class="serif">Per Close<\/em>/);

assert.match(terms, /\$397 per month/);
assert.match(terms, /10% of website sales/);

const pricingRedirect = vercel.redirects.find((row) => row.source === "/pricing");
assert.equal(pricingRedirect.destination, "/pricing/");
assert.equal(vercel.redirects.some((row) => row.source === "/pricing/" && row.destination === "/"), false);

assert.match(llms, /https:\/\/www\.roleflow\.io\/pricing\//);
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
}

console.log("pricing page tests passed");
