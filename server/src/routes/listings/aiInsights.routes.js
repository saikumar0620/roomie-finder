import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/db.js";
import { asyncHandler, HttpError } from "../../middleware/errorHandler.js";
import { requireAuth } from "../../middleware/auth.js";
import { aiLimiter } from "../../middleware/rateLimit.js";
import {
  analyzeListingDeal,
  parseNaturalSearchQuery,
  generateListingDraft,
} from "../../services/ai.service.js";

const router = Router();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

async function getLocalComps(listing) {
  let comps = [];

  if (listing.latitude !== null && listing.longitude !== null) {
    const dLat = 5 / 111.045;
    const dLng =
      5 / (111.045 * Math.max(Math.cos((listing.latitude * Math.PI) / 180), 0.01));

    comps = await prisma.listing.findMany({
      where: {
        id: { not: listing.id },
        isAvailable: true,
        latitude: { gte: listing.latitude - dLat, lte: listing.latitude + dLat },
        longitude: { gte: listing.longitude - dLng, lte: listing.longitude + dLng },
      },
      select: { rent: true },
      take: 15,
    });
  }

  if (comps.length < 2 && listing.location) {
    const cityPart = listing.location.split(",")[0]?.trim();
    if (cityPart) {
      comps = await prisma.listing.findMany({
        where: {
          id: { not: listing.id },
          isAvailable: true,
          location: { contains: cityPart, mode: "insensitive" },
        },
        select: { rent: true },
        take: 15,
      });
    }
  }

  if (comps.length === 0) {
    return {
      sampleCount: 1,
      avgRent: listing.rent,
      minRent: listing.rent,
      maxRent: listing.rent,
    };
  }

  const rents = comps.map((c) => c.rent);
  const sum = rents.reduce((a, b) => a + b, 0);
  return {
    sampleCount: rents.length,
    avgRent: Math.round(sum / rents.length),
    minRent: Math.min(...rents),
    maxRent: Math.max(...rents),
  };
}

const aiSearchSchema = z.object({
  query: z.string().trim().min(2).max(240),
});

const aiDraftSchema = z.object({
  location: z.string().trim().max(150).optional().default(""),
  rent: z.union([z.string(), z.number()]).optional(),
  furnishing: z.string().max(60).optional().default(""),
  preferences: z.string().max(60).optional().default(""),
  amenities: z.array(z.string()).optional().default([]),
  houseRules: z.array(z.string()).optional().default([]),
});

router.post(
  "/ai-search",
  aiLimiter,
  asyncHandler(async (req, res) => {
    const { query } = aiSearchSchema.parse(req.body);
    const result = await parseNaturalSearchQuery(query);
    res.json(result);
  })
);

router.post(
  "/ai-draft",
  requireAuth,
  aiLimiter,
  asyncHandler(async (req, res) => {
    const input = aiDraftSchema.parse(req.body);
    let localStats = null;

    if (input.location) {
      const cityPart = input.location.split(",")[0]?.trim();
      if (cityPart) {
        const comps = await prisma.listing.findMany({
          where: {
            isAvailable: true,
            location: { contains: cityPart, mode: "insensitive" },
          },
          select: { rent: true },
          take: 15,
        });
        if (comps.length > 0) {
          const rents = comps.map((c) => c.rent);
          localStats = {
            sampleCount: rents.length,
            avgRent: Math.round(rents.reduce((a, b) => a + b, 0) / rents.length),
            minRent: Math.min(...rents),
            maxRent: Math.max(...rents),
          };
        }
      }
    }

    const draft = await generateListingDraft(input, localStats);
    res.json({ draft });
  })
);

router.get(
  "/:id/ai-insights",
  aiLimiter,
  asyncHandler(async (req, res) => {
    const listing = await prisma.listing.findUnique({
      where: { id: req.params.id },
    });
    if (!listing) {
      throw new HttpError(404, "Listing not found");
    }

    const isFresh =
      listing.aiInsights &&
      listing.aiAnalyzedAt &&
      Date.now() - new Date(listing.aiAnalyzedAt).getTime() < CACHE_TTL_MS;

    if (isFresh) {
      return res.json({ insights: listing.aiInsights, cached: true });
    }

    const localStats = await getLocalComps(listing);
    const insights = await analyzeListingDeal(listing, localStats);

    await prisma.listing.update({
      where: { id: listing.id },
      data: {
        aiInsights: insights,
        aiAnalyzedAt: new Date(),
      },
    });

    res.json({ insights, cached: false });
  })
);

export default router;
