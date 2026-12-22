import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { unsubscribeLead, resubscribeLead, unsubscribeLeadByEmail, getLeadStatusByEmail } from "../lib/leads-store";

const router: IRouter = Router();

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const expected = process.env.ADMIN_PASSWORD;
  const provided = req.header("x-admin-password");
  if (!expected) { res.status(500).json({ error: "Admin password not configured" }); return; }
  if (!provided || provided !== expected) { res.status(401).json({ error: "Unauthorized" }); return; }
  next();
}

// GET /api/unsubscribe?lid=<leadId> — public, linked from sequence emails.
// Sets unsubscribedAt and returns a confirmation HTML page.
router.get("/unsubscribe", async (req, res) => {
  const lid = typeof req.query.lid === "string" ? req.query.lid.trim() : "";
  if (!lid) {
    res.status(400).send(confirmationPage("Invalid unsubscribe link.", false));
    return;
  }
  try {
    await unsubscribeLead(lid);
    res.send(confirmationPage("You've been unsubscribed.", true));
  } catch (_err) {
    res.status(500).send(confirmationPage("Something went wrong. Please try again.", false));
  }
});

// POST /api/admin/leads/:id/unsubscribe — admin only.
router.post("/admin/leads/:id/unsubscribe", requireAdmin, async (req, res) => {
  const id = String(req.params.id);
  try {
    await unsubscribeLead(id);
    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Failed to unsubscribe lead");
    res.status(500).json({ error: "Failed to unsubscribe lead" });
  }
});

// GET /api/admin/leads/status-by-email?email=... — admin only. Returns seq status for an email.
router.get("/admin/leads/status-by-email", requireAdmin, async (req, res) => {
  const email = typeof req.query.email === "string" ? req.query.email.trim() : "";
  if (!email) { res.status(400).json({ error: "email required" }); return; }
  try {
    const status = await getLeadStatusByEmail(email);
    res.json(status ?? { sequenceStep: 0, unsubscribedAt: null });
  } catch (err) {
    req.log.error({ err }, "Failed to get lead status");
    res.status(500).json({ error: "Failed to get lead status" });
  }
});

// POST /api/admin/leads/unsubscribe-by-email — admin only. Unsubscribes by customer email.
router.post("/admin/leads/unsubscribe-by-email", requireAdmin, async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim() : "";
  if (!email) { res.status(400).json({ error: "email required" }); return; }
  try {
    await unsubscribeLeadByEmail(email);
    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Failed to unsubscribe lead by email");
    res.status(500).json({ error: "Failed to unsubscribe lead" });
  }
});

// POST /api/admin/leads/:id/resubscribe — admin only.
router.post("/admin/leads/:id/resubscribe", requireAdmin, async (req, res) => {
  const id = String(req.params.id);
  try {
    await resubscribeLead(id);
    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Failed to resubscribe lead");
    res.status(500).json({ error: "Failed to resubscribe lead" });
  }
});

function confirmationPage(message: string, success: boolean): string {
  const color = success ? "#6ee7b7" : "#f87171";
  const icon = success ? "✓" : "✕";
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Follow-me — Email Preferences</title>
  <style>
    body { margin: 0; background: #0f0922; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
           display: flex; align-items: center; justify-content: center; min-height: 100vh; }
    .card { background: #1a1033; border: 1px solid rgba(139,92,246,0.25); border-radius: 16px;
            padding: 40px 36px; max-width: 400px; width: 90%; text-align: center; }
    .icon { font-size: 40px; margin-bottom: 16px; }
    h1 { color: #fff; font-size: 20px; font-weight: 700; margin: 0 0 10px; }
    p { color: rgba(255,255,255,0.55); font-size: 14px; line-height: 1.6; margin: 0; }
    .status { font-size: 28px; color: ${color}; font-weight: 800; margin-bottom: 8px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">📧</div>
    <div class="status">${icon}</div>
    <h1>${message}</h1>
    <p>You will no longer receive follow-up emails from Follow-me.<br>
       If this was a mistake, please reply to any of our emails and we'll re-add you.</p>
  </div>
</body>
</html>`;
}

export default router;
