// Maps live setter turn outcomes onto CRM contact/thread states for all businesses.
// Pure module so edge functions and tests share one progression contract.

const SCORE_SET = new Set(["hot", "warm", "cold"]);
const STAGE_RANK = {
  open: 0,
  discovering: 1,
  qualifying: 2,
  proposal: 3,
  booked: 4,
  paid: 5
};
const PRESERVED_MANUAL_STATES = new Set(["paid", "postponed", "unqualified"]);

function clean(value) {
  return String(value || "").trim().toLowerCase();
}

export function normalizeScore(score) {
  const value = clean(score);
  return SCORE_SET.has(value) ? value : "";
}

export function crmProgress({
  threadState,
  score,
  currentCrmState,
  currentLeadStatus,
  sentBookingLink = false
} = {}) {
  const state = clean(threadState);
  const normalizedScore = normalizeScore(score);
  const currentState = clean(currentCrmState);
  const currentStatus = clean(currentLeadStatus) || "cold";

  // Lead status on ig_threads and acq_contacts
  let leadStatus = currentStatus;
  if (state === "booked") {
    leadStatus = "converted";
  } else if (state === "dead") {
    leadStatus = currentStatus === "converted" ? "converted" : "dead";
  } else if (normalizedScore && currentStatus !== "converted") {
    leadStatus = normalizedScore;
  }

  // CRM pipeline stage on acq_contacts
  let nextState = currentState || "open";
  if (!PRESERVED_MANUAL_STATES.has(currentState)) {
    let candidate = "";
    if (state === "booked") {
      candidate = "booked";
    } else if (state === "booking" || sentBookingLink) {
      candidate = "proposal";
    } else if (state === "dead") {
      candidate = currentState === "booked" ? "booked" : "lost";
    } else if (normalizedScore === "hot") {
      candidate = "qualifying";
    } else if (normalizedScore === "warm") {
      candidate = "discovering";
    } else if (!currentState) {
      candidate = "open";
    }

    if (candidate === "lost") {
      nextState = currentState === "booked" ? "booked" : "lost";
    } else if (candidate) {
      const curRank = currentState in STAGE_RANK ? STAGE_RANK[currentState] : -1;
      const candRank = candidate in STAGE_RANK ? STAGE_RANK[candidate] : -1;
      if (!currentState || candRank > curRank) {
        nextState = candidate;
      }
    }
  }

  const fromState = currentState || "open";
  const stageChanged = nextState !== fromState;
  const isConverted = nextState === "booked" || nextState === "paid" || leadStatus === "converted";

  return {
    crm_state: nextState,
    lead_status: leadStatus,
    is_converted: isConverted,
    from_state: fromState,
    to_state: nextState,
    stageChanged
  };
}
