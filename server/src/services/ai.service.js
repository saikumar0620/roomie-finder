import { env } from "../config/env.js";

const GEMINI_TIMEOUT_MS = 10000;

const FALLBACK_GEMINI_MODELS = ["gemini-2.5-flash", "gemini-2.0-flash"];

function extractJsonText(rawText) {
  const cleaned = String(rawText || "").trim();
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : cleaned;
  return JSON.parse(candidate);
}

async function callGeminiOnce({ prompt, responseSchema, parts, model, timeoutMs, includeSchema = true }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(env.gemini.apiKey)}`;

    const generationConfig = {
      temperature: 0.35,
      responseMimeType: "application/json",
    };
    if (includeSchema && responseSchema) {
      generationConfig.responseSchema = responseSchema;
    }

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ role: "user", parts: parts || [{ text: prompt }] }],
        generationConfig,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      const err = new Error(`Gemini API ${res.status} (${model}): ${errText.slice(0, 220)}`);
      err.status = res.status;
      throw err;
    }

    const payload = await res.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;
    return extractJsonText(rawText);
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiJson({ prompt, responseSchema, parts, timeoutMs = GEMINI_TIMEOUT_MS }) {
  if (!env.gemini.apiKey) return null;

  const candidates = Array.from(
    new Set([env.gemini.model, ...FALLBACK_GEMINI_MODELS].filter(Boolean))
  );

  let lastErr = null;
  for (const model of candidates) {
    try {
      return await callGeminiOnce({
        prompt,
        responseSchema,
        parts,
        model,
        timeoutMs,
        includeSchema: true,
      });
    } catch (err) {
      lastErr = err;
      if (err?.status === 400 && responseSchema) {
        try {
          return await callGeminiOnce({
            prompt,
            responseSchema: null,
            parts,
            model,
            timeoutMs,
            includeSchema: false,
          });
        } catch (retryErr) {
          lastErr = retryErr;
        }
      }
      if (lastErr?.status === 404 || lastErr?.status === 400) {
        continue;
      }
      throw lastErr;
    }
  }

  throw lastErr || new Error("Gemini request failed");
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

const KNOWN_AMENITIES = [
  "WiFi",
  "AC",
  "Gym",
  "Parking",
  "Attached Washroom",
  "Washing Machine",
  "Power Backup",
  "Geyser",
  "Balcony",
];

function parseAmountToken(raw) {
  if (!raw) return null;
  const cleaned = String(raw).toLowerCase().replace(/[,₹\s]/g, "");
  if (cleaned.endsWith("k")) {
    const num = parseFloat(cleaned.slice(0, -1));
    return Number.isFinite(num) ? Math.round(num * 1000) : null;
  }
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? Math.round(num) : null;
}

function fallbackNaturalSearch(query) {
  const q = String(query || "").trim();
  const lower = q.toLowerCase();

  let minRent = "";
  let maxRent = "";

  const betweenMatch = lower.match(/(?:between|from)\s*(?:₹|rs\.?)?\s*([\d.,]+k?)\s*(?:and|to|-)\s*(?:₹|rs\.?)?\s*([\d.,]+k?)/i);
  if (betweenMatch) {
    const a = parseAmountToken(betweenMatch[1]);
    const b = parseAmountToken(betweenMatch[2]);
    if (a) minRent = String(a);
    if (b) maxRent = String(b);
  } else {
    const underMatch = lower.match(/(?:under|below|max|upto|up to|less than|<)\s*(?:₹|rs\.?)?\s*([\d.,]+k?)/i);
    if (underMatch) {
      const val = parseAmountToken(underMatch[1]);
      if (val) maxRent = String(val);
    }
    const aboveMatch = lower.match(/(?:above|over|min|minimum|at least|>)\s*(?:₹|rs\.?)?\s*([\d.,]+k?)/i);
    if (aboveMatch) {
      const val = parseAmountToken(aboveMatch[1]);
      if (val) minRent = String(val);
    }
  }

  let furnishing = "";
  if (/\bfully\s*furnished\b/i.test(lower)) furnishing = "Fully Furnished";
  else if (/\bsemi\s*-?\s*furnished\b/i.test(lower)) furnishing = "Semi Furnished";
  else if (/\bunfurnished\b/i.test(lower)) furnishing = "Unfurnished";
  else if (/\bfurnished\b/i.test(lower)) furnishing = "Fully Furnished";

  let preferences = "";
  if (/\bfemale|girls?|women\b/i.test(lower)) preferences = "female";
  else if (/\bmale|boys?|men\b/i.test(lower)) preferences = "male";
  else if (/\bcouple\b/i.test(lower)) preferences = "couple";
  else if (/\bstudent\b/i.test(lower)) preferences = "student";
  else if (/\bprofessional|working\b/i.test(lower)) preferences = "professional";

  const amenities = KNOWN_AMENITIES.filter((a) => {
    const key = a.toLowerCase();
    if (key === "attached washroom") return /washroom|bathroom|attached/.test(lower);
    if (key === "washing machine") return /washing|laundry/.test(lower);
    if (key === "power backup") return /power\s*backup|inverter|dg/.test(lower);
    return new RegExp(`\\b${key}\\b`, "i").test(lower);
  });

  let location = "";
  const locMatch = q.match(/\b(?:in|near|around|at)\s+([a-zA-Z][a-zA-Z\s]{1,30}?)(?=\s+(?:with|under|below|above|for|and|furnished|semi|unfurnished|male|female)\b|$)/i);
  if (locMatch) {
    location = locMatch[1].trim();
  }

  const parts = [];
  if (location) parts.push(`near ${location}`);
  if (maxRent) parts.push(`under ₹${Number(maxRent).toLocaleString()}`);
  if (minRent) parts.push(`above ₹${Number(minRent).toLocaleString()}`);
  if (furnishing) parts.push(furnishing);
  if (preferences) parts.push(`for ${preferences}`);
  if (amenities.length) parts.push(`with ${amenities.join(", ")}`);

  return {
    filters: {
      minRent,
      maxRent,
      location,
      furnishing,
      preferences,
      amenities,
    },
    explanation: parts.length
      ? `Filtered rooms ${parts.join(" · ")}`
      : "Applied your search keywords to the room filters.",
    source: "smart-local",
  };
}

export async function parseNaturalSearchQuery(query) {
  const cleanQuery = String(query || "").trim();
  const prompt = `Convert this roommate/room search query into structured filter values for an Indian rental app.
