// Weekly Top-5 county AI visibility check. verify_jwt is false.
// pg_cron sends the acquisition cron secret. A signed-in editor may also
// POST { business_id } with a user JWT to run the current week.
// Missing keys are recorded per model; the run does not fail the workspace.

import { createClient } from "npm:@supabase/supabase-js@2.117.3";
import { adminClient, json } from "../_shared/gateway-http.js";
import { visibilitySettingsFrom } from "../../../geo/geo-defaults.js";
import { month3WebsiteOption, websiteSourcedClosedSales } from "../../../geo/geo-leads.js";
import { defaultCountyPrompts, budgetDecision, month3Status, weeklyPass } from "../../../geo/geo-visibility.js";
import { runModelPrompt } from "../../../geo/geo-visibility-providers.js";

const MODELS = ["openai", "gemini", "anthropic"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return json(200, { ok: true });
  if (req.method !== "POST") return json(405, { ok: false, error: "Use POST." });

  const admin = adminClient();
  const auth = await authorize(req, admin);
  if (!auth.ok) return json(401, { ok: false, error: "Unauthorized." });

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch (_error) { body = {}; }

  const weekStart = mondayUtc(new Date());
  const businesses = auth.businessId
    ? [{ id: auth.businessId }]
    : await listBusinesses(admin, body);

  const summaries = [];
  for (const business of businesses) {
    try {
      summaries.push(await runBusiness(admin, business.id, weekStart));
    } catch (error) {
      summaries.push({
        business_id: business.id,
        ok: false,
        status: "error",
        error: String(error && (error as Error).message ? (error as Error).message : "The visibility check could not finish.")
      });
    }
  }
  return json(200, { ok: true, week_start: weekStart, runs: summaries });
});

