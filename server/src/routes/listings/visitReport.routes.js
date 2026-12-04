import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/db.js";
import { requireAuth } from "../../middleware/auth.js";
import { asyncHandler, HttpError } from "../../middleware/errorHandler.js";
import { sendVisitRequestEmail } from "../../services/email.service.js";
import {
  serializeConversation,
  serializeMessage,
} from "../../utils/serializers.js";

const router = Router();

const reportListingSchema = z.object({
  reason: z.enum([
    "Fake or scam listing",
    "Wrong price or location",
    "Already rented",
    "Inappropriate content",
    "Other",
  ]),
  details: z.string().max(500).optional().default(""),
});

const visitRequestSchema = z.object({
  visitDate: z.string().datetime(),
  note: z.string().max(400).optional().default(""),
});

const updateVisitStatusSchema = z.object({
  status: z.enum(["accepted", "declined"]),
});

router.get(
  "/visits/mine",
  requireAuth,
  asyncHandler(async (req, res) => {
    const [incoming, outgoing] = await Promise.all([
      prisma.visitRequest.findMany({
        where: { ownerId: req.user.id },
        include: {
          listing: { select: { id: true, title: true, location: true } },
          requester: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      prisma.visitRequest.findMany({
        where: { requesterId: req.user.id },
        include: {
          listing: { select: { id: true, title: true, location: true } },
          owner: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
    ]);
    res.json({ incoming, outgoing });
  })
);

router.patch(
  "/visits/:visitId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { status } = updateVisitStatusSchema.parse(req.body);
    const visit = await prisma.visitRequest.findUnique({
      where: { id: req.params.visitId },
      include: { listing: { select: { title: true } } },
    });
    if (!visit || visit.ownerId !== req.user.id) {
      throw new HttpError(404, "Visit request not found or unauthorized");
    }

    const updated = await prisma.visitRequest.update({
      where: { id: req.params.visitId },
      data: { status },
    });

    await prisma.notification.create({
      data: {
        userId: visit.requesterId,
        type: "visit_status",
        title: `Visit ${status === "accepted" ? "Accepted ✓" : "Declined"}`,
        body: `Your visit request for "${visit.listing?.title || "Room"}" was ${status}.`,
        link: `/profile`,
      },
    });
    req.app.get("io")?.to(`user:${visit.requesterId}`).emit("notification:new");

    res.json({ visit: updated });
  })
);

router.post(
  "/:id/report",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { reason, details } = reportListingSchema.parse(req.body);
    const listing = await prisma.listing.findUnique({
      where: { id: req.params.id },
      select: { id: true },
    });
    if (!listing) {
      throw new HttpError(404, "Listing not found");
    }

    const report = await prisma.report.upsert({
      where: {
        listingId_reporterId: {
          listingId: req.params.id,
          reporterId: req.user.id,
        },
      },
      create: {
        listingId: req.params.id,
        reporterId: req.user.id,
        reason,
        details,
      },
      update: { reason, details },
    });

    res.status(201).json({ report });
  })
);

router.post(
  "/:id/visit",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { visitDate, note } = visitRequestSchema.parse(req.body);
    const listing = await prisma.listing.findUnique({
      where: { id: req.params.id },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
    });
    if (!listing) {
      throw new HttpError(404, "Listing not found");
    }
    if (listing.isAvailable === false) {
      throw new HttpError(400, "This room has already been rented and is no longer accepting visits.");
    }
    if (listing.userId === req.user.id) {
      throw new HttpError(400, "Cannot request a visit on your own listing");
    }
    if (new Date(visitDate) <= new Date()) {
      throw new HttpError(400, "Visit date must be in the future.");
    }

    const formattedDate = new Date(visitDate).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });

    let conversation = await prisma.conversation.findFirst({
      where: {
        listingId: listing.id,
        OR: [
          { user1Id: req.user.id, user2Id: listing.userId },
          { user1Id: listing.userId, user2Id: req.user.id },
        ],
      },
      include: { listing: { select: { title: true, isAvailable: true } } },
    });

    if (!conversation) {
      conversation = await prisma.conversation.create({
        data: {
          listingId: listing.id,
          user1Id: req.user.id,
          user2Id: listing.userId,
        },
        include: { listing: { select: { title: true, isAvailable: true } } },
      });
    }

    const messageText = `📅 Visit Request for "${listing.title}" on ${formattedDate}${
      note ? ` — "${note}"` : ""
    }`;

    const [visit, message, updatedConv] = await prisma.$transaction([
      prisma.visitRequest.create({
        data: {
          listingId: listing.id,
          requesterId: req.user.id,
          ownerId: listing.userId,
          visitDate: new Date(visitDate),
          note,
        },
      }),
      prisma.message.create({
        data: {
          conversationId: conversation.id,
          senderId: req.user.id,
          text: messageText,
        },
      }),
      prisma.conversation.update({
        where: { id: conversation.id },
        data: { updatedAt: new Date() },
        include: { listing: { select: { title: true, isAvailable: true } } },
      }),
    ]);

    const io = req.app.get("io");
    await prisma.notification.create({
      data: {
        userId: listing.userId,
        type: "visit_request",
        title: "New Room Visit Request",
        body: `${req.user.name || "A user"} requested to visit "${listing.title}" on ${formattedDate}`,
        link: "/profile",
      },
    });
    if (io) {
      io.to(`conversation:${conversation.id}`).emit(
        "new_message",
        serializeMessage(message)
      );
      io.to(`user:${req.user.id}`)
        .to(`user:${listing.userId}`)
        .emit("conversation_updated", serializeConversation(updatedConv));
      io.to(`user:${listing.userId}`).emit("unread_updated");
      io.to(`user:${listing.userId}`).emit("notification:new");
    }

    if (listing.user?.email) {
      sendVisitRequestEmail({
        toEmail: listing.user.email,
        toName: listing.user.name,
        requesterName: req.user.name || "A renter",
        listingTitle: listing.title,
        visitDate,
        note,
        conversationId: conversation.id,
        appUrl: req.headers.origin,
      }).catch((err) => console.error("Visit email failed:", err.message));
    }

    res.status(201).json({ visit, conversationId: conversation.id });
  })
);

export default router;
