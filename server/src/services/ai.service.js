import { env } from "../config/env.js";

const GEMINI_TIMEOUT_MS = 7000;

async function callGeminiJson({ prompt, responseSchema }) {
  if (!env.gemini.apiKey) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      env.gemini.model
    )}:generateContent?key=${encodeURIComponent(env.gemini.apiKey)}`;

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.35,
          responseMimeType: "application/json",
          responseSchema,
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Gemini API ${res.status}: ${errText.slice(0, 180)}`);
    }

    const payload = await res.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;
    return JSON.parse(rawText);
  } finally {
    clearTimeout(timer);
  }
}

const TRAIT_GROUPS = [
  { label: "early morning schedule", words: ["early", "morning", "6am", "7am", "early bird"] },
  { label: "night-owl schedule", words: ["night", "late", "owl", "midnight"] },
  { label: "clean & tidy living", words: ["clean", "neat", "tidy", "hygienic", "organized"] },
  { label: "quiet / WFH focus", words: ["quiet", "wfh", "remote", "study", "peaceful", "developer", "engineer"] },
  { label: "non-smoking preference", words: ["non-smoker", "no smoking", "smoke free", "non smoker"] },
  { label: "pet-friendly home", words: ["pet", "dog", "cat", "pets"] },
  { label: "cooking at home", words: ["cook", "cooking", "kitchen", "vegetarian", "veg"] },
];

function extractTraits(profile) {
  const text = `${profile?.habits || ""} ${profile?.bio || ""}`.toLowerCase();
  return TRAIT_GROUPS.filter((g) => g.words.some((w) => text.includes(w))).map(
    (g) => g.label
  );
}

function fallbackRoommateFit(myProfile, otherProfile) {
  const myTraits = extractTraits(myProfile);
  const theirTraits = extractTraits(otherProfile);
  const shared = myTraits.filter((t) => theirTraits.includes(t));

  const unionSize = new Set([...myTraits, ...theirTraits]).size;
  let score = unionSize > 0 ? Math.round((shared.length / unionSize) * 100) : 68;
  if (shared.length > 0) score = Math.max(score, 62);
  score = Math.min(Math.max(score, 35), 96);

  const sharedStrengths =
    shared.length > 0
      ? shared.slice(0, 2).map((s) => `Aligned on ${s}`)
      : [
          "Both profiles are actively looking for a compatible shared setup",
          "Complementary routines can work well with clear house expectations",
        ];

  const hasScheduleConflict =
    (myTraits.includes("early morning schedule") && theirTraits.includes("night-owl schedule")) ||
    (myTraits.includes("night-owl schedule") && theirTraits.includes("early morning schedule"));

  const frictionPoint = hasScheduleConflict
    ? "Different sleep schedules (early bird vs. night owl) — align on quiet hours after 10 PM."
    : "Clarify weekday guest rules, AC/utility splitting, and cleaning rotation before moving in.";

  const otherName = otherProfile?.name?.split(" ")[0] || "there";
  const topic = shared[0] ? `our shared preference for ${shared[0]}` : "teaming up for a room";
  const icebreaker = `Hey ${otherName}! Noticed ${topic} — are you still looking for a roommate?`;

  return {
    score,
    sharedStrengths,
    frictionPoint,
    icebreaker,
    source: "smart-local",
  };
}

export async function analyzeRoommateFit(myProfile, otherProfile) {
  const prompt = `Compare two roommate profiles for living compatibility.
Person A: Name=${myProfile?.name || "User A"}, Habits="${myProfile?.habits || "Not specified"}", Bio="${myProfile?.bio || "Not specified"}"
Person B: Name=${otherProfile?.name || "User B"}, Habits="${otherProfile?.habits || "Not specified"}", Bio="${otherProfile?.bio || "Not specified"}"
Return JSON with:
- score (integer 0-100)
- sharedStrengths (array of 2 concise strings)
- frictionPoint (1 concise honest sentence about a potential difference or topic to align on)
- icebreaker (1 friendly short chat opener from Person A to Person B).`;

  const responseSchema = {
    type: "OBJECT",
    properties: {
      score: { type: "INTEGER" },
      sharedStrengths: { type: "ARRAY", items: { type: "STRING" } },
      frictionPoint: { type: "STRING" },
      icebreaker: { type: "STRING" },
    },
    required: ["score", "sharedStrengths", "frictionPoint", "icebreaker"],
  };

  try {
    const ai = await callGeminiJson({ prompt, responseSchema });
    if (ai && typeof ai.score === "number" && Array.isArray(ai.sharedStrengths)) {
      return {
        score: Math.min(Math.max(Math.round(ai.score), 0), 100),
        sharedStrengths: ai.sharedStrengths.slice(0, 3),
        frictionPoint: ai.frictionPoint,
        icebreaker: ai.icebreaker,
        source: "gemini",
      };
    }
  } catch (err) {
    console.warn("Gemini roommate fit fallback:", err.message);
  }

  return fallbackRoommateFit(myProfile, otherProfile);
}

