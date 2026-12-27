// Keeps the inbox webhook listening to every connected Instagram account.
// When a business connects an account, its id is appended to the account list of
// each existing webhook that points at our inbound function. A profile-scoped
// webhook also gains that business's profile id. It never sends the url, events
// or secret back.
//
// Zernio rejects the whole update when any id on the list no longer exists
// (account id changes when a reconnect creates a new account, which is what a
// move between Meta accounts does). The previous list is left untouched, so the
// new account never receives messages and the setter stays silent. On that
// rejection the stale ids are dropped and the update is tried once more.

import { API_BASE } from "./ig-gateway.js";

export const SCOPE_EXCEPTION_KIND = "instagram_webhook";
export const SCOPE_EXCEPTION_COPY = "Instagram connected, but new messages may not reach the setter yet. Nothing was sent. Ask support to finish the connection.";

function normalizeUrl(url) {
  return String(url || "").trim().replace(/\/+$/, "").toLowerCase();
}

export function inboundWebhookUrl(supabaseUrl) {
  const base = String(supabaseUrl || "").trim().replace(/\/+$/, "");
  return base ? base + "/functions/v1/zernio-webhook" : "";
}

export function hookId(hook) {
  return String((hook && (hook._id || hook.id || hook.webhookId)) || "");
}

export function matchingHooks(list, functionUrl) {
  const target = normalizeUrl(functionUrl);
  if (!target) return [];
  return (Array.isArray(list) ? list : []).filter((hook) => hook && normalizeUrl(hook.url) === target && hookId(hook));
}

function listedIds(values) {
  return Array.isArray(values) ? values.map(String).filter(Boolean) : [];
}

// null when nothing has to change. An unscoped webhook already hears every account.
export function scopePatch(hook, accountId) {
  const id = String(accountId || "").trim();
  if (!hook || !id) return null;
  const accounts = listedIds(hook.accountIds);
  if (!accounts.length) return null;
  if (accounts.includes(id)) return null;
  return { webhookId: hookId(hook), accountIds: [...accounts, id] };
}

export function profilePatch(hook, profileId) {
  const id = String(profileId || "").trim();
  if (!hook || !id) return null;
  const profiles = listedIds(hook.profileIds);
  if (!profiles.length) return null;
  if (profiles.includes(id)) return null;
  return { webhookId: hookId(hook), profileIds: [...profiles, id] };
}

// One update for whichever allowlist is missing this connection.
export function scopeUpdate(hook, accountId, profileId) {
  const account = scopePatch(hook, accountId);
  const profile = profilePatch(hook, profileId);
  if (!account && !profile) return null;
  return {
    webhookId: hookId(hook),
    ...(account ? { accountIds: account.accountIds } : {}),
    ...(profile ? { profileIds: profile.profileIds } : {})
  };
}

// A webhook filtered by profile still drops the account until that profile is listed.
export function profileScoped(hook) {
  return Boolean(hook && Array.isArray(hook.profileIds) && hook.profileIds.length);
}

export function profileBlocks(hook, profileId) {
  if (!profileScoped(hook)) return false;
  const id = String(profileId || "").trim();
  if (!id) return true;
  return !listedIds(hook.profileIds).includes(id);
}

export function missingIdCode(payload) {
  const body = payload && typeof payload === "object" ? payload : {};
  const nested = body.error && typeof body.error === "object" ? body.error : {};
  return String(body.code || nested.code || "").toLowerCase();
}

export function idsFromList(payload, key) {
  const body = payload && typeof payload === "object" ? payload : {};
  const rows = Array.isArray(body[key]) ? body[key] : Array.isArray(body.data) ? body.data : [];
  return rows.map((row) => String((row && (row._id || row.id || row.accountId || row.profileId)) || "")).filter(Boolean);
}

// Keep ids the provider still has, and always keep the id we are adding.
export function withoutStaleIds(existing, live, required) {
  const known = new Set((live || []).map(String));
  const next = [];
  (existing || []).forEach((id) => {
    const value = String(id || "");
    if (value && known.has(value) && !next.includes(value)) next.push(value);
  });
  const add = String(required || "").trim();
  if (add && !next.includes(add)) next.push(add);
  return next;
}