Query: "${cleanQuery}"

Allowed furnishing values: "", "Fully Furnished", "Semi Furnished", "Unfurnished"
Allowed preferences values: "", "male", "female", "couple", "student", "professional", "any"
Allowed amenities values: ${JSON.stringify(KNOWN_AMENITIES)}

Return JSON with:
- minRent: string of integer INR (or "")
- maxRent: string of integer INR (or "", note "12k" = "12000")
- location: city or neighborhood name (or "")
- furnishing: exact allowed value or ""
- preferences: exact allowed value or ""
- amenities: array of exact allowed amenity strings
- explanation: short 1-sentence summary of what was applied.`;

  const responseSchema = {
    type: "OBJECT",
    properties: {
      minRent: { type: "STRING" },
      maxRent: { type: "STRING" },
      location: { type: "STRING" },
      furnishing: { type: "STRING" },
      preferences: { type: "STRING" },
      amenities: { type: "ARRAY", items: { type: "STRING" } },
      explanation: { type: "STRING" },
    },
    required: ["minRent", "maxRent", "location", "furnishing", "preferences", "amenities", "explanation"],
  };

  try {
    const ai = await callGeminiJson({ prompt, responseSchema });
    if (ai && typeof ai.explanation === "string") {
      const validAmenities = (ai.amenities || []).filter((a) => KNOWN_AMENITIES.includes(a));
      return {
        filters: {
          minRent: /^\d+$/.test(String(ai.minRent || "")) ? String(ai.minRent) : "",
          maxRent: /^\d+$/.test(String(ai.maxRent || "")) ? String(ai.maxRent) : "",
          location: String(ai.location || "").trim(),
          furnishing: ["Fully Furnished", "Semi Furnished", "Unfurnished"].includes(ai.furnishing)
            ? ai.furnishing
            : "",
          preferences: ["male", "female", "couple", "student", "professional", "any"].includes(ai.preferences)
            ? ai.preferences
            : "",
          amenities: validAmenities,
        },
        explanation: ai.explanation,
        source: "gemini",
      };
    }
  } catch (err) {
    console.warn("Gemini natural search fallback:", err.message);
  }

  return fallbackNaturalSearch(cleanQuery);
}

export async function parseReceiptImage({ imageBase64, mimeType }) {
  if (!env.gemini.apiKey) {
    return { error: "AI receipt scanning is not configured yet (missing GEMINI_API_KEY on server)." };
  }

  const prompt = `Read this bill or receipt image and extract the expense details for a shared flat expense tracker.
