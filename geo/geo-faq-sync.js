// Plan geo_faq_items writes so cleared rows are deleted and failed writes surface.

export function nextFaqRows(slots) {
  return (Array.isArray(slots) ? slots : [])
    .map((item, index) => ({
      id: item && item.id ? item.id : null,
      question_en: String((item && item.question_en) || "").trim(),
      answer_en: String((item && item.answer_en) || "").trim(),
      question_es: String((item && item.question_es) || "").trim(),
      answer_es: String((item && item.answer_es) || "").trim(),
      source: (item && item.source) || "manual",
      sort_order: index
    }))
    .filter((item) => item.question_en && item.answer_en);
}

export function faqSyncPlan(existingRows, nextRows) {
  const existing = Array.isArray(existingRows) ? existingRows : [];
  const next = Array.isArray(nextRows) ? nextRows : [];
  const keepIds = new Set();
  const updates = [];
  const inserts = [];

  next.forEach((item) => {
    const match = existing.find((row) => row && (
      (item.id && row.id === item.id) ||
      (!item.id && Number(row.sort_order) === Number(item.sort_order))
    ));
    if (match && match.id) {
      keepIds.add(match.id);
      updates.push({ id: match.id, patch: item });
    } else {
      inserts.push(item);
    }
  });

  const deleteIds = existing
    .filter((row) => row && row.id && !keepIds.has(row.id))
    .map((row) => row.id);

  return { updates, inserts, deleteIds };
}

export function faqWriteError(result, fallback) {
  if (result && result.error) {
    return String(result.error.message || result.error || fallback || "FAQ write failed.");
  }
  return "";
}
