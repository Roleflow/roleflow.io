// Quarter-hour tick for Realtor/LO Trial Reels. pg_cron sends the acquisition
// cron secret. verify_jwt stays off.

import { adminClient, json, loadGatewayConfig } from "../_shared/gateway-http.js";
import { tickWorkspace } from "../_shared/realtor-reels-pipeline.js";

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { ok: false, error: "POST required." });
  const admin = adminClient();
  const secret = await admin.rpc("acq_read_cron_secret");
  const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!secret.data || bearer !== secret.data) return json(401, { ok: false, error: "Unauthorized." });
  const config = await loadGatewayConfig(admin);
  const listed = await admin.from("acq_workspaces").select("id").eq("product_module", "realtor_lo").limit(50);
  const rows = listed.data || [];
  let ran = 0;
  for (const row of rows) {
    try {
      await tickWorkspace(admin, row.id, {
        apiKey: config.apiKey,
        fetchImpl: fetch,
        env: {
          REALTOR_REEL_SCRAPER_URL: Deno.env.get("REALTOR_REEL_SCRAPER_URL") || ""
        }
      });
      ran += 1;
    } catch (_error) {
      await admin.from("realtor_reel_pipeline").update({
        last_error: "tick failed",
        updated_at: new Date().toISOString()
      }).eq("business_id", row.id);
    }
  }
  return json(200, { ok: true, ran });
});