Allowed category values: "Rent", "Utilities", "Groceries", "Internet", "Other".
Return JSON with:
- amount: positive number (grand total paid)
- category: one of the allowed categories
- description: concise 2-6 word label (e.g. "BigBasket Groceries", "ACT Fibernet WiFi", "Electricity Bill")
- note: brief 1-sentence confirmation of what was detected.`;

  const responseSchema = {
    type: "OBJECT",
    properties: {
      amount: { type: "NUMBER" },
      category: { type: "STRING" },
      description: { type: "STRING" },
      note: { type: "STRING" },
    },
    required: ["amount", "category", "description", "note"],
  };

  const parts = [
    { text: prompt },
    {
      inlineData: {
        mimeType: mimeType || "image/jpeg",
        data: imageBase64,
      },
    },
  ];

  let ai = null;
  try {
    ai = await callGeminiJson({ prompt, responseSchema, parts, timeoutMs: 25000 });
  } catch (err) {
    console.warn("Gemini receipt scan error:", err.message);
    const msg = String(err?.message || "");
    if (err?.name === "AbortError" || msg.toLowerCase().includes("abort")) {
      return { error: "AI scanner timed out. Please try again with a clearer photo." };
    }
    if (msg.includes("API 401") || msg.includes("API 403")) {
      return { error: "Server GEMINI_API_KEY is invalid or lacks Gemini API permission." };
    }
    if (msg.includes("API 429")) {
      return { error: "AI scanner quota/rate limit reached. Please wait a minute and try again." };
    }
    if (msg.includes("API 404") || msg.includes("API 400")) {
      return { error: `AI model error: ${msg}` };
    }
    return { error: "Could not reach AI scanner right now. Please try again or enter the amount manually." };
  }

  if (!ai || !Number.isFinite(Number(ai.amount)) || Number(ai.amount) <= 0) {
    return { error: "Could not detect a clear bill total from this photo. Try a clearer, well-lit shot." };
  }

  const allowedCategories = ["Rent", "Utilities", "Groceries", "Internet", "Other"];
  return {
    amount: Math.round(Number(ai.amount) * 100) / 100,
    category: allowedCategories.includes(ai.category) ? ai.category : "Other",
    description: String(ai.description || "Shared Expense").slice(0, 120),
    note: String(ai.note || "Receipt scanned with AI"),
    source: "gemini",
  };
}

function fallbackListingDraft(input, localStats) {
  const loc = String(input.location || "Prime Area").trim();
  const shortLoc = loc.split(",")[0].trim() || loc;
  const furn = input.furnishing ? `${input.furnishing} ` : "";
  const prefMap = {
    male: "male flatmate",
    female: "female flatmate",
    couple: "couple",
    student: "student",
    professional: "working professional",
  };
  const prefText = prefMap[input.preferences] || "easy-going flatmate";
  const amenitiesList = Array.isArray(input.amenities) ? input.amenities : [];
  const rulesList = Array.isArray(input.houseRules) ? input.houseRules : [];

  const title = `${furn}Room in ${shortLoc}${amenitiesList.includes("AC") ? " with AC" : ""}`.trim();

  const lines = [
    `Spacious ${furn.toLowerCase()}room available in ${loc}, ideal for a ${prefText}.`,
  ];
  if (amenitiesList.length > 0) {
    lines.push(`Includes ${amenitiesList.join(", ")}.`);
  }
  if (rulesList.length > 0) {
    lines.push(`House preferences: ${rulesList.join(", ")}.`);
  }
  lines.push("Well-connected neighborhood with daily essentials nearby. Message to schedule a visit!");

  const suggestedMinRent = localStats?.minRent || Number(input.rent) || 8000;
  const suggestedMaxRent = localStats?.maxRent || Number(input.rent) || 15000;
  const pricingTip = localStats?.sampleCount
    ? `Based on ${localStats.sampleCount} active listings near ${shortLoc}, rents average ₹${localStats.avgRent.toLocaleString()}/mo.`
    : "Add photos and clear deposit details to attract faster inquiries.";

  return {
    title: title.slice(0, 100),
    description: lines.join(" "),
    suggestedMinRent,
    suggestedMaxRent,
    pricingTip,
    source: "smart-local",
  };
}

export async function generateListingDraft(input, localStats) {
  const prompt = `Write a catchy, trustworthy rental room listing for Roomie Finder (India) and suggest a fair rent range.
Details:
- Location: ${input.location || "Not specified"}
- Entered Rent: ${input.rent ? `₹${input.rent}/mo` : "Not entered yet"}
- Furnishing: ${input.furnishing || "Not specified"}
- Preference: ${input.preferences || "Any"}
- Amenities: ${(input.amenities || []).join(", ") || "None specified"}
- House Rules: ${(input.houseRules || []).join(", ") || "Standard"}
- Local Market Stats: ${localStats ? `${localStats.sampleCount} rooms, avg ₹${localStats.avgRent}, range ₹${localStats.minRent}–₹${localStats.maxRent}` : "No local comps yet"}

Return JSON with:
- title: crisp 5-9 word title (no emojis, max 80 chars)
- description: friendly, clear 2-3 sentence description highlighting location, amenities, and ideal roommate
- suggestedMinRent: integer INR
- suggestedMaxRent: integer INR
- pricingTip: 1 concise sentence advising on rent/deposit competitiveness.`;

  const responseSchema = {
    type: "OBJECT",
    properties: {
      title: { type: "STRING" },
      description: { type: "STRING" },
      suggestedMinRent: { type: "INTEGER" },
      suggestedMaxRent: { type: "INTEGER" },
      pricingTip: { type: "STRING" },
    },
    required: ["title", "description", "suggestedMinRent", "suggestedMaxRent", "pricingTip"],
  };

  try {
    const ai = await callGeminiJson({ prompt, responseSchema });
    if (ai && ai.title && ai.description) {
      return {
        title: String(ai.title).slice(0, 100),
        description: String(ai.description).slice(0, 1200),
        suggestedMinRent: Number(ai.suggestedMinRent) || localStats?.minRent || 8000,
        suggestedMaxRent: Number(ai.suggestedMaxRent) || localStats?.maxRent || 15000,
        pricingTip: String(ai.pricingTip || ""),
        source: "gemini",
      };
    }
  } catch (err) {
    console.warn("Gemini listing draft fallback:", err.message);
  }

  return fallbackListingDraft(input, localStats);
}
