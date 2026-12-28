import { copyFile, mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { createClient } from "@supabase/supabase-js";
import { captionsFromWhisper, evenCaptions } from "./captions.mjs";
import { synthesizeVoice } from "./tts.mjs";

const POLL_MS = Number(process.env.REALTOR_REELS_POLL_MS || 15000);

function admin() {
  return createClient(process.env.SUPABASE_URL || "", process.env.SUPABASE_SERVICE_ROLE_KEY || "", {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

async function claim(supabase) {
  const claimed = await supabase.rpc("realtor_claim_render_jobs", { p_limit: 1 });
  if (claimed.error) throw claimed.error;
  return (claimed.data && claimed.data[0]) || null;
}

async function whisperWords(audioPath) {
  const key = process.env.OPENAI_API_KEY || "";
  if (!key) return null;
  const body = new FormData();
  body.set("model", "whisper-1");
  body.set("response_format", "verbose_json");
  body.set("timestamp_granularities[]", "word");
  body.set("file", new Blob([await readFile(audioPath)]), "voice.wav");
  const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: "Bearer " + key },
    body
  });
  if (!response.ok) return null;
  return captionsFromWhisper(await response.json());
}

async function renderJob(supabase, job) {
  const dir = await mkdtemp(join(tmpdir(), "realtor-reel-"));
  try {
    const script = job.script || {};
    const audioPath = join(dir, "voice.wav");
    await synthesizeVoice({
      text: script.voiceover || [script.hook, script.insight, script.cta].filter(Boolean).join(" "),
      language: script.language,
      apiKey: process.env.XAI_API_KEY || "",
      outPath: audioPath
    });
    const captions = (await whisperWords(audioPath)) || evenCaptions(script.voiceover, 31);
    const publicDir = join(process.cwd(), "public");
    await mkdir(publicDir, { recursive: true });
    await copyFile(audioPath, join(publicDir, "voice.wav"));
    const inputProps = { script, captions, audioSrc: "voice.wav" };
    const bundled = await bundle({ entryPoint: join(process.cwd(), "src/index.jsx"), publicDir });
    const composition = await selectComposition({
      serveUrl: bundled,
      id: "RealtorReelV2",
      inputProps
    });
    const outPath = join(dir, "reel.mp4");
    await renderMedia({
      composition,
      serveUrl: bundled,
      codec: "h264",
      outputLocation: outPath,
      inputProps,
      chromiumOptions: { disableWebSecurity: true }
    });
    const objectPath = job.business_id + "/" + job.id + ".mp4";
    const uploaded = await supabase.storage.from("realtor-reels").upload(objectPath, await readFile(outPath), {
      contentType: "video/mp4",
      upsert: true
    });
    if (uploaded.error) throw uploaded.error;
    const signed = await supabase.storage.from("realtor-reels").createSignedUrl(objectPath, 60 * 60 * 24 * 7);
    await supabase.from("realtor_reel_jobs").update({
      status: "rendered",
      render_path: objectPath,
      render_url: (signed.data && signed.data.signedUrl) || "",
      last_error: "",
      updated_at: new Date().toISOString()
    }).eq("id", job.id);
  } catch (error) {
    await supabase.from("realtor_reel_jobs").update({
      status: "failed",
      last_error: String(error && error.message || error).slice(0, 240),
      updated_at: new Date().toISOString()
    }).eq("id", job.id);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function loop() {
  const supabase = admin();
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  }
  for (;;) {
    const job = await claim(supabase);
    if (job) await renderJob(supabase, job);
    else await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}

loop().catch((error) => {
  console.error(error);
  process.exit(1);
});
