// Keep every outbound Instagram setter turn to at most one real question.
// URL query strings (booking links, UTM params) are not questions. English
// "...?" and Spanish "¿...?" / stripped "...?" both count. Extra questions
// are dropped without leaving a broken fragment. Statement bubbles and
// booking-link bubbles stay as they are.

const URL_RE = /(?:https?:\/\/|www\.)[^\s<>"']+/gi;
const TRAIL_PUNCT = /[.,;:!?)\]}'"]+$/;

export function isBookingLinkBubble(text) {
  const body = String(text || "").trim();
  if (!body) return false;
  const ranges = urlRanges(body);
  if (!ranges.length) return false;
  let cursor = 0;
  for (const range of ranges) {
    if (body.slice(cursor, range.start).trim()) return false;
    cursor = range.end;
  }
  return !body.slice(cursor).trim();
}

export function countQuestions(text) {
  return questionSpans(text).length;
}

export function limitTurnQuestions(bubbles) {
  const list = Array.isArray(bubbles) ? bubbles : [];
  const out = [];
  let asked = false;
  for (const item of list) {
    const text = String(item || "").trim();
    if (!text) continue;
    if (isBookingLinkBubble(text)) {
      out.push(text);
      continue;
    }
    const next = limitBubble(text, asked);
    if (!next.text) continue;
    out.push(next.text);
    if (next.asked) asked = true;
  }
  return out;
}

function limitBubble(text, alreadyAsked) {
  const spans = questionSpans(text);
  if (!spans.length) return { text, asked: false };
  if (alreadyAsked) return { text: dropSpans(text, spans), asked: false };
  if (spans.length === 1) return { text, asked: true };
  return { text: dropSpans(text, spans.slice(1)), asked: true };
}

function dropSpans(text, spans) {
  if (!spans.length) return tidy(text);
  let out = "";
  let cursor = 0;
  spans.forEach((span) => {
    out += text.slice(cursor, span.start);
    cursor = span.end;
  });
  out += text.slice(cursor);
  return tidy(out);
}

function questionSpans(text) {
  const body = String(text || "");
  if (!body) return [];
  const blocked = urlRanges(body);
  const spans = [];
  for (let index = 0; index < body.length; index += 1) {
    if (body[index] !== "?" || inRanges(index, blocked)) continue;
    let markEnd = index + 1;
    while (markEnd < body.length && body[markEnd] === "?" && !inRanges(markEnd, blocked)) markEnd += 1;
    const end = consumeTrail(body, markEnd);
    const start = questionStart(body, index, blocked);
    if (end > start) spans.push({ start, end });
    index = markEnd - 1;
  }
  // Spanish questions that open with ¿ but lost the closing ? still count,
  // so a later "...?" cannot sneak through as the only detected question.
  for (let index = 0; index < body.length; index += 1) {
    if (body[index] !== "¿" || inRanges(index, blocked)) continue;
    if (spans.some((span) => index >= span.start && index < span.end)) continue;
    const end = invertedEnd(body, index, blocked);
    if (end > index) spans.push({ start: index, end });
  }
  spans.sort((a, b) => a.start - b.start || a.end - b.end);
  return mergeSpans(spans);
}

function questionStart(body, markIndex, blocked) {
  let start = markIndex;
  while (start > 0) {
    if (inRanges(start - 1, blocked)) break;
    const prev = body[start - 1];
    if (prev === "\n") break;
    if ((prev === "." || prev === "!" || prev === "?") && start < body.length) break;
    start -= 1;
  }
  while (start < markIndex && /\s/.test(body[start])) start += 1;
  const slice = body.slice(start, markIndex);
  const inverted = slice.lastIndexOf("¿");
  if (inverted >= 0) start += inverted;
  return start;
}

function invertedEnd(body, start, blocked) {
  let end = start + 1;
  while (end < body.length) {
    if (inRanges(end, blocked)) break;
    const ch = body[end];
    if (ch === "\n" || ch === "." || ch === "!" || ch === "?") {
      if (ch === "?") return consumeTrail(body, end + 1);
      break;
    }
    end += 1;
  }
  return end;
}

function consumeTrail(body, index) {
  let end = index;
  while (end < body.length && /["'"')\]]/.test(body[end])) end += 1;
  return end;
}

function mergeSpans(spans) {
  const out = [];
  spans.forEach((span) => {
    const last = out[out.length - 1];
    if (last && span.start < last.end) {
      last.end = Math.max(last.end, span.end);
      return;
    }
    out.push({ start: span.start, end: span.end });
  });
  return out;
}

function urlRanges(text) {
  const ranges = [];
  const body = String(text || "");
  for (const match of body.matchAll(URL_RE)) {
    let url = match[0];
    const peeled = url.match(TRAIL_PUNCT);
    if (peeled && !url.endsWith("?")) url = url.slice(0, -peeled[0].length);
    else if (peeled && peeled[0] !== "?") {
      const after = peeled[0].replace(/\?+$/, "");
      if (after) url = url.slice(0, -after.length);
    }
    if (!url) continue;
    ranges.push({ start: match.index, end: match.index + url.length });
  }
  return ranges;
}

function inRanges(index, ranges) {
  return ranges.some((range) => index >= range.start && index < range.end);
}

function tidy(text) {
  return String(text || "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]+([,.;:!?])/g, "$1")
    .replace(/^[\s,;:]+/, "")
    .replace(/[\s,;:]+$/, "")
    .replace(/\s+¿\s*$/g, "")
    .trim();
}
