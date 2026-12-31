import { resolveSession } from "../../auth/callback.js";
import { getSupabase, isConfigured } from "../../auth/supabase.js";
import {
  BUSINESS_TYPE_OPTIONS,
  COPY,
  COUNTRY_OPTIONS,
  GOAL_CLIENTS,
  GOAL_WINDOWS,
  MARKET_PILLS,
  TONE_STYLES,
  WIZARD_STEPS,
  countryLabel,
  emptyAnswers,
  normalizeHex,
  normalizeInstagram,
  normalizeLanguage,
  normalizePrimaryLanguage,
  normalizeWebsite,
  previewAnswers,
  uniqueTags,
  validateOnboarding,
  validateStep,
  websiteHost
} from "./form-model.js";

const root = document.getElementById("realtor-onboarding-app");
const params = new URLSearchParams(location.search);
const preview = params.get("preview") === "1";
let language = normalizeLanguage(params.get("lang") || readStoredLang());
let state = { ready: false, step: 1, answers: emptyAnswers(language), note: "", businessId: "", signedIn: false };
const FALLBACK_PAYMENT_LINKS = {
  starter: "https://buy.stripe.com/bJeeVeenW9vhdRaeyTdAk0a",
  growth: "https://buy.stripe.com/00waEY4Nm7n914oduPdAk0b"
};

function paymentLink(plan) {
  const links = (typeof window !== "undefined" && window.PLAN_PAYMENT_LINKS) || FALLBACK_PAYMENT_LINKS;
  return plan === "starter" ? (links.starter || FALLBACK_PAYMENT_LINKS.starter) : (links.growth || FALLBACK_PAYMENT_LINKS.growth);
}

function guestCheckout() {
  return preview || !state.signedIn;
}

function fill(template, values) {
  return String(template || "").replace(/\{(\w+)\}/g, (_, key) => values[key] == null ? "" : String(values[key]));
}

function readStoredLang() {
  try {
    return localStorage.getItem("roleflow.public.lang") || localStorage.getItem("roleflow.lang") || "es";
  } catch (_error) {
    return "es";
  }
}

function writeLang(code) {
  language = normalizeLanguage(code);
  try {
    localStorage.setItem("roleflow.lang", language);
    localStorage.setItem("roleflow.public.lang", language);
  } catch (_error) { /* private mode */ }
}

function el(tag, attrs, children) {
  const node = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([key, value]) => {
    if (value == null || value === false) return;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else node.setAttribute(key, value === true ? "" : String(value));
  });
  (children || []).forEach((child) => node.append(child.nodeType ? child : document.createTextNode(String(child))));
  return node;
}

function copy() {
  return COPY[language];
}

function answers() {
  return state.answers || emptyAnswers(language);
}

function setAnswers(patch) {
  state.answers = { ...answers(), ...patch };
}

function langButtons() {
  const row = el("div", { class: "wizard-lang" });
  ["es", "en"].forEach((code) => {
    const button = el("button", { type: "button", text: code.toUpperCase(), "aria-pressed": language === code ? "true" : "false" });
    button.addEventListener("click", () => {
      writeLang(code);
      paint();
    });
    row.append(button);
  });
  return row;
}

function field(id, label, value, opts) {
  const options = opts || {};
  const input = options.area ? el("textarea", { id, rows: "3" }) : el("input", { id, type: options.type || "text" });
  input.value = value || "";
  if (options.placeholder) input.placeholder = options.placeholder;
  input.addEventListener("input", () => {
    const next = {};
    next[id] = input.value;
    if (id === "website") next.website = input.value;
    if (id === "instagram") next.instagram = input.value;
    setAnswers(next);
    paintPreview();
  });
  return el("label", { text: label }, [input]);
}

function chip(label, onRemove) {
  const node = el("span", { class: "wizard-chip on" }, [label]);
  const remove = el("button", { type: "button", text: "x", "aria-label": "remove" });
  remove.addEventListener("click", onRemove);
  node.append(remove);
  return node;
}

