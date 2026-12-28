// Public reader for hosted GEO pages. Uses the publishable key and the
// geo_public_page / geo_public_sitemap RPCs. The service role is not required.

const PUBLIC_URL = "https://xrsipofgofvjiskmsgij.supabase.co";
const PUBLIC_KEY = "sb_publishable_cpD_4fx1gwQBvUNQfgVlwg_LuAiCb1Y";

export function geoEnv(env = process.env) {
  return {
    url: String(env.SUPABASE_URL || PUBLIC_URL).replace(/\/$/, ""),
    key: String(env.SUPABASE_ANON_KEY || env.SUPABASE_PUBLISHABLE_KEY || PUBLIC_KEY)
  };
}

export async function rpc(name, body, env = process.env) {
  const cfg = geoEnv(env);
  const response = await fetch(cfg.url + "/rest/v1/rpc/" + name, {
    method: "POST",
    headers: {
      apikey: cfg.key,
      Authorization: "Bearer " + cfg.key,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body || {})
  });
  if (!response.ok) return { error: true, data: null };
  const data = await response.json().catch(() => null);
  return { error: false, data };
}

export function leadEndpoint(env = process.env) {
  return geoEnv(env).url + "/functions/v1/geo-lead";
}