function fallbackListingDeal(listing, localStats) {
  const rent = Number(listing.rent) || 0;
  const avg = localStats?.avgRent || rent;
  const diffPercent = avg > 0 ? Math.round(((rent - avg) / avg) * 100) : 0;

  let priceVerdict = "Fair Market";
  if (localStats?.sampleCount >= 2) {
    if (diffPercent <= -10) priceVerdict = "Great Deal";
    else if (diffPercent >= 12) priceVerdict = "Above Average";
  }

  const amenitiesLower = (listing.amenities || []).map((a) => a.toLowerCase());
  const hiddenCostAlerts = [];
  if (!amenitiesLower.some((a) => a.includes("wifi"))) {
    hiddenCostAlerts.push("WiFi not listed — budget ~₹400–₹700/mo split for broadband.");
  }
  if (!amenitiesLower.some((a) => a.includes("washing"))) {
    hiddenCostAlerts.push("No Washing Machine listed — expect ~₹500–₹900/mo for laundry.");
  }
  if (!amenitiesLower.some((a) => a.includes("power") || a.includes("backup"))) {
    hiddenCostAlerts.push("Power Backup not mentioned — verify inverter/DG backup if WFH.");
  }
  if (hiddenCostAlerts.length === 0) {
    hiddenCostAlerts.push("Key essentials (WiFi, laundry, backup) are covered — confirm electricity & water split.");
  }

  const summary =
    localStats?.sampleCount >= 2
      ? `Listed at ₹${rent.toLocaleString()}/mo (${
          diffPercent === 0
            ? "right at"
            : `${Math.abs(diffPercent)}% ${diffPercent < 0 ? "below" : "above"}`
        } the local average of ₹${avg.toLocaleString()}/mo across ${localStats.sampleCount} nearby rooms).`
      : `Listed at ₹${rent.toLocaleString()}/mo in ${listing.location}. Check utility and deposit terms before finalizing.`;

  const smartQuestions = [
    `Are electricity, water, and maintenance included in ₹${rent.toLocaleString()}/mo or split separately?`,
    "What is the security deposit and minimum lock-in / notice period?",
  ];

  return {
    priceVerdict,
    diffPercent,
    summary,
    hiddenCostAlerts: hiddenCostAlerts.slice(0, 3),
    smartQuestions,
    localStats,
    source: "smart-local",
  };
}

export async function analyzeListingDeal(listing, localStats) {
  const prompt = `Analyze this rental room listing against real nearby market data from our database.
Listing: Title="${listing.title}", Rent=₹${listing.rent}/mo, Location="${listing.location}", Amenities=[${(listing.amenities || []).join(", ")}], Preferences="${listing.preferences || "Any"}", Description="${(listing.description || "").slice(0, 500)}"
Real Local Market Stats: ${localStats.sampleCount} comparable rooms, avgRent=₹${localStats.avgRent}, minRent=₹${localStats.minRent}, maxRent=₹${localStats.maxRent}.
Return JSON with:
- priceVerdict: one of "Great Deal", "Fair Market", "Above Average"
- diffPercent: integer percentage difference from avgRent (negative means cheaper)
- summary: 1 concise sentence comparing rent & value to local comps
- hiddenCostAlerts: 2 concise alerts about missing amenities or utility costs
- smartQuestions: 2 practical questions the renter should ask the host.`;

  const responseSchema = {
    type: "OBJECT",
    properties: {
      priceVerdict: { type: "STRING" },
      diffPercent: { type: "INTEGER" },
      summary: { type: "STRING" },
      hiddenCostAlerts: { type: "ARRAY", items: { type: "STRING" } },
      smartQuestions: { type: "ARRAY", items: { type: "STRING" } },
    },
    required: ["priceVerdict", "diffPercent", "summary", "hiddenCostAlerts", "smartQuestions"],
  };

  try {
    const ai = await callGeminiJson({ prompt, responseSchema });
    if (ai && ai.priceVerdict && ai.summary) {
      return {
        priceVerdict: ai.priceVerdict,
        diffPercent: Number(ai.diffPercent) || 0,
        summary: ai.summary,
        hiddenCostAlerts: (ai.hiddenCostAlerts || []).slice(0, 3),
        smartQuestions: (ai.smartQuestions || []).slice(0, 3),
        localStats,
        source: "gemini",
      };
    }
  } catch (err) {
    console.warn("Gemini listing deal fallback:", err.message);
  }

  return fallbackListingDeal(listing, localStats);
}
