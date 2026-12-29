import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.3/+esm";
import { postLoginDestination } from "./landing.js";
import { authReturnUrl, safeNext } from "./return-url.js";

export { authReturnUrl, safeNext };

export function supabaseConfig() {
  const cfg = globalThis.ROLEFLOW_SUPABASE || {};
  return {
    url: String(cfg.SUPABASE_URL || "").trim(),
    key: String(cfg.SUPABASE_ANON_KEY || "").trim()
  };
}

export function isConfigured() {
  const { url, key } = supabaseConfig();
  return url.startsWith("https://") && !url.includes("YOUR_PROJECT") && key.length > 20 && !key.includes("YOUR_ANON");
}

export function getSupabase() {
  if (!isConfigured()) return null;
  if (!globalThis.__roleflowSupabase) {
    const { url, key } = supabaseConfig();
    globalThis.__roleflowSupabase = createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "implicit"
      }
    });
  }
  return globalThis.__roleflowSupabase;
}

export async function destinationAfterLogin(supabase, next) {
  let target = safeNext(next);
  const businesses = postLoginDestination(target);
  if (businesses) return businesses;
  const home = target === "/account/" || target === "/account" || target === "/admin/" || target === "/admin" || target.startsWith("/admin/") || target.startsWith("/admin#");
  if (!home || !supabase) return target;
  const { data } = await supabase.auth.getUser();
  const id = data.user?.id;
  if (!id) return target;
  const admin = await supabase.from("admins").select("user_id").eq("user_id", id).maybeSingle();
  if (target === "/admin/office" || target.startsWith("/admin/office/") || target.startsWith("/admin/office?")) {
    const hash = target.includes("#") ? target.slice(target.indexOf("#")) : "";
    target = "/admin/hq/" + hash;
  }
  if (admin.data && (target === "/admin/hq" || target.startsWith("/admin/hq/") || target.startsWith("/admin/hq?"))) return target;
  if (admin.data && (target === "/admin" || target === "/admin/" || target.startsWith("/admin/") || target.startsWith("/admin#") || target.startsWith("/admin?"))) return target;
  if (admin.data) return "/admin/";
  if (target === "/account/" || target === "/account" || target === "/account/acquisition" || target === "/account/acquisition/") {
    return "/account/acquisition/";
  }
  return target;
}

export function originPath(path) {
  return authReturnUrl(path, undefined, typeof window !== "undefined" ? window.location.href : "");
}

export async function logout() {
  const supabase = getSupabase();
  if (supabase) await supabase.auth.signOut();
  window.location.replace("/");
}

export function signupErrorMessage(error) {
  const raw = [error && error.message, error && error.msg, error && error.error_description, error && error.details, error && error.code]
    .filter(Boolean)
    .join(" ");
  if (/by invitation/i.test(raw) || /invalid access code/i.test(raw) || /database error saving new user/i.test(raw)) {
    return "The account could not be created. Sign-up needs a valid team link or invite.";
  }
  return (error && error.message) || "Could not create the account.";
}