function paintLeft() {
  const text = copy();
  const step = state.step || 1;
  const data = answers();
  const left = el("section", { class: "wizard-left" });
  const top = el("div", { class: "wizard-topbar" });
  const back = el("button", { class: "wizard-back", type: "button", text: "<", "aria-label": text.back });
  if (step <= 1) back.disabled = true;
  back.addEventListener("click", () => {
    state.step = Math.max(1, step - 1);
    paint();
  });
  top.append(back, el("p", { class: "wizard-kicker", text: text.step_of.replace("{n}", String(step)) + " · " + text["step" + step + "_kicker"] }), langButtons());
  left.append(top);
  if (preview) left.append(el("p", { class: "wizard-note", text: text.preview }));
  else if (state.note) left.append(el("p", { class: "wizard-note", id: "onboarding-note", text: state.note }));
  const bar = el("div", { class: "wizard-progress", "aria-hidden": "true" });
  for (let i = 1; i <= WIZARD_STEPS; i += 1) bar.append(el("i", { class: i <= step ? "on" : "" }));
  left.append(bar);
  left.append(el("h1", { text: text["step" + step + "_title"] }));
  left.append(el("p", { class: "wizard-help", text: text["step" + step + "_body"] }));
  const form = el("form", { id: "realtor-onboarding-form", class: "wizard-form" });
  paintStep(form, data, text);
  form.addEventListener("submit", onSubmit);
  left.append(form);
  left.append(el("p", { class: "wizard-error", id: "form-error", role: "alert" }));
  if (step === 6) {
    const primary = el("button", { class: "wizard-primary", type: "submit", form: "realtor-onboarding-form" });
    primary.textContent = (guestCheckout() ? text.start_trial : text.save) + " ->";
    const secondary = el("a", { class: "wizard-secondary", href: "/pricing/", text: text.see_plans });
    left.append(primary, secondary);
  } else {
    const cta = el("button", { class: "wizard-primary", type: "submit", form: "realtor-onboarding-form" });
    cta.textContent = (step === 1 ? text.start : text.next) + " ->";
    left.append(cta);
  }
  return left;
}