async function authorize(req: Request, admin: ReturnType<typeof adminClient>) {
  const secret = await admin.rpc("acq_read_cron_secret");
  const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (secret.data && bearer && bearer === secret.data) return { ok: true, businessId: "" };

  const userClient = createClient(Deno.env.get("SUPABASE_URL") || "", Deno.env.get("SUPABASE_ANON_KEY") || "", {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const user = await userClient.auth.getUser();
  if (user.error || !user.data.user) return { ok: false, businessId: "" };
  let body: Record<string, unknown> = {};
  try { body = await req.clone().json(); } catch (_error) { body = {}; }
  const businessId = String(body.business_id || "");
  if (!businessId) return { ok: false, businessId: "" };
  const access = await userClient.rpc("acq_can_edit", { p_workspace: businessId });
  if (access.data !== true) return { ok: false, businessId: "" };
  return { ok: true, businessId };
}

async function listBusinesses(admin: ReturnType<typeof adminClient>, body: Record<string, unknown>) {
  if (body.business_id) return [{ id: String(body.business_id) }];
  const settings = await admin.from("ai_visibility_settings").select("business_id");
  if (!settings.error && settings.data && settings.data.length) {
    return settings.data.map((row: { business_id: string }) => ({ id: row.business_id }));
  }
  const pages = await admin.from("geo_pages").select("business_id").eq("published", true);
  const ids = [...new Set((pages.data || []).map((row: { business_id: string }) => row.business_id))];
  return ids.map((id) => ({ id }));
}

async function runBusiness(admin: ReturnType<typeof adminClient>, businessId: string, weekStart: string) {
  const settingsRow = await admin.from("ai_visibility_settings").select("*").eq("business_id", businessId).maybeSingle();
  const page = await admin.from("geo_pages").select("*").eq("business_id", businessId).order("updated_at", { ascending: false }).limit(1).maybeSingle();
  const success = await admin.from("realtor_lo_success").select("role, business_type_other, full_name, target_city, target_county, nmls_number").eq("business_id", businessId).maybeSingle();
  const settings = visibilitySettingsFrom(settingsRow.data || {});
  const businessType = (settingsRow.data && settingsRow.data.business_type)
    || (page.data && page.data.business_type)
    || (success.data && success.data.role)
    || (settingsRow.data && settingsRow.data.role)
    || (page.data && page.data.role)
    || "business";
  const profile = {
    display_name: (settingsRow.data && settingsRow.data.client_name) || (page.data && page.data.display_name) || (success.data && success.data.full_name) || "",
    city: (settingsRow.data && settingsRow.data.city) || (page.data && page.data.city) || (success.data && success.data.target_city) || "",
    county: (settingsRow.data && settingsRow.data.county) || (page.data && page.data.county) || (success.data && success.data.target_county) || "",
    state: (settingsRow.data && settingsRow.data.state) || (page.data && page.data.state) || "",
    role: (settingsRow.data && settingsRow.data.role) || (page.data && page.data.role) || "business",
    business_type: businessType,
    business_type_other: (success.data && success.data.business_type_other) || ""
  };

  const templates = await admin.from("ai_visibility_prompt_templates").select("prompt, lang, sort_order").eq("enabled", true).or("business_id.eq." + businessId + ",business_id.is.null").order("sort_order");
  const prompts = (templates.data && templates.data.length)
    ? templates.data.slice(0, settings.promptCount)
    : defaultCountyPrompts(profile, settings.promptCount);

  const planned = prompts.length * MODELS.length;
  const spent = await monthSpend(admin, businessId);
  const budget = budgetDecision(settings, planned, spent);
  const env = {
    OPENAI_API_KEY: Deno.env.get("OPENAI_API_KEY") || "",
    GEMINI_API_KEY: Deno.env.get("GEMINI_API_KEY") || "",
    GOOGLE_API_KEY: Deno.env.get("GOOGLE_API_KEY") || "",
    ANTHROPIC_API_KEY: Deno.env.get("ANTHROPIC_API_KEY") || "",
    OPENAI_VISIBILITY_MODEL: Deno.env.get("OPENAI_VISIBILITY_MODEL") || "",
    GEMINI_VISIBILITY_MODEL: Deno.env.get("GEMINI_VISIBILITY_MODEL") || "",
    ANTHROPIC_VISIBILITY_MODEL: Deno.env.get("ANTHROPIC_VISIBILITY_MODEL") || ""
  };

  const runUpsert = await admin.from("ai_visibility_runs").upsert({
    business_id: businessId,
    week_start: weekStart,
    status: budget.ok ? "running" : "budget_capped",
    prompt_count: prompts.length,
    planned_calls: planned,
    estimated_usd: budget.estimate_usd,
    started_at: new Date().toISOString(),
    error: budget.ok ? "" : budget.reason
  }, { onConflict: "business_id,week_start" }).select("id").maybeSingle();

  if (runUpsert.error || !runUpsert.data) {
    return { business_id: businessId, ok: false, error: "Could not start the weekly run." };
  }
  const runId = runUpsert.data.id;
  await admin.from("ai_visibility_results").delete().eq("run_id", runId);

  const results = [];
  if (!budget.ok) {
    for (const prompt of prompts) {
      for (const model of MODELS) {
        results.push({
          run_id: runId,
          business_id: businessId,
          model,
          prompt: prompt.prompt,
          lang: prompt.lang || "en",
          status: "budget_capped",
          mentioned: false,
          in_top_n: false,
          error: "The weekly API budget cap stopped this check."
        });
      }
    }
  } else {
    let completed = 0;
    for (const prompt of prompts) {
      for (const model of MODELS) {
        let row;
        try {
          row = await runModelPrompt(model, prompt.prompt, profile.display_name, settings.topN, env);
        } catch (_error) {
          row = {
            status: "error",
            mentioned: false,
            in_top_n: false,
            rank: null,
            top_names: [],
            answer_excerpt: "",
            grounding: "",
            error: "The model did not return a usable answer."
          };
        }
        results.push({
          run_id: runId,
          business_id: businessId,
          model,
          prompt: prompt.prompt,
          lang: prompt.lang || "en",
          status: row.status,
          mentioned: row.mentioned,
          in_top_n: row.in_top_n,
          rank: row.rank,
          top_names: row.top_names || [],
          answer_excerpt: row.answer_excerpt || "",
          grounding: row.grounding || "",
          error: row.error || ""
        });
        if (row.status === "ok") completed += 1;
      }
    }
    await admin.from("ai_visibility_runs").update({ completed_calls: completed }).eq("id", runId);
  }

  if (results.length) await admin.from("ai_visibility_results").insert(results);

  const scored = weeklyPass(results, settings);
  const history = await admin.from("ai_visibility_weekly_scores").select("week_start, passed").eq("business_id", businessId).order("week_start");
  const first = (settingsRow.data && settingsRow.data.started_at) || (history.data && history.data[0] && history.data[0].week_start) || weekStart;
  const month3 = month3Status(first, [...(history.data || []), { passed: scored.passed }], settings);
  const deals = await admin.from("acq_deals").select("id, contact_id, amount_cents, lead_source").eq("agent_id", businessId);
  const contacts = await admin.from("acq_contacts").select("id, lead_source").eq("business_id", businessId);
  const sales = websiteSourcedClosedSales(deals.data || [], contacts.data || []);
  const option = month3WebsiteOption(first, new Date().toISOString(), sales);

  await admin.from("ai_visibility_weekly_scores").upsert({
    business_id: businessId,
    run_id: runId,
    week_start: weekStart,
    passed: scored.passed,
    models_with_top_hit: scored.models_with_top_hit,
    models_available: scored.models_available,
    min_models_for_pass: scored.min_models_for_pass,
    top_n: scored.top_n,
    pass_definition: scored.pass_definition,
    by_model: scored.by_model,
    month_index: option.month_index,
    month3_ready: month3.month3_ready,
    month3_status: month3.banner,
    website_deal_count: sales.deal_count,
    website_volume_cents: sales.volume_cents
  }, { onConflict: "business_id,week_start" });

  const status = !budget.ok ? "budget_capped" : results.some((row) => row.status === "ok") ? (results.some((row) => row.status !== "ok") ? "partial" : "completed") : "error";
  await admin.from("ai_visibility_runs").update({
    status,
    finished_at: new Date().toISOString(),
    error: status === "error" ? "No model returned a usable answer." : (budget.ok ? "" : budget.reason)
  }).eq("id", runId);

  if (!settingsRow.data) {
    await admin.from("ai_visibility_settings").upsert({
      business_id: businessId,
      client_name: profile.display_name,
      city: profile.city,
      county: profile.county,
      role: profile.role === "realtor" || profile.role === "loan_officer" || profile.role === "both" || profile.role === "coaching" || profile.role === "agency" || profile.role === "consulting" || profile.role === "local_service" || profile.role === "info_product" ? profile.role : "business",
      business_type: profile.business_type,
      state: profile.state,
      started_at: new Date().toISOString()
    });
  }

  return { business_id: businessId, ok: true, status, passed: scored.passed, week_start: weekStart };
}

async function monthSpend(admin: ReturnType<typeof adminClient>, businessId: string) {
  const start = new Date();
  start.setUTCDate(1);
  const runs = await admin.from("ai_visibility_runs").select("estimated_usd").eq("business_id", businessId).gte("week_start", start.toISOString().slice(0, 10));
  return (runs.data || []).reduce((sum: number, row: { estimated_usd: number }) => sum + Number(row.estimated_usd || 0), 0);
}

function mondayUtc(date: Date) {
  const copy = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = copy.getUTCDay() || 7;
  copy.setUTCDate(copy.getUTCDate() - day + 1);
  return copy.toISOString().slice(0, 10);
}
