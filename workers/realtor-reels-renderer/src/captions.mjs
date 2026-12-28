export function evenCaptions(text, durationSec) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const slice = Math.max(0.12, Number(durationSec) / words.length);
  return words.map((word, index) => ({
    word,
    start: Number((index * slice).toFixed(3)),
    end: Number(((index + 1) * slice).toFixed(3))
  }));
}

export function captionsFromWhisper(payload) {
  const words = [];
  const segments = (payload && payload.segments) || [];
  segments.forEach((segment) => {
    (segment.words || []).forEach((word) => {
      words.push({
        word: String(word.word || word.text || "").trim(),
        start: Number(word.start) || 0,
        end: Number(word.end) || 0
      });
    });
  });
  return words.filter((row) => row.word);
}