function paintStep(form, data, text) {
  const step = state.step || 1;
  if (step === 1) {
    form.append(field("website", text.website, data.website, { placeholder: "https://tudominio.com" }));
    form.append(field("instagram", text.instagram, data.instagram ? "@" + String(data.instagram).replace(/^@/, "") : "", { placeholder: "@cuenta" }));
    const goals = el("div", { class: "wizard-pills" });
    GOAL_CLIENTS.forEach((value) => {
      const button = el("button", { type: "button", text: text["goal_clients_" + value], "aria-pressed": String(data.goal_clients) === value ? "true" : "false" });
      button.addEventListener("click", () => {
        setAnswers({ goal_clients: value });
        paint();
      });
      goals.append(button);
    });
    form.append(el("p", { class: "wizard-label", text: text.goal_clients }));
    form.append(goals);
    const windows = el("div", { class: "wizard-pills" });
    GOAL_WINDOWS.forEach((value) => {
      const button = el("button", { type: "button", text: text["goal_window_" + value], "aria-pressed": String(data.goal_window) === value ? "true" : "false" });
      button.addEventListener("click", () => {
        setAnswers({ goal_window: value });
        paint();
      });
      windows.append(button);
    });
    form.append(el("p", { class: "wizard-label", text: text.goal_window }));
    form.append(windows);
  }
  if (step === 2) {
    const country = el("select", { id: "country" });
    COUNTRY_OPTIONS.forEach(([code]) => {
      const option = el("option", { value: code, text: countryLabel(code, language) });
      if ((data.country || "US") === code) option.selected = true;
      country.append(option);
    });
    country.addEventListener("change", () => {
      setAnswers({ country: country.value });
      paintPreview();
    });
    form.append(el("label", { text: text.country }, [country]));
    const pills = el("div", { class: "wizard-pills" });
    const selected = uniqueTags(data.market_tags && data.market_tags.length ? data.market_tags : data.markets);
    MARKET_PILLS.forEach((name) => {
      const button = el("button", { type: "button", text: name, "aria-pressed": selected.includes(name) ? "true" : "false" });
      button.addEventListener("click", () => {
        const next = uniqueTags(selected.includes(name) ? selected.filter((item) => item !== name) : selected.concat(name));
        setAnswers({ market_tags: next, markets: next.join(", "), market: next.join(", ") });
        paint();
      });
      pills.append(button);
    });
    form.append(el("p", { class: "wizard-label", text: text.markets }));
    form.append(pills);
    const langs = el("div", { class: "wizard-pills" });
    [["es", text.lang_es], ["en", text.lang_en], ["bilingual", text.lang_bilingual]].forEach(([value, label]) => {
      const button = el("button", { type: "button", text: label, "aria-pressed": normalizePrimaryLanguage(data.primary_language) === value ? "true" : "false" });
      button.addEventListener("click", () => {
        setAnswers({ primary_language: value });
        paint();
      });
      langs.append(button);
    });
    form.append(el("p", { class: "wizard-label", text: text.primary_language }));
    form.append(langs);
  }
  if (step === 3) {
    const types = el("div", { class: "wizard-pills" });
    BUSINESS_TYPE_OPTIONS.forEach(([value]) => {
      const selected = data.role === "realtor" || data.role === "loan_officer" || data.role === "both" ? "business" : data.role;
      const button = el("button", { type: "button", text: text[value], "aria-pressed": selected === value ? "true" : "false" });
      button.addEventListener("click", () => {
        setAnswers({ role: value });
        paint();
      });
      types.append(button);
    });
    form.append(el("p", { class: "wizard-label", text: text.role }));
    form.append(types);
    form.append(field("offer", text.offer_label, data.offer, { area: true }));
    const chips = el("div", { class: "wizard-chips" });
    uniqueTags(data.audiences).forEach((name) => {
      chips.append(chip(name, () => {
        setAnswers({ audiences: uniqueTags(data.audiences).filter((item) => item !== name) });
        paint();
      }));
    });
    form.append(el("p", { class: "wizard-label", text: text.audience }));
    form.append(chips);
    const add = el("div", { class: "wizard-add" });
    const input = el("input", { id: "audience_input", type: "text", placeholder: text.add_audience });
    const button = el("button", { class: "wizard-chip", type: "button", text: text.add_audience });
    button.addEventListener("click", () => {
      const value = input.value.trim();
      if (!value) return;
      setAnswers({ audiences: uniqueTags((data.audiences || []).concat(value)) });
      paint();
    });
    add.append(input, button);
    form.append(add);
    form.append(field("booking_link", text.booking_link, data.booking_link, { type: "url", placeholder: "https://" }));
  }
  if (step === 4) {
    const chips = el("div", { class: "wizard-chips" });
    uniqueTags(data.competitors).forEach((name) => {
      chips.append(chip(name, () => {
        setAnswers({ competitors: uniqueTags(data.competitors).filter((item) => item !== name) });
        paint();
      }));
    });
    form.append(chips);
    const add = el("div", { class: "wizard-add" });
    const input = el("input", { id: "competitor_input", type: "text", placeholder: "dominio.com" });
    const button = el("button", { class: "wizard-chip", type: "button", text: text.add_competitor });
    button.addEventListener("click", () => {
      const value = input.value.trim();
      if (!value) return;
      setAnswers({ competitors: uniqueTags((data.competitors || []).concat(value)) });
      paint();
    });
    add.append(input, button);
    form.append(add);
  }
  if (step === 5) {
    const colors = el("div", { class: "wizard-colors" });
    colors.append(colorField("brand_primary", text.brand_primary, data.brand_primary));
    colors.append(colorField("brand_secondary", text.brand_secondary, data.brand_secondary));
    form.append(colors);
    const toneIndex = Math.max(0, TONE_STYLES.indexOf(data.tone_style || "direct"));
    const tone = el("div", { class: "wizard-tone" });
    const prev = el("button", { type: "button", text: "<" });
    const next = el("button", { type: "button", text: ">" });
    const label = el("strong", { text: text["tone_" + TONE_STYLES[toneIndex]] + "  " + (toneIndex + 1) + " / 4" });
    prev.addEventListener("click", () => {
      const nextIndex = (toneIndex + TONE_STYLES.length - 1) % TONE_STYLES.length;
      setAnswers({ tone_style: TONE_STYLES[nextIndex], brand_voice: text["tone_" + TONE_STYLES[nextIndex]] });
      paint();
    });
    next.addEventListener("click", () => {
      const nextIndex = (toneIndex + 1) % TONE_STYLES.length;
      setAnswers({ tone_style: TONE_STYLES[nextIndex], brand_voice: text["tone_" + TONE_STYLES[nextIndex]] });
      paint();
    });
    tone.append(prev, label, next);
    form.append(el("p", { class: "wizard-label", text: text.tone }));
    form.append(tone);
    form.append(el("p", { class: "wizard-label", text: text.plan_title }));
    const domain = websiteHost(data.website) || "dominio.com";
    const market = uniqueTags(data.market_tags).join(", ") || data.market || text.preview_empty;
    const booking = data.booking_link || "https://";
    [
      ["sdr", text.plan_sdr_title, text.plan_sdr_body + " " + booking, text.plan_sdr_why],
      ["reels", text.plan_reels_title, text.plan_reels_body.replace("selected market", market).replace("mercado elegido", market), text.plan_reels_why],
      ["geo", text.plan_geo_title, text.plan_geo_body.replace("your domain", domain).replace("tu dominio", domain), text.plan_geo_why]
    ].forEach(([id, title, body, why]) => {
      const card = el("article", { class: "plan-card" });
      card.append(el("h2", { text: title }));
      card.append(el("p", { text: body }));
      const details = el("details");
      details.append(el("summary", { text: text.see_why }), el("p", { text: why }));
      card.append(details);
      form.append(card);
    });
  }
  if (step === 6) {
    const plans = el("div", { class: "wizard-pills plan-toggle" });
    [["starter", text.plan_starter], ["growth", text.plan_growth]].forEach(([value, label]) => {
      const button = el("button", { type: "button", text: label, "aria-pressed": (data.selected_plan || "growth") === value ? "true" : "false" });
      button.addEventListener("click", () => {
        setAnswers({ selected_plan: value });
        paint();
      });
      plans.append(button);
    });
    form.append(plans);
    const domain = websiteHost(data.website) || "dominio.com";
    const handle = normalizeInstagram(data.instagram) || "cuenta";
    const price = (data.selected_plan || "growth") === "starter" ? "$797/mes" : "$997/mes";
    const timeline = el("ol", { class: "trial-timeline" });
    [
      ["check", text.timeline_today_title, fill(text.timeline_today_body, { domain, handle })],
      ["mail", text.timeline_remind_title, text.timeline_remind_body],
      ["card", text.timeline_day3_title, fill(text.timeline_day3_body, { price: language === "en" ? price.replace("/mes", "/mo") : price })]
    ].forEach(([icon, title, body]) => {
      const item = el("li");
      item.append(el("span", { class: "trial-icon " + icon, "aria-hidden": "true" }));
      const copyBlock = el("div");
      copyBlock.append(el("strong", { text: title }), el("p", { text: body }));
      item.append(copyBlock);
      timeline.append(item);
    });
    form.append(timeline);
    if (!guestCheckout()) {
      const connect = el("button", { class: "wizard-chip", type: "button", text: copy().connect });
      connect.addEventListener("click", () => startConnect(connect));
      form.append(connect);
    }
  }
}

