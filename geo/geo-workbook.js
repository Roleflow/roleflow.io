// County workbook adapter. Accepts CSV, JSON, or a simple XLSX export.
// Column names are matched through COUNTY_WORKBOOK_COLUMNS so Diego's file
// can land without rewriting the page generator.

import { COUNTY_WORKBOOK_COLUMNS } from "./geo-defaults.js";
import { slugify } from "./geo-slug.js";

export function parseCountyWorkbook(input, filename) {
  const name = String(filename || "").toLowerCase();
  if (input && typeof input === "object" && !BufferLike(input) && !(input instanceof Uint8Array) && !ArrayBuffer.isView(input)) {
    return normalizeRows(Array.isArray(input) ? input : input.rows || input.records || []);
  }
  if (name.endsWith(".json") || looksLikeJson(input)) return normalizeRows(parseJson(input));
  if (name.endsWith(".xlsx") || name.endsWith(".xlsm") || isZip(input)) {
    throw new Error("Pass XLSX bytes through parseCountyWorkbookXlsx in the Node import script, or export CSV/JSON.");
  }
  return normalizeRows(parseCsv(typeof input === "string" ? input : decode(input)));
}

export function parseCountyWorkbookXlsx(input, inflateRaw) {
  return normalizeRows(parseXlsx(input, inflateRaw));
}

function BufferLike(value) {
  return typeof Buffer !== "undefined" && Buffer.isBuffer && Buffer.isBuffer(value);
}

function decode(input) {
  if (typeof input === "string") return input;
  if (input instanceof Uint8Array) return new TextDecoder("utf-8").decode(input);
  return String(input || "");
}

function looksLikeJson(input) {
  const text = typeof input === "string" ? input.trim() : "";
  return text.startsWith("{") || text.startsWith("[");
}

function isZip(input) {
  const bytes = asBytes(input);
  return bytes && bytes.length > 3 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

function asBytes(input) {
  if (!input) return null;
  if (input instanceof Uint8Array) return input;
  if (typeof Buffer !== "undefined" && Buffer.isBuffer && Buffer.isBuffer(input)) return new Uint8Array(input);
  return null;
}

function parseJson(input) {
  const data = typeof input === "string" ? JSON.parse(input) : input;
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.rows)) return data.rows;
  if (data && Array.isArray(data.records)) return data.records;
  return [];
}

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const src = String(text || "").replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  if (!rows.length) return [];
  const headers = rows[0].map((h) => String(h || "").trim());
  return rows.slice(1).filter((line) => line.some((value) => String(value || "").trim())).map((line) => {
    const obj = {};
    headers.forEach((header, index) => {
      obj[header] = line[index] == null ? "" : String(line[index]).trim();
    });
    return obj;
  });
}

function pick(row, keys) {
  const map = {};
  Object.keys(row || {}).forEach((key) => {
    map[String(key).trim().toLowerCase().replace(/\s+/g, "_")] = row[key];
  });
  for (const key of keys) {
    if (map[key] != null && String(map[key]).trim() !== "") return String(map[key]).trim();
  }
  return "";
}

export function normalizeCountyRow(raw) {
  const row = raw && typeof raw === "object" ? raw : {};
  const roleRaw = pick(row, COUNTY_WORKBOOK_COLUMNS.role).toLowerCase();
  let role = "";
  if (/loan|nmls|mortgage|hipoteca|prestamo|préstamo/.test(roleRaw)) role = "loan_officer";
  else if (/real|realtor|agent|broker/.test(roleRaw)) role = "realtor";
  else if (roleRaw === "both") role = "both";
  return {
    county: pick(row, COUNTY_WORKBOOK_COLUMNS.county),
    state: pick(row, COUNTY_WORKBOOK_COLUMNS.state),
    city: pick(row, COUNTY_WORKBOOK_COLUMNS.city),
    role,
    median_price: pick(row, COUNTY_WORKBOOK_COLUMNS.median_price),
    first_time_share: pick(row, COUNTY_WORKBOOK_COLUMNS.first_time_share),
    bilingual_share: pick(row, COUNTY_WORKBOOK_COLUMNS.bilingual_share),
    typical_down_payment: pick(row, COUNTY_WORKBOOK_COLUMNS.typical_down_payment),
    notes_en: pick(row, COUNTY_WORKBOOK_COLUMNS.notes_en),
    notes_es: pick(row, COUNTY_WORKBOOK_COLUMNS.notes_es),
    intent_cluster: pick(row, COUNTY_WORKBOOK_COLUMNS.intent_cluster),
    question_en: pick(row, COUNTY_WORKBOOK_COLUMNS.question_en),
    question_es: pick(row, COUNTY_WORKBOOK_COLUMNS.question_es),
    county_slug: slugify(pick(row, COUNTY_WORKBOOK_COLUMNS.county)),
    city_slug: slugify(pick(row, COUNTY_WORKBOOK_COLUMNS.city))
  };
}

