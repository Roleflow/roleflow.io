// Validate a hosted Reel URL or an uploaded MP4/MOV, then move a scripted job
// to rendered so the quarter-hour tick can schedule it.

export const REEL_VIDEO_MAX_BYTES = 104857600;
export const REEL_VIDEO_MIME = ["video/mp4", "video/quicktime"];
export const ATTACHABLE_STATUSES = ["scripted", "rendering"];
export const PUBLISH_MODES = ["autopilot", "approve_first"];

export function normalizePublishMode(value) {
  return value === "approve_first" ? "approve_first" : "autopilot";
}

export function videoExtension(name) {
  const match = String(name || "").toLowerCase().match(/\.(mp4|mov)(?:$|[?#])/);
  return match ? match[1] : "";
}

export function contentTypeForExt(ext) {
  return ext === "mov" ? "video/quicktime" : "video/mp4";
}

export function validateHostedVideoUrl(value) {
  const raw = String(value || "").trim();
  if (!raw) return { ok: false, reason: "missing_url" };
  let parsed;
  try {
    parsed = new URL(raw);
  } catch (_error) {
    return { ok: false, reason: "invalid_url" };
  }
  if (parsed.protocol !== "https:") return { ok: false, reason: "https_required" };
  if (parsed.username || parsed.password) return { ok: false, reason: "invalid_url" };
  if (!parsed.hostname || parsed.hostname === "localhost") return { ok: false, reason: "invalid_url" };
  const ext = videoExtension(parsed.pathname);
  const storageObject = /\.supabase\.co$/i.test(parsed.hostname)
    && /\/storage\/v1\/object\//.test(parsed.pathname);
  if (!ext && !storageObject) return { ok: false, reason: "video_type" };
  return {
    ok: true,
    url: parsed.toString(),
    ext: ext || "mp4",
    contentType: contentTypeForExt(ext || "mp4")
  };
}

export function validateUploadMeta(input) {
  const row = input || {};
  const name = String(row.name || row.filename || "");
  const type = String(row.type || row.contentType || "").toLowerCase();
  const size = Number(row.size);
  const ext = videoExtension(name);
  if (!ext) return { ok: false, reason: "video_type" };
  if (type && !REEL_VIDEO_MIME.includes(type) && type !== "application/octet-stream") {
    return { ok: false, reason: "video_type" };
  }
  if (!Number.isFinite(size) || size <= 0) return { ok: false, reason: "empty_file" };
  if (size > REEL_VIDEO_MAX_BYTES) return { ok: false, reason: "too_large" };
  return { ok: true, ext, contentType: contentTypeForExt(ext), size };
}

export function storageObjectPath(businessId, jobId, ext) {
  const suffix = ext === "mov" ? "mov" : "mp4";
  return String(businessId || "") + "/" + String(jobId || "") + "." + suffix;
}

export function isOwnedStoragePath(businessId, jobId, objectPath) {
  const path = String(objectPath || "");
  const prefix = String(businessId || "") + "/" + String(jobId || "") + ".";
  return path === prefix + "mp4" || path === prefix + "mov";
}

export function jobHasScript(job) {
  const script = (job && job.script) || {};
  return Boolean(script.voiceover || script.hook || (job && job.caption));
}

export function canAttachRender(job) {
  if (!job || !job.id) return { ok: false, reason: "missing_job" };
  if (!ATTACHABLE_STATUSES.includes(job.status)) return { ok: false, reason: "not_scripted" };
  if (!jobHasScript(job)) return { ok: false, reason: "missing_script" };
  return { ok: true, reason: "" };
}

export function attachRenderPatch(job, video) {
  const gate = canAttachRender(job);
  if (!gate.ok) return gate;
  const url = String((video && video.url) || "").trim();
  if (!url) return { ok: false, reason: "missing_url" };
  return {
    ok: true,
    from: job.status,
    to: "rendered",
    patch: {
      status: "rendered",
      render_url: url,
      render_path: String((video && video.path) || ""),
      last_error: "",
      updated_at: (video && video.now) || new Date().toISOString()
    }
  };
}

export function shouldAutoScheduleRendered(input) {
  const row = input || {};
  const mode = normalizePublishMode(row.publishMode);
  if (mode === "approve_first" && !row.approvedAt) {
    return { schedule: false, reason: "awaiting_approval" };
  }
  return { schedule: true, reason: "" };
}

export function videoErrorMessage(reason, language) {
  const es = language === "es";
  if (reason === "https_required") {
    return es ? "El video tiene que usar un enlace https." : "The video link must use https.";
  }
  if (reason === "video_type") {
    return es ? "Sube un archivo .mp4 o .mov, o pega un enlace https a ese video." : "Upload an .mp4 or .mov file, or paste an https link to that video.";
  }
  if (reason === "too_large") {
    return es ? "El video no puede pasar de 100 MB." : "The video must be 100 MB or smaller.";
  }
  if (reason === "not_scripted") {
    return es ? "Este Reel todavía no tiene un guion listo para adjuntar el video." : "This Reel does not have a script ready for a video yet.";
  }
  if (reason === "missing_script") {
    return es ? "Falta el guion de este Reel." : "This Reel is missing its script.";
  }
  if (reason === "empty_file") {
    return es ? "El archivo de video está vacío." : "The video file is empty.";
  }
  return es ? "No se pudo adjuntar ese video." : "Could not attach that video.";
}
