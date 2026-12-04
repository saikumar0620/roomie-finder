import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/db.js";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";

const router = Router();
router.use(requireAuth);

const saveSearchSchema = z.object({
  label: z.string().trim().min(1).max(120),
  filters: z.record(z.any()),
});

router.get(
  "/saved-searches",
  asyncHandler(async (req, res) => {
    const searches = await prisma.savedSearch.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    res.json({ searches });
  })
);

router.post(
  "/saved-searches",
  asyncHandler(async (req, res) => {
    const { label, filters } = saveSearchSchema.parse(req.body);
    const search = await prisma.savedSearch.create({
      data: {
        userId: req.user.id,
        label,
        filters,
      },
    });
    res.status(201).json({ search });
  })
);

router.delete(
  "/saved-searches/:id",
  asyncHandler(async (req, res) => {
    const deleted = await prisma.savedSearch.deleteMany({
      where: { id: req.params.id, userId: req.user.id },
    });
    if (deleted.count === 0) {
      throw new HttpError(404, "Saved search not found");
    }
    res.json({ ok: true });
  })
);

router.get(
  "/notifications",
  asyncHandler(async (req, res) => {
    const [notifications, unreadCount] = await prisma.$transaction([
      prisma.notification.findMany({
        where: { userId: req.user.id },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      prisma.notification.count({
        where: { userId: req.user.id, isRead: false },
      }),
    ]);
    res.json({ notifications, unreadCount });
  })
);

router.post(
  "/notifications/read-all",
  asyncHandler(async (req, res) => {
    await prisma.notification.updateMany({
      where: { userId: req.user.id, isRead: false },
      data: { isRead: true },
    });
    res.json({ ok: true });
  })
);

router.patch(
  "/notifications/:id/read",
  asyncHandler(async (req, res) => {
    const updated = await prisma.notification.updateMany({
      where: { id: req.params.id, userId: req.user.id },
      data: { isRead: true },
    });
    if (updated.count === 0) {
      throw new HttpError(404, "Notification not found");
    }
    res.json({ ok: true });
  })
);

export default router;
