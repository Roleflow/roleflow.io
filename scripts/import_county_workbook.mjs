#!/usr/bin/env node
// Import a county workbook export (CSV, JSON, or XLSX) into normalized JSON.
// After the Phase 4 migration is applied, POST the JSON to geo_county_facts
// with the service role, or paste it into the SQL editor as inserts.
//
//   node scripts/import_county_workbook.mjs path/to/workbook.csv
//   node scripts/import_county_workbook.mjs path/to/workbook.xlsx --out /tmp/county.json

import fs from "node:fs";
import path from "node:path";
import { inflateRawSync } from "node:zlib";
import { parseCountyWorkbook, parseCountyWorkbookXlsx } from "../geo/geo-workbook.js";

const args = process.argv.slice(2).filter((arg) => arg !== "--out");
const outFlag = process.argv.indexOf("--out");
const outPath = outFlag >= 0 ? process.argv[outFlag + 1] : "";
const file = args[0];
if (!file) {
  console.error("Usage: node scripts/import_county_workbook.mjs <file.csv|json|xlsx> [--out rows.json]");
  process.exit(1);
}

const abs = path.resolve(file);
const buf = fs.readFileSync(abs);
const name = abs.toLowerCase();
const inflate = (payload) => inflateRawSync(payload).toString("utf8");
const rows = name.endsWith(".xlsx") || name.endsWith(".xlsm")
  ? parseCountyWorkbookXlsx(new Uint8Array(buf), inflate)
  : parseCountyWorkbook(name.endsWith(".json") ? buf.toString("utf8") : buf.toString("utf8"), name);

const payload = {
  source_file: path.basename(abs),
  imported_at: new Date().toISOString(),
  row_count: rows.length,
  rows
};

const text = JSON.stringify(payload, null, 2) + "\n";
if (outPath) fs.writeFileSync(path.resolve(outPath), text);
else process.stdout.write(text);
