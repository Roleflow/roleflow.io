// Flatten a generated Reel geoHandoff block into the FAQ rows
// geo/geo-reel-adapter.js already knows how to read.

export function reelScriptsFromJob(job) {
  const script = (job && job.script) || {};
  const handoff = (job && job.geo_handoff) || script.geoHandoff || {};
  const faqs = Array.isArray(handoff.faqs) ? handoff.faqs : [];
  if (!faqs.length && (handoff.faqQuestionEn || handoff.faqQuestionEs)) {
    faqs.push({
      questionEn: handoff.faqQuestionEn,
      questionEs: handoff.faqQuestionEs,
      answerEn: handoff.answerEn || script.insight,
      answerEs: handoff.answerEs || script.insight
    });
  }
  return faqs.map((faq, index) => ({
    id: job && job.id ? String(job.id) + ":" + index : null,
    business_id: job && job.business_id,
    question_en: faq.questionEn || faq.question_en || handoff.faqQuestionEn || "",
    answer_en: faq.answerEn || faq.answer_en || "",
    question_es: faq.questionEs || faq.question_es || handoff.faqQuestionEs || "",
    answer_es: faq.answerEs || faq.answer_es || "",
    hook_en: script.language === "en" ? script.hook : "",
    hook_es: script.language === "es" ? script.hook : script.hook,
    script_en: script.language === "en" ? script.voiceover : "",
    script_es: script.language === "es" ? script.voiceover : "",
    source: "reel_script"
  })).filter((row) => row.question_en && row.answer_en);
}

export function geoHandoffFromScript(script) {
  return (script && script.geoHandoff) || { faqs: [] };
}
