// Top 5 local competitor lookup and viral Reel mining.
// Providers are pluggable: county seed, optional scraper URL, then official
// public-profile reads when the connected account can see them.

export const TOP_N = 5;

export const COUNTY_SEEDS = {
  "maricopa|AZ|realtor": [
    { handle: "thegrimaldogroup", display_name: "The Grimaldo Group", source: "county_audit" }
  ],
  "maricopa|az|realtor": [
    { handle: "thegrimaldogroup", display_name: "The Grimaldo Group", source: "county_audit" }
  ]
};

export function seedKey(county, state, role) {
  const name = String(county || "").replace(/\s+County$/i, "").trim().toLowerCase();
  const kind = role === "loan_officer" ? "loan_officer" : "realtor";
  return name + "|" + String(state || "").toUpperCase() + "|" + kind;
}

export function seededCompetitors(county, state, role) {
  const exact = COUNTY_SEEDS[seedKey(county, state, role)]
    || COUNTY_SEEDS[seedKey(county, String(state || "").toLowerCase(), role)]
    || [];
  return exact.slice(0, TOP_N);
}

export function localDiscoverySeed(county, state, role, city) {
  const place = [city, county, state].map((part) => String(part || "").trim()).filter(Boolean).join(" ");
  const compact = String(city || county || "Local").replace(/\s+/g, "");
  const kind = role === "loan_officer" ? "loan_officer" : (role && role !== "realtor" && role !== "both" ? role : "realtor");
  return {
    county: String(county || "").trim(),
    city: String(city || "").trim(),
    state: String(state || "").trim().toUpperCase(),
    role: kind,
    place: place || "Local market",
    source: "local_market_fallback",
    hashtags: [compact + "Realtor", compact + "RealEstate", "CasasEn" + compact, compact + "Local"].filter((tag) => tag.length > 4)
  };
}

export function rankViralReels(rows) {
  return (Array.isArray(rows) ? rows : [])
    .map((row) => {
      const views = Number(row.views || row.playCount || row.plays || 0) || 0;
      const likes = Number(row.likes || row.likeCount || 0) || 0;
      const comments = Number(row.comments || row.commentCount || 0) || 0;
      const ratio = likes > 0 ? comments / likes : 0;
      const score = views + likes * 8 + comments * 20 + ratio * 1000;
      return {
        ...row,
        views,
        likes,
        comments,
        comment_like_ratio: Number(ratio.toFixed(4)),
        score
      };
    })
    .sort((a, b) => b.score - a.score);
}

export function extractHookTopicCta(caption) {
  const text = String(caption || "").replace(/\s+/g, " ").trim();
  const hook = text.split(/[.!?]/)[0] || text.slice(0, 120);
  const keywordMatch = text.match(/\b(?:comment|comenta)\s+([A-ZÁÉÍÓÚÑ]{3,12})\b/i);
  const topic = /fha|enganche|down payment|itin|renta|rent/i.test(text)
    ? "buyer_education"
    : /tasa|rate|pago/i.test(text) ? "payment" : "local_market";
  return {
    hook: hook.slice(0, 180),
    topic,
    cta: keywordMatch ? keywordMatch[1].toUpperCase() : ""
  };
}

export function createDiscoveryProvider(env, fetchImpl) {
  const scraper = String((env && (env.REALTOR_REEL_SCRAPER_URL || env.realtor_reel_scraper_url)) || "");
  return {
    async discoverCompetitors(input) {
      if (scraper) {
        const remote = await postScraper(fetchImpl, scraper, { action: "competitors", ...input });
        if (remote && Array.isArray(remote.competitors) && remote.competitors.length) {
          return remote.competitors.slice(0, TOP_N);
        }
      }
      const seeded = seededCompetitors(input.county, input.state, input.role);
      if (seeded.length >= TOP_N) return seeded;
      const discovered = await discoverFromHashtags(fetchImpl, {
        ...input,
        localSeed: localDiscoverySeed(input.county, input.state, input.role, input.city)
      });
      const merged = [];
      const seen = new Set();
      seeded.concat(discovered).forEach((row) => {
        const handle = String(row.handle || "").replace(/^@/, "").toLowerCase();
        if (!handle || seen.has(handle) || handle === String(input.ownHandle || "").replace(/^@/, "").toLowerCase()) return;
        seen.add(handle);
        merged.push({ ...row, handle });
      });
      return merged.slice(0, TOP_N);
    },
    async mineReels(input) {
      if (scraper) {
        const remote = await postScraper(fetchImpl, scraper, { action: "reels", ...input });
        if (remote && Array.isArray(remote.reels)) return rankViralReels(remote.reels).slice(0, TOP_N);
      }
      const mined = [];
      for (const competitor of input.competitors || []) {
        const reels = await readPublicReels(fetchImpl, input, competitor);
        mined.push(...reels);
      }
      return rankViralReels(mined).slice(0, TOP_N);
    }
  };
}

async function postScraper(fetchImpl, url, body) {
  try {
    const response = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    if (!response.ok) return null;
    return await response.json().catch(() => null);
  } catch (_error) {
    return null;
  }
}

async function discoverFromHashtags(fetchImpl, input) {
  const apiKey = String(input.apiKey || "");
  const accountId = String(input.accountId || "");
  if (!apiKey || !accountId || !fetchImpl) return [];
  const fallback = input.localSeed || localDiscoverySeed(input.county, input.state, input.role, input.city);
  const tags = (fallback.hashtags || []).slice();
  const found = [];
  for (const tag of tags) {
    const url = "https://api.zernio.com/v2/accounts/" + encodeURIComponent(accountId)
      + "/instagram/hashtags/" + encodeURIComponent(tag) + "/media";
    try {
      const response = await fetchImpl(url, { headers: { Authorization: "Bearer " + apiKey } });
      if (!response.ok) continue;
      const payload = await response.json().catch(() => ({}));
      const rows = Array.isArray(payload.data) ? payload.data : [];
      rows.forEach((row) => {
        const handle = String((row.username || row.owner || "")).replace(/^@/, "");
        if (handle) found.push({ handle, display_name: handle, source: "hashtag_discovery" });
      });
    } catch (_error) {
      // Discovery stays best-effort. Seeded rows still apply.
    }
  }
  return found;
}

async function readPublicReels(fetchImpl, input, competitor) {
  const apiKey = String(input.apiKey || "");
  const accountId = String(input.accountId || "");
  const handle = String(competitor.handle || "").replace(/^@/, "");
  if (!apiKey || !accountId || !handle || !fetchImpl) return [];
  const url = "https://api.zernio.com/v2/accounts/" + encodeURIComponent(accountId)
    + "/instagram/profiles/" + encodeURIComponent(handle) + "/media";
  try {
    const response = await fetchImpl(url, { headers: { Authorization: "Bearer " + apiKey } });
    if (!response.ok) return [];
    const payload = await response.json().catch(() => ({}));
    const rows = Array.isArray(payload.data) ? payload.data : [];
    return rows
      .filter((row) => String(row.mediaType || row.type || "").toLowerCase().includes("reel") || row.isReel)
      .map((row) => {
        const extracted = extractHookTopicCta(row.caption || row.text || "");
        return {
          competitor_handle: handle,
          permalink: row.permalink || row.url || "",
          caption: row.caption || "",
          views: row.views || row.playCount || 0,
          likes: row.likes || row.likeCount || 0,
          comments: row.comments || row.commentCount || 0,
          hook: extracted.hook,
          topic: extracted.topic,
          cta: extracted.cta
        };
      });
  } catch (_error) {
    return [];
  }
}
