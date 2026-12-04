import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/db.js";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { buildPaginationMeta, parsePagination } from "../utils/pagination.js";
import { serializeListing } from "../utils/serializers.js";
import { queryNearbyListings } from "./listings/nearbyQuery.js";
import visitReportRoutes from "./listings/visitReport.routes.js";
import aiInsightsRoutes from "./listings/aiInsights.routes.js";

const router = Router();

const amenitiesField = z
  .union([z.array(z.string().trim()), z.string()])
  .optional()
  .transform((val) => {
    if (!val) return [];
    if (Array.isArray(val)) return val.filter(Boolean);
    return val
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  });

const optionalCoord = (min, max) =>
  z.preprocess(
    (val) => (val === null || val === undefined || val === "" ? null : val),
    z.coerce.number().min(min).max(max).nullable().optional()
  );

const optionalInt = z.preprocess(
  (val) => (val === null || val === undefined || val === "" ? null : val),
  z.coerce.number().int().min(0).nullable().optional()
);

const optionalDate = z.preprocess(
  (val) => (val === null || val === undefined || val === "" ? null : val),
  z.string().nullable().optional()
);

const listingCreateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  rent: z.coerce.number().int().min(0),
  location: z.string().trim().min(1).max(200),
  latitude: optionalCoord(-90, 90),
  longitude: optionalCoord(-180, 180),
  description: z.string().max(3000).optional().default(""),
  preferences: z.string().max(200).optional().default(""),
  deposit: optionalInt,
  availableFrom: optionalDate,
  furnishing: z.string().max(50).optional().default(""),
  houseRules: z.array(z.string().trim()).optional().default([]),
  amenities: amenitiesField,
  images: z
    .array(z.string().trim())
    .max(5, "Maximum 5 images allowed")
    .optional()
    .default([]),
  isAvailable: z.boolean().optional().default(true),
});

const listingUpdateSchema = listingCreateSchema.partial();

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query, {
      defaultLimit: 6,
      maxLimit: 50,
    });

    const minRent =
      req.query.minRent !== undefined && req.query.minRent !== ""
        ? Number(req.query.minRent)
        : null;
    const maxRent =
      req.query.maxRent !== undefined && req.query.maxRent !== ""
        ? Number(req.query.maxRent)
        : null;

    if (minRent !== null && (!Number.isFinite(minRent) || minRent < 0)) {
      throw new HttpError(400, "Invalid minRent");
    }
    if (maxRent !== null && (!Number.isFinite(maxRent) || maxRent < 0)) {
      throw new HttpError(400, "Invalid maxRent");
    }
    if (minRent !== null && maxRent !== null && minRent > maxRent) {
      throw new HttpError(400, "minRent cannot be greater than maxRent");
    }

    const hasLat = req.query.lat !== undefined && req.query.lat !== "";
    const hasLng = req.query.lng !== undefined && req.query.lng !== "";
    if (hasLat && hasLng) {
      const result = await queryNearbyListings({
        query: req.query,
        page,
        limit,
        skip,
      });
      return res.json(result);
    }

    const where = { isAvailable: true };
    if (req.query.minRent || req.query.maxRent) {
      where.rent = {};
      if (req.query.minRent) where.rent.gte = Number(req.query.minRent);
      if (req.query.maxRent) where.rent.lte = Number(req.query.maxRent);
    }
    if (req.query.location) {
      where.location = {
        contains: String(req.query.location).trim(),
        mode: "insensitive",
      };
    }
    if (req.query.preferences) {
      where.preferences = String(req.query.preferences).trim();
    }
    if (req.query.furnishing) {
      where.furnishing = String(req.query.furnishing).trim();
    }
    if (req.query.amenities) {
      const amenList = String(req.query.amenities)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (amenList.length > 0) {
        where.amenities = { hasEvery: amenList };
      }
    }
    if (req.query.verifiedOnly === "true") {
      where.user = { isVerified: true };
    }

    const [rows, total] = await prisma.$transaction([
      prisma.listing.findMany({
        where,
        include: { user: { select: { isVerified: true } } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: limit,
        skip,
      }),
      prisma.listing.count({ where }),
    ]);

    const pagination = buildPaginationMeta({ page, limit, total });
    res.set("Cache-Control", "public, max-age=0, must-revalidate");
    res.json({
      documents: rows.map(serializeListing),
      nextPage: pagination.nextPage,
      pagination,
    });
  })
);

router.use(visitReportRoutes);