async function call(fetchImpl, apiKey, method, path, body) {
  const response = await fetchImpl(API_BASE + path, {
    method,
    headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const payload = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, payload };
}

async function listIds(fetchImpl, apiKey, kind) {
  const key = kind === "profiles" ? "profiles" : "accounts";
  const ids = [];
  let cursor = "";
  for (let page = 0; page < 5; page += 1) {
    const path = "/" + key + "?limit=100" + (cursor ? "&cursor=" + encodeURIComponent(cursor) : "");
    const listed = await call(fetchImpl, apiKey, "GET", path);
    if (!listed.ok) return null;
    ids.push(...idsFromList(listed.payload, key));
    const next = listed.payload && listed.payload.pagination && listed.payload.pagination.nextCursor;
    cursor = next ? String(next) : "";
    if (!cursor) break;
  }
  return ids;
}

async function cleanPatch(fetchImpl, apiKey, patch, result) {
  const code = missingIdCode(result.payload);
  if (code !== "account_not_found" && code !== "profile_not_found") return null;
  const next = { webhookId: patch.webhookId };
  if (patch.accountIds) {
    if (code === "profile_not_found") next.accountIds = patch.accountIds;
    else {
      const live = await listIds(fetchImpl, apiKey, "accounts");
      if (!live || !live.length) return null;
      next.accountIds = withoutStaleIds(patch.accountIds, live, patch.accountIds[patch.accountIds.length - 1]);
    }
  }
  if (patch.profileIds) {
    if (code === "account_not_found") next.profileIds = patch.profileIds;
    else {
      const live = await listIds(fetchImpl, apiKey, "profiles");
      if (!live || !live.length) return null;
      next.profileIds = withoutStaleIds(patch.profileIds, live, patch.profileIds[patch.profileIds.length - 1]);
    }
  }
  return next;
}

export async function ensureWebhookScope({ apiKey, accountId, profileId, functionUrl, fetchImpl }) {
  const fetchFn = fetchImpl || fetch;
  const id = String(accountId || "").trim();
  const profile = String(profileId || "").trim();
  if (!apiKey || !id || !functionUrl) return { ok: false, reason: "not_configured", changed: [] };
  try {
    const listed = await call(fetchFn, apiKey, "GET", "/webhooks/settings");
    if (!listed.ok) return { ok: false, reason: "list_failed", changed: [] };
    const hooks = matchingHooks(listed.payload && listed.payload.webhooks, functionUrl);
    if (!hooks.length) return { ok: false, reason: "no_webhook", changed: [] };
    const changed = [];
    for (const hook of hooks) {
      const patch = scopeUpdate(hook, id, profile);
      if (!patch) continue;
      let updated = await call(fetchFn, apiKey, "PUT", "/webhooks/settings", patch);
      if (!updated.ok && (missingIdCode(updated.payload) === "account_not_found" || missingIdCode(updated.payload) === "profile_not_found")) {
        const cleaned = await cleanPatch(fetchFn, apiKey, patch, updated);
        updated = cleaned ? await call(fetchFn, apiKey, "PUT", "/webhooks/settings", cleaned) : updated;
      }
      if (!updated.ok) return { ok: false, reason: "update_failed", changed };
      changed.push(patch.webhookId);
    }
    let current = hooks;
    if (changed.length) {
      const again = await call(fetchFn, apiKey, "GET", "/webhooks/settings");
      current = matchingHooks(again.payload && again.payload.webhooks, functionUrl);
      const missing = current.some((hook) => scopeUpdate(hook, id, profile));
      if (!again.ok || missing) return { ok: false, reason: "not_confirmed", changed };
    }
    if (current.some((hook) => profileBlocks(hook, profile))) return { ok: false, reason: "profile_scoped", changed };
    return { ok: true, reason: changed.length ? "added" : "already_listed", changed };
  } catch (_error) {
    return { ok: false, reason: "request_failed", changed: [] };
  }
}
