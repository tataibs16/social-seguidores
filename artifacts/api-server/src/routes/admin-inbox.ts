import {
  Router,
  type IRouter,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import {
  getAllReplies,
  getRepliesByOrder,
  countUnreadReplies,
  markReplyRead,
  markAllRepliesRead,
} from "../lib/email-replies-store.js";
import { pollGmailInbox } from "../lib/gmail-inbox.js";

const router: IRouter = Router();

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (adminPassword && req.header("x-admin-password") !== adminPassword) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
}

// GET /api/admin/inbox — list all replies, newest first
router.get("/admin/inbox", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 100), 200);
  const offset = Number(req.query.offset ?? 0);
  const [replies, unread] = await Promise.all([
    getAllReplies(limit, offset),
    countUnreadReplies(),
  ]);
  res.json({ replies, unread });
});

// GET /api/admin/inbox/order/:orderId — replies for a specific order
router.get("/admin/inbox/order/:orderId", requireAdmin, async (req, res) => {
  const replies = await getRepliesByOrder(String(req.params.orderId));
  res.json({ replies });
});

// GET /api/admin/inbox/unread — just the unread count (lightweight poll)
router.get("/admin/inbox/unread", requireAdmin, async (_req, res) => {
  const unread = await countUnreadReplies();
  res.json({ unread });
});

// POST /api/admin/inbox/:id/read — mark one reply as read
router.post("/admin/inbox/:id/read", requireAdmin, async (req, res) => {
  await markReplyRead(String(req.params.id));
  res.json({ ok: true });
});

// POST /api/admin/inbox/read-all — mark all as read
router.post("/admin/inbox/read-all", requireAdmin, async (_req, res) => {
  await markAllRepliesRead();
  res.json({ ok: true });
});

// POST /api/admin/inbox/poll — manual trigger
router.post("/admin/inbox/poll", requireAdmin, async (_req, res) => {
  void pollGmailInbox();
  res.json({ ok: true, message: "Poll triggered" });
});

export default router;
