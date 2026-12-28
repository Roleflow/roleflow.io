import { writeFile } from "node:fs/promises";

export async function synthesizeVoice({ text, language, apiKey, outPath, fetchImpl = fetch }) {
  if (!apiKey) throw new Error("XAI_API_KEY is required for voiceover");
  const response = await fetchImpl("https://api.x.ai/v1/tts", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + apiKey,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      text,
      voice: "rex",
      language: language === "en" ? "en-US" : "es-MX",
      format: "wav"
    })
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error("TTS failed: " + response.status + " " + detail.slice(0, 160));
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  await writeFile(outPath, buffer);
  return outPath;
}
