// Instagram Trial Reels require 200 followers. Accounts under that line stay
// ineligible. Roleflow never falls back to a regular public Reel.

export const TRIAL_REEL_MIN_FOLLOWERS = 200;

export const ELIGIBILITY = {
  pending: "pending",
  qualified: "qualified",
  ineligible: "ineligible_under_200_followers",
  unknown: "followers_unknown"
};

export function readFollowerCount(payload) {
  const body = payload && typeof payload === "object" ? payload : {};
  const nested = [body, body.account, body.data, body.profile, body.instagram, body.metrics]
    .filter((item) => item && typeof item === "object");
  const keys = [
    "followersCount", "followerCount", "followers_count", "follower_count",
    "followers", "fanCount", "fan_count"
  ];
  for (const item of nested) {
    for (const key of keys) {
      const value = item[key];
      if (value == null || value === "") continue;
      const count = Number(value);
      if (Number.isFinite(count) && count >= 0) return Math.floor(count);
    }
  }
  return null;
}

export function qualifyFollowers(count) {
  if (count == null || !Number.isFinite(Number(count))) {
    return {
      eligible: false,
      status: ELIGIBILITY.unknown,
      followers: null,
      minFollowers: TRIAL_REEL_MIN_FOLLOWERS
    };
  }
  const followers = Math.floor(Number(count));
  if (followers < TRIAL_REEL_MIN_FOLLOWERS) {
    return {
      eligible: false,
      status: ELIGIBILITY.ineligible,
      followers,
      minFollowers: TRIAL_REEL_MIN_FOLLOWERS
    };
  }
  return {
    eligible: true,
    status: ELIGIBILITY.qualified,
    followers,
    minFollowers: TRIAL_REEL_MIN_FOLLOWERS
  };
}

export function canScheduleTrialReel(input) {
  const gate = qualifyFollowers(input && input.followers);
  if (!gate.eligible) return { ok: false, reason: gate.status, gate };
  if (input && input.paused) return { ok: false, reason: "paused", gate };
  if (input && input.billingActive === false) return { ok: false, reason: "billing", gate };
  if (input && input.instagramConnected === false) return { ok: false, reason: "instagram", gate };
  return { ok: true, reason: "", gate };
}

export function eligibilityNotice(status, language) {
  const es = language === "es";
  if (status === ELIGIBILITY.ineligible) {
    return es
      ? "Las cuentas con menos de 200 seguidores no califican para Reels de prueba automáticos. Cuando llegues a 200, vuelve a revisar la elegibilidad."
      : "Accounts under 200 followers do not qualify for automated Trial Reels. Once you reach 200, check eligibility again.";
  }
  if (status === ELIGIBILITY.unknown) {
    return es
      ? "Todavía no pudimos leer el número de seguidores. Conecta Instagram y vuelve a revisar."
      : "We could not read the follower count yet. Connect Instagram and check again.";
  }
  if (status === ELIGIBILITY.qualified) {
    return es
      ? "Esta cuenta tiene 200 o más seguidores y puede activar Reels de prueba."
      : "This account has 200 or more followers and can run Trial Reels.";
  }
  return es
    ? "Conecta Instagram para revisar si la cuenta califica."
    : "Connect Instagram to check whether this account qualifies.";
}
