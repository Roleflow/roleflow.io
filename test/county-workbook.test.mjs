import assert from "node:assert/strict";
import fs from "node:fs";
import { faqsFromCountyWorkbook } from "../geo/geo-faq.js";
import { parseCountyWorkbook, parseCsv } from "../geo/geo-workbook.js";

const csv = fs.readFileSync(new URL("./fixtures/geo-county-sample.csv", import.meta.url), "utf8");
const rows = parseCountyWorkbook(csv, "county.csv");
assert.equal(rows.length, 2);
assert.equal(rows[0].county, "Travis");
assert.equal(rows[0].role, "realtor");
assert.equal(rows[1].role, "loan_officer");
assert.equal(rows[0].city_slug, "austin");

const parsed = parseCsv('county,city\n"Travis","Austin"\n');
assert.equal(parsed[0].county, "Travis");

const jsonRows = parseCountyWorkbook(JSON.stringify({
  rows: [{ Condado: "Travis", Ciudad: "Austin", role: "Realtor", question_en: "Local tax question?", notes_en: "Ask about tax timing." }]
}), "county.json");
assert.equal(jsonRows[0].county, "Travis");
assert.equal(jsonRows[0].city, "Austin");

const faqs = faqsFromCountyWorkbook(rows, { role: "realtor", county: "Travis", city: "Austin", display_name: "Luis Ortega" });
assert.equal(faqs.length, 1);
assert.match(faqs[0].question_en, /property taxes/);
assert.equal(faqs[0].source, "county_workbook");

console.log("county workbook tests passed");
