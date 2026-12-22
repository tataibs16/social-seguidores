import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { getRecentWebhooks } from "../lib/webhook-log";

const router: IRouter = Router();

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const expected = process.env.ADMIN_PASSWORD;
  const provided = req.header("x-admin-password");
  if (!expected) {
    res.status(500).json({ error: "Admin password not configured on server" });
    return;
  }
  if (!provided || provided !== expected) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
}

// GET /api/admin/webhook-log?limit=20
router.get("/admin/webhook-log", requireAdmin, (req, res) => {
  const limit = Math.max(1, Math.min(50, Number(req.query.limit) || 20));
  res.json({ entries: getRecentWebhooks(limit) });
});

export default router;