function colorField(id, label, value) {
  const wrap = el("label", { text: label });
  const row = el("div", { class: "wizard-swatch" });
  const color = el("input", { type: "color", value: normalizeHex(value, "#7B4DFF") });
  const hex = el("input", { id, type: "text", value: normalizeHex(value, "#7B4DFF") });
  const sync = (next) => {
    const clean = normalizeHex(next, "#7B4DFF");
    color.value = clean;
    hex.value = clean;
    const patch = {};
    patch[id] = clean;
    setAnswers(patch);
    paintPreview();
  };
  color.addEventListener("input", () => sync(color.value));
  hex.addEventListener("input", () => sync(hex.value));
  row.append(color, hex);
  wrap.append(row);
  return wrap;
}

function paintPreview() {
  const mount = document.getElementById("workspace-preview");
  if (!mount) return;
  mount.replaceChildren(previewForStep());
}

function previewForStep() {
  const text = copy();
  const data = answers();
  const step = state.step || 1;
  const stage = el("div", { class: "preview-stage", id: "workspace-preview-inner" });
  if (step === 1) {
    const browser = el("div", { class: "browser-card" });
    const dots = el("div", { class: "browser-bar" });
    dots.append(el("i"), el("i"), el("i"));
    browser.append(dots);
    browser.append(el("div", { class: "browser-url", text: normalizeWebsite(data.website) || data.website || "https://" }));
    browser.append(el("p", { class: "mute", text: websiteHost(data.website) || text.preview_empty }));
    const ig = el("div", { class: "ig-card" });
    ig.append(el("p", { class: "mute", text: "Instagram" }));
    ig.append(el("p", { class: "ig-handle", text: data.instagram ? "@" + normalizeInstagram(data.instagram) : "@cuenta" }));
    ig.append(el("span", { class: "badge", text: text.badge }));
    const goal = el("div", { class: "ig-card" });
    goal.append(el("p", { class: "mute", text: text.goal_preview }));
    goal.append(el("p", { class: "ig-handle", text: text["goal_clients_" + (data.goal_clients || "3")] + " · " + text["goal_window_" + (data.goal_window || "90")] }));
    stage.append(browser, ig, goal);
  }
  if (step === 2) {
    const card = el("div", { class: "map-card" });
    card.append(usMap(uniqueTags(data.market_tags)));
    const lang = data.primary_language === "en" ? text.lang_en : data.primary_language === "bilingual" ? text.lang_bilingual : text.lang_es;
    card.append(el("div", { class: "map-pill", text: countryLabel(data.country || "US", language) + " · " + lang }));
    stage.append(card);
  }
  if (step === 3) {
    const card = el("div", { class: "flow-card" });
    const flow = el("div", { class: "flow" });
    flow.append(el("div", { class: "flow-node", text: text.flow_left }));
    flow.append(el("div", { class: "flow-arrow", text: "->" }));
    flow.append(el("div", { class: "flow-node", text: text.flow_mid }));
    flow.append(el("div", { class: "flow-arrow", text: "->" }));
    flow.append(el("div", { class: "flow-node", text: text.flow_right }));
    card.append(flow);
    stage.append(card);
  }
  if (step === 4) {
    const card = el("div", { class: "radar-card" });
    const radar = el("div", { class: "radar" });
    radar.append(el("div", { class: "ring" }), el("div", { class: "ring mid" }), el("div", { class: "ring in" }));
    radar.append(el("div", { class: "you", text: text.radar_you }));
    uniqueTags(data.competitors).slice(0, 6).forEach((name, index, list) => {
      const angle = (Math.PI * 2 * index) / Math.max(list.length, 1) - Math.PI / 2;
      const sat = el("div", { class: "sat", text: name });
      sat.style.left = 50 + Math.cos(angle) * 42 + "%";
      sat.style.top = 50 + Math.sin(angle) * 42 + "%";
      radar.append(sat);
    });
    card.append(radar);
    stage.append(card);
  }
  if (step === 5) {
    const primary = normalizeHex(data.brand_primary, "#7B4DFF");
    const secondary = normalizeHex(data.brand_secondary, "#FF8A3D");
    const card = el("div", { class: "brand-card" });
    const cover = el("div", { class: "cover" });
    cover.style.background = "linear-gradient(135deg," + primary + "," + secondary + ")";
    cover.append(el("p", { text: websiteHost(data.website) || "Roleflow" }));
    cover.append(el("p", { text: text["tone_" + (data.tone_style || "direct")] }));
    const dm = el("div", { class: "dm" });
    dm.style.borderColor = primary;
    dm.append(el("p", { text: (data.instagram ? "@" + normalizeInstagram(data.instagram) : "@cuenta") + " · " + text["tone_" + (data.tone_style || "direct")] }));
    card.append(cover, dm);
    stage.append(card);
  }
  if (step === 6) {
    const domain = websiteHost(data.website) || "dominio.com";
    const handle = normalizeInstagram(data.instagram) || "cuenta";
    const market = uniqueTags(data.market_tags).join(", ") || data.market || (language === "en" ? "your market" : "tu mercado");
    const search = el("div", { class: "search-card" });
    search.append(el("p", { class: "badge", text: text.activate_eyebrow }));
    search.append(el("h2", { text: fill(text.activate_title, { domain, handle }) }));
    search.append(el("p", { class: "illustrative", text: text.illustrative }));
    search.append(el("p", { class: "mute", text: fill(text.sample_query, { market }) }));
    search.append(el("p", { text: fill(text.sample_result, { domain }) }));
    const card = el("div", { class: "summary-card" });
    card.append(el("p", { class: "check", text: "✓ " + text.summary_ready.replace("{domain}", domain) }));
    const list = el("ul");
    const rows = [
      [text.summary_market, uniqueTags(data.market_tags).join(", ") + " · " + (data.primary_language === "en" ? text.lang_en : data.primary_language === "bilingual" ? text.lang_bilingual : text.lang_es)],
      [text.summary_audience, uniqueTags(data.audiences).join(", ") || text.preview_empty],
      [text.summary_competitors, String(uniqueTags(data.competitors).length)],
      [text.summary_colors, normalizeHex(data.brand_primary, "#7B4DFF") + " / " + normalizeHex(data.brand_secondary, "#FF8A3D")]
    ];
    rows.forEach(([label, value]) => {
      const item = el("li");
      item.append(el("span", { text: label }), el("strong", { text: value }));
      list.append(item);
    });
    card.append(list);
    stage.append(search, card);
  }
  return stage;
}