router.get(
  "/mine",
  requireAuth,
  asyncHandler(async (req, res) => {
    const listings = await prisma.listing.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: "desc" },
    });
    res.json({ listings: listings.map(serializeListing) });
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const listing = await prisma.listing.findUnique({
      where: { id: req.params.id },
      include: {
        user: {
          select: {
            name: true,
            isVerified: true,
            profile: { select: { name: true, avatarUrl: true } },
          },
        },
      },
    });
    if (!listing) {
      throw new HttpError(404, "Listing not found");
    }

    const lastMsg = await prisma.message.findFirst({
      where: { senderId: listing.userId },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });

    let ownerResponseLabel = "New host";
    if (lastMsg) {
      const hoursAgo =
        (Date.now() - new Date(lastMsg.createdAt).getTime()) / 3600000;
      ownerResponseLabel =
        hoursAgo <= 24 ? "Active today" : "Replies within a few days";
    }

    res.json({
      listing: {
        ...serializeListing(listing),
        ownerResponseLabel,
      },
    });
  })
);

router.post(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = listingCreateSchema.parse(req.body);
    const listing = await prisma.listing.create({
      data: {
        userId: req.user.id,
        title: data.title,
        rent: data.rent,
        location: data.location,
        latitude: data.latitude ?? null,
        longitude: data.longitude ?? null,
        description: data.description,
        preferences: data.preferences,
        deposit: data.deposit ?? null,
        availableFrom: data.availableFrom ? new Date(data.availableFrom) : null,
        furnishing: data.furnishing || "",
        houseRules: data.houseRules || [],
        amenities: data.amenities,
        images: data.images,
        isAvailable: data.isAvailable,
      },
    });
    const serialized = serializeListing(listing);
    const io = req.app.get("io");
    io?.of("/public").emit("listing:created", {
      id: serialized.$id,
      title: serialized.title,
      userId: req.user.id,
      rent: serialized.rent,
      location: serialized.location,
      preferences: serialized.preferences,
      furnishing: serialized.furnishing,
      amenities: serialized.amenities,
      isAvailable: serialized.isAvailable,
    });

    // Notify users with matching saved searches asynchronously
    prisma.savedSearch
      .findMany({ where: { userId: { not: req.user.id } } })
      .then(async (searches) => {
        const matches = searches.filter((s) => {
          const f = s.filters || {};
          if (f.minRent && serialized.rent < Number(f.minRent)) return false;
          if (f.maxRent && serialized.rent > Number(f.maxRent)) return false;
          if (
            f.location &&
            !serialized.location.toLowerCase().includes(String(f.location).trim().toLowerCase())
          ) {
            return false;
          }
          if (f.preferences && serialized.preferences !== f.preferences) return false;
          if (f.furnishing && serialized.furnishing !== f.furnishing) return false;
          return true;
        });
        if (matches.length === 0) return;
        const uniqueUsers = Array.from(new Set(matches.map((m) => m.userId)));
        await prisma.notification.createMany({
          data: uniqueUsers.map((uid) => ({
            userId: uid,
            type: "saved_search",
            title: "New room matches your saved search",
            body: `${serialized.title} in ${serialized.location} (₹${serialized.rent.toLocaleString()}/mo)`,
            link: `/listing/${serialized.$id}`,
          })),
        });
        uniqueUsers.forEach((uid) => {
          io?.to(`user:${uid}`).emit("notification:new");
        });
      })
      .catch((err) => console.error("Saved search notify error:", err.message));

    res.status(201).json({ listing: serialized });
  })
);

router.use(aiInsightsRoutes);

router.patch(
  "/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = listingUpdateSchema.parse(req.body);
    const existing = await prisma.listing.findUnique({
      where: { id: req.params.id },
    });
    if (!existing || existing.userId !== req.user.id) {
      throw new HttpError(404, "Listing not found or unauthorized");
    }

    const updatePayload = {
      ...data,
      ...(data.availableFrom !== undefined
        ? { availableFrom: data.availableFrom ? new Date(data.availableFrom) : null }
        : {}),
      aiInsights: null,
      aiAnalyzedAt: null,
    };

    const updated = await prisma.listing.update({
      where: { id: req.params.id },
      data: updatePayload,
    });
    res.json({ listing: serializeListing(updated) });
  })
);

router.delete(
  "/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    const existing = await prisma.listing.findUnique({
      where: { id: req.params.id },
    });
    if (!existing || existing.userId !== req.user.id) {
      throw new HttpError(404, "Listing not found or unauthorized");
    }
    await prisma.listing.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  })
);

export default router;