export function normalizeRows(rows) {
  return (Array.isArray(rows) ? rows : []).map(normalizeCountyRow).filter((row) => row.county || row.city || row.question_en);
}

// Minimal XLSX reader for the first worksheet. Shared strings + inline strings.
export function parseXlsx(input, inflateRaw) {
  const bytes = asBytes(input);
  if (!bytes) throw new Error("XLSX input must be bytes.");
  const files = unzip(bytes, inflateRaw);
  const shared = parseSharedStrings(files["xl/sharedStrings.xml"] || "");
  const sheetName = Object.keys(files).find((name) => /^xl\/worksheets\/sheet1\.xml$/i.test(name))
    || Object.keys(files).find((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name));
  if (!sheetName) return [];
  return sheetToRows(files[sheetName], shared);
}

function parseSharedStrings(xml) {
  const out = [];
  String(xml || "").replace(/<si\b[^>]*>([\s\S]*?)<\/si>/g, (_, inner) => {
    const texts = [];
    String(inner).replace(/<t\b[^>]*>([\s\S]*?)<\/t>/g, (__, text) => {
      texts.push(decodeXml(text));
      return "";
    });
    out.push(texts.join(""));
    return "";
  });
  return out;
}

function sheetToRows(xml, shared) {
  const rows = [];
  String(xml || "").replace(/<row\b[^>]*>([\s\S]*?)<\/row>/g, (_, inner) => {
    const cells = [];
    String(inner).replace(/<c\b([^>]*)>([\s\S]*?)<\/c>/g, (__, attrs, body) => {
      const ref = /r="([A-Z]+)(\d+)"/.exec(attrs);
      const col = ref ? colIndex(ref[1]) : cells.length;
      const type = /t="([^"]+)"/.exec(attrs);
      let value = "";
      const v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body);
      const is = /<is\b[^>]*>([\s\S]*?)<\/is>/.exec(body);
      if (type && type[1] === "s" && v) value = shared[Number(v[1])] || "";
      else if (type && type[1] === "inlineStr" && is) {
        const t = /<t\b[^>]*>([\s\S]*?)<\/t>/.exec(is[1]);
        value = t ? decodeXml(t[1]) : "";
      } else if (v) value = decodeXml(v[1]);
      cells[col] = value;
      return "";
    });
    rows.push(cells.map((item) => (item == null ? "" : String(item))));
    return "";
  });
  if (!rows.length) return [];
  const headers = rows[0].map((h) => String(h || "").trim());
  return rows.slice(1).filter((line) => line.some((value) => String(value || "").trim())).map((line) => {
    const obj = {};
    headers.forEach((header, index) => {
      obj[header] = line[index] == null ? "" : String(line[index]).trim();
    });
    return obj;
  });
}

function colIndex(letters) {
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function decodeXml(text) {
  return String(text || "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function unzip(bytes, inflateRaw) {
  const files = {};
  let offset = 0;
  while (offset + 30 <= bytes.length) {
    if (bytes[offset] !== 0x50 || bytes[offset + 1] !== 0x4b || bytes[offset + 2] !== 0x03 || bytes[offset + 3] !== 0x04) break;
    const method = bytes[offset + 8] | (bytes[offset + 9] << 8);
    const compSize = readU32(bytes, offset + 18);
    const nameLen = bytes[offset + 26] | (bytes[offset + 27] << 8);
    const extraLen = bytes[offset + 28] | (bytes[offset + 29] << 8);
    const name = new TextDecoder("utf-8").decode(bytes.subarray(offset + 30, offset + 30 + nameLen));
    const start = offset + 30 + nameLen + extraLen;
    const payload = bytes.subarray(start, start + compSize);
    if (method === 0) files[name] = new TextDecoder("utf-8").decode(payload);
    else if (typeof inflateRaw === "function") files[name] = inflateRaw(payload);
    else throw new Error("XLSX inflate needs an inflateRaw function. Export CSV or JSON if this runtime cannot unzip.");
    offset = start + compSize;
  }
  return files;
}

function readU32(bytes, offset) {
  return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
}