function usMap(selected) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 320 180");
  const dots = [];
  for (let y = 18; y <= 160; y += 12) {
    for (let x = 18; x <= 300; x += 12) {
      const inLand = x > 28 && x < 292 && y > 28 && y < 150 && !(x < 70 && y > 120) && !(x > 250 && y < 50);
      if (inLand) dots.push([x, y]);
    }
  }
  dots.forEach(([x, y]) => {
    const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    circle.setAttribute("cx", String(x));
    circle.setAttribute("cy", String(y));
    circle.setAttribute("r", "2.1");
    const hot = selected.some((name) => highlightDot(name, x, y));
    circle.setAttribute("fill", hot ? "#E8B04A" : "rgba(154,166,198,.45)");
    svg.append(circle);
  });
  return svg;
}

function highlightDot(name, x, y) {
  const key = String(name || "").toLowerCase();
  if (key === "california" || key === "los angeles") return x < 90 && y > 70;
  if (key === "arizona") return x < 110 && y > 90;
  if (key === "texas" || key === "houston") return x > 120 && x < 180 && y > 100;
  if (key === "florida" || key === "miami") return x > 230 && y > 110;
  if (key === "chicago") return x > 170 && x < 220 && y < 80;
  if (key === "new york") return x > 240 && y < 80;
  return false;
}

