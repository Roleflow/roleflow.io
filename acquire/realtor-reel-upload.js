// Browser-side upload for a scripted Reel. The panel cannot import the
// edge-function copy of these checks, so the same rules live here and the
// realtor-reels function checks them again before saving.

const MAX_BYTES = 104857600;

function extension(name) {
  const match = String(name || "").toLowerCase().match(/\.(mp4|mov)(?:$|[?#])/);
  return match ? match[1] : "";
}

export function clientVideoUrl(value) {
  const raw = String(value || "").trim();
  if (!raw) return { ok: false, reason: "missing_url" };
  let parsed;
  try { parsed = new URL(raw); } catch (_error) { return { ok: false, reason: "invalid_url" }; }
  if (parsed.protocol !== "https:") return { ok: false, reason: "https_required" };
  if (parsed.username || parsed.password || !parsed.hostname || parsed.hostname === "localhost") {
    return { ok: false, reason: "invalid_url" };
  }
  const ext = extension(parsed.pathname);
  const storageObject = /\.supabase\.co$/i.test(parsed.hostname) && /\/storage\/v1\/object\//.test(parsed.pathname);
  if (!ext && !storageObject) return { ok: false, reason: "video_type" };
  return { ok: true, url: parsed.toString() };
}

export function clientVideoFile(file) {
  const ext = extension(file && file.name);
  const type = String((file && file.type) || "").toLowerCase();
  const size = Number(file && file.size);
  if (!ext) return { ok: false, reason: "video_type" };
  if (type && !["video/mp4", "video/quicktime", "application/octet-stream"].includes(type)) {
    return { ok: false, reason: "video_type" };
  }
  if (!Number.isFinite(size) || size <= 0) return { ok: false, reason: "empty_file" };
  if (size > MAX_BYTES) return { ok: false, reason: "too_large" };
  return { ok: true, contentType: ext === "mov" ? "video/quicktime" : "video/mp4" };
}

function videoError(reason, language) {
  const es = language === "es";
  if (reason === "https_required") return es ? "El video tiene que usar un enlace https." : "The video link must use https.";
  if (reason === "video_type" || reason === "missing_url") {
    return es ? "Sube un archivo .mp4 o .mov, o pega un enlace https a ese video." : "Upload an .mp4 or .mov file, or paste an https link to that video.";
  }
  if (reason === "too_large") return es ? "El video no puede pasar de 100 MB." : "The video must be 100 MB or smaller.";
  if (reason === "empty_file") return es ? "El archivo de video está vacío." : "The video file is empty.";
  return es ? "No se pudo adjuntar ese video." : "Could not attach that video.";
}

export async function submitReelVideo(input) {
  const language = input && input.language === "es" ? "es" : "en";
  const supabase = input && input.supabase;
  const businessId = input && input.businessId;
  const jobId = input && input.jobId;
  const file = input && input.file;
  if (!supabase || !supabase.functions || !businessId || !jobId) {
    return { ok: false, error: videoError("missing_job", language) };
  }
  if (file && Number(file.size) > 0) {
    const meta = clientVideoFile(file);
    if (!meta.ok) return { ok: false, error: videoError(meta.reason, language) };
    const prepared = await invoke(supabase, {
      business_id: businessId,
      action: "prepare_upload",
      job_id: jobId,
      filename: file.name,
      content_type: meta.contentType,
      size: file.size,
      language
    });
    if (!prepared.ok) return prepared;
    const uploaded = await putSignedUpload(supabase, prepared, file, meta.contentType);
    if (!uploaded.ok) return { ok: false, error: videoError("upload_missing", language) };
    return invoke(supabase, {
      business_id: businessId,
      action: "attach_render",
      job_id: jobId,
      storage_path: prepared.path,
      language
    });
  }
  const valid = clientVideoUrl(input && input.videoUrl);
  if (!valid.ok) return { ok: false, error: videoError(valid.reason, language) };
  return invoke(supabase, {
    business_id: businessId,
    action: "attach_render",
    job_id: jobId,
    video_url: valid.url,
    language
  });
}

async function invoke(supabase, body) {
  const invoked = await supabase.functions.invoke("realtor-reels", { body });
  const data = (invoked && invoked.data) || {};
  if (data.ok !== true) return { ok: false, error: data.error || "Could not update that Reel." };
  return data;
}

async function putSignedUpload(supabase, prepared, file, contentType) {
  const bucket = supabase.storage && supabase.storage.from && supabase.storage.from("realtor-reels");
  if (bucket && bucket.uploadToSignedUrl && prepared.token) {
    const uploaded = await bucket.uploadToSignedUrl(prepared.path, prepared.token, file, {
      contentType,
      upsert: true
    });
    if (!uploaded || !uploaded.error) return { ok: true };
  }
  if (!prepared.signedUrl || typeof fetch !== "function") return { ok: false };
  const response = await fetch(prepared.signedUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType || "video/mp4" },
    body: file
  });
  return { ok: response.ok };
}
