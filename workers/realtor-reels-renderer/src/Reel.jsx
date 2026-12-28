import { AbsoluteFill, Audio, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

const BEATS = [
  { id: "hook", start: 0, end: 186, accent: "#FFD60A" },
  { id: "insight", start: 186, end: 723, accent: "#2F80ED" },
  { id: "cta", start: 723, end: 930, accent: "#34C759" }
];

export function RealtorReel({ script, captions, audioSrc }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const beat = BEATS.find((item) => frame >= item.start && frame < item.end) || BEATS[2];
  const local = frame - beat.start;
  const enter = spring({ frame: local, fps, config: { damping: 12, stiffness: 180, mass: 0.8 } });
  const text = beat.id === "hook" ? script.hook : beat.id === "insight" ? script.insight : script.cta;
  const caption = activeCaption(captions, frame / fps) || text;
  return (
    <AbsoluteFill style={{ background: "#0B0D12", color: "#fff", fontFamily: "Inter, sans-serif" }}>
      {audioSrc ? <Audio src={audioSrc} /> : null}
      <AbsoluteFill style={{ backgroundImage: "radial-gradient(circle at 50% 30%, rgba(255,255,255,0.06), transparent 55%)" }} />
      <div style={{
        position: "absolute",
        left: 90,
        right: 90,
        top: 280,
        transform: `scale(${0.92 + enter * 0.08})`,
        background: "#151922",
        border: "1.5px solid rgba(255,255,255,0.10)",
        borderRadius: 36,
        padding: 48,
        boxShadow: `0 0 40px ${beat.accent}33`
      }}>
        <div style={{ color: beat.accent, fontWeight: 800, letterSpacing: 2, marginBottom: 18 }}>
          {(script.client && script.client.county) || "LOCAL MARKET"}
        </div>
        <div style={{ fontSize: 64, fontWeight: 800, lineHeight: 1.15 }}>{text}</div>
      </div>
      {beat.id === "cta" ? <MockIg handle={(script.client && script.client.igHandle) || "agent"} keyword={script.keyword || "CASA"} frame={local} /> : null}
      <div style={{
        position: "absolute",
        left: 80,
        right: 80,
        top: 1460,
        textAlign: "center",
        fontSize: 56,
        fontWeight: 800,
        textShadow: "0 4px 16px rgba(0,0,0,0.85)"
      }}>
        {caption}
      </div>
    </AbsoluteFill>
  );
}

function MockIg({ handle, keyword, frame }) {
  const typed = keyword.slice(0, Math.min(keyword.length, Math.floor(frame / 6)));
  const sent = frame > keyword.length * 6 + 12;
  return (
    <div style={{
      position: "absolute",
      left: 120,
      right: 120,
      top: 980,
      background: "#11151d",
      borderRadius: 28,
      padding: 28,
      border: "1px solid rgba(255,255,255,0.12)"
    }}>
      <div style={{ fontWeight: 700, marginBottom: 12 }}>@{String(handle).replace(/^@/, "")}</div>
      <div style={{ background: "#0B0D12", borderRadius: 18, padding: 16, color: "#fff" }}>{typed || " "}</div>
      {sent ? <div style={{ marginTop: 14, color: "#34C759", fontWeight: 700 }}>¡Enviado! Mira tus DMs</div> : null}
    </div>
  );
}

function activeCaption(captions, seconds) {
  if (!Array.isArray(captions) || !captions.length) return "";
  const hit = captions.find((row) => seconds >= row.start && seconds < row.end);
  return hit ? hit.word : "";
}

export function framesForDuration(seconds) {
  return Math.max(900, Math.round((Number(seconds) || 31) * 30));
}

export function fade(frame, start, duration) {
  return interpolate(frame, [start, start + duration], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
}