function paint() {
  const text = copy();
  document.documentElement.lang = language;
  root.replaceChildren();
  if (!state.ready) {
    root.append(el("p", { class: "mute", text: state.note || text.body }));
    return;
  }
  const app = el("div", { class: "wizard-app" });
  const right = el("aside", { class: "wizard-right", id: "workspace-preview" });
  app.append(paintLeft(), right);
  root.append(app);
  paintPreview();
}

async function startConnect(button) {
  const text = copy();
  if (preview) {
    state.note = text.preview;
    paint();
    return;
  }
  button.disabled = true;
  const supabase = getSupabase();
  const invoked = await supabase.functions.invoke("ig-connect-start", { body: { business_id: state.businessId } });
  const authUrl = invoked.data && invoked.data.authUrl;
  if (authUrl && String(authUrl).startsWith("https://")) {
    location.assign(authUrl);
    return;
  }
  button.disabled = false;
  const errorEl = document.getElementById("form-error");
  if (errorEl) errorEl.textContent = (invoked.data && invoked.data.error) || text.error;
}

async function onSubmit(event) {
  event.preventDefault();
  const text = copy();
  const data = answers();
  if (document.getElementById("website")) data.website = document.getElementById("website").value;
  if (document.getElementById("instagram")) data.instagram = document.getElementById("instagram").value;
  if (document.getElementById("offer")) data.offer = document.getElementById("offer").value;
  if (document.getElementById("booking_link")) data.booking_link = document.getElementById("booking_link").value;
  data.website = normalizeWebsite(data.website) || data.website;
  data.instagram = normalizeInstagram(data.instagram) || data.instagram;
  setAnswers(data);
  const errorEl = document.getElementById("form-error");
  const step = state.step || 1;
  if (step < 6) {
    const checked = validateStep(step, answers());
    if (!checked.ok) {
      if (errorEl) errorEl.textContent = text.error;
      return;
    }
    state.step = step + 1;
    paint();
    return;
  }
  const checked = validateOnboarding(answers());
  if (!checked.ok) {
    if (errorEl) errorEl.textContent = text.error;
    return;
  }
  if (guestCheckout()) {
    try { sessionStorage.setItem("roleflow.onboarding.draft", JSON.stringify(checked.answers)); } catch (_error) { /* private mode */ }
    location.assign(paymentLink(checked.answers.selected_plan));
    return;
  }
  const supabase = getSupabase();
  const saved = await supabase.rpc("realtor_save_onboarding", { p_business: state.businessId, p_answers: checked.answers });
  if (saved.error) {
    if (errorEl) errorEl.textContent = saved.error.message || text.error;
    return;
  }
  location.replace("/account/acquisition/?business=" + encodeURIComponent(state.businessId));
}

async function findWorkspace(supabase, userId) {
  const listed = await supabase.from("acq_workspaces").select("id, name, product_module, owner_id").eq("owner_id", userId).eq("product_module", "realtor_lo").order("created_at", { ascending: true });
  if (listed.error) return null;
  return (listed.data && listed.data[0]) || null;
}

async function boot() {
  const text = copy();
  writeLang(language);
  if (preview) {
    state = { ready: true, preview: true, signedIn: false, businessId: "preview", answers: previewAnswers(language), step: 1, note: text.preview };
    paint();
    return;
  }
  if (!isConfigured()) {
    state = { ready: true, signedIn: false, note: text.preview, answers: previewAnswers(language), step: 1 };
    paint();
    return;
  }
  const supabase = getSupabase();
  const resolved = await resolveSession(supabase, location.href);
  const user = resolved.session && resolved.session.user;
  if (!user) {
    let draft = emptyAnswers(language);
    try {
      const stored = sessionStorage.getItem("roleflow.onboarding.draft");
      if (stored) draft = { ...draft, ...JSON.parse(stored) };
    } catch (_error) { /* private mode */ }
    state = { ready: true, signedIn: false, businessId: "", answers: draft.website ? draft : emptyAnswers(language), step: 1, note: "" };
    paint();
    return;
  }
  state = { ready: false, note: params.get("checkout") === "success" ? text.waiting : text.body, answers: emptyAnswers(language), step: 1 };
  paint();
  let workspace = await findWorkspace(supabase, user.id);
  if (!workspace && params.get("checkout") === "success") {
    for (let attempt = 0; attempt < 8 && !workspace; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 750));
      workspace = await findWorkspace(supabase, user.id);
    }
  }
  if (!workspace) {
    state.note = text.checkout;
    paint();
    const retry = el("p", { class: "wizard-note" });
    retry.append(el("a", { href: "/pricing/", text: language === "es" ? "Ver precios" : "See pricing" }));
    root.append(retry);
    return;
  }
  const existing = await supabase.from("acq_realtor_onboarding").select("*").eq("business_id", workspace.id).maybeSingle();
  const loaded = existing.data ? { ...emptyAnswers(language), ...existing.data, markets: existing.data.market || "", market_tags: uniqueTags(existing.data.market) } : emptyAnswers(language);
  if (existing.data && existing.data.language) writeLang(existing.data.language);
  state = {
    ready: true,
    signedIn: true,
    businessId: workspace.id,
    answers: loaded,
    step: 1,
    note: existing.data && existing.data.completed_at ? COPY[language].saved : ""
  };
  paint();
}

boot();
