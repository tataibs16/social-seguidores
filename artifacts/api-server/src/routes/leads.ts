import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { upsertLead, findUnconvertedLeads } from "../lib/leads-store";

const router: IRouter = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const expected = process.env.ADMIN_PASSWORD;
  const provided = req.header("x-admin-password");
  if (!expected) { res.status(500).json({ error: "Admin password not configured" }); return; }
  if (!provided || provided !== expected) { res.status(401).json({ error: "Unauthorized" }); return; }
  next();
}

// POST /api/leads — public. Captures email+handle before checkout.
router.post("/leads", async (req, res) => {
  const body = req.body as {
    email?: unknown;
    instagramUsername?: unknown;
    planSlug?: unknown;
    planName?: unknown;
    utm?: unknown;
  };

  const email = String(body.email ?? "").trim().toLowerCase();
  const instagramUsername = String(body.instagramUsername ?? "").trim().replace(/^@+/, "");
  const planSlug = body.planSlug ? String(body.planSlug).trim() : undefined;
  const planName = body.planName ? String(body.planName).trim() : undefined;
  const utm =
    body.utm && typeof body.utm === "object" && !Array.isArray(body.utm)
      ? sanitizeUtm(body.utm as Record<string, unknown>)
      : undefined;

  if (!email || !EMAIL_RE.test(email)) {
    res.status(400).json({ error: "Valid email required" });
    return;
  }
  if (!instagramUsername) {
    res.status(400).json({ error: "instagramUsername required" });
    return;
  }

  try {
    const lead = await upsertLead({ email, instagramUsername, planSlug, planName, utm });
    res.json({ ok: true, id: lead.id });
  } catch (err) {
    req.log.error({ err }, "Failed to upsert lead");
    res.status(500).json({ error: "Failed to save lead" });
  }
});

// GET /api/admin/leads — admin only. Returns unconverted leads for the tab.
router.get("/admin/leads", requireAdmin, async (req, res) => {
  try {
    const leads = await findUnconvertedLeads();
    res.json({ leads });
  } catch (err) {
    req.log.error({ err }, "Failed to fetch leads");
    res.status(500).json({ error: "Failed to fetch leads" });
  }
});

function sanitizeUtm(raw: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!/^utm_[a-z0-9_]{1,50}$/i.test(k)) continue;
    if (typeof v !== "string") continue;
    const trimmed = v.trim().slice(0, 200);
    if (trimmed) out[k.toLowerCase()] = trimmed;
  }
  return Object.keys(out).length > 0 ? out : {};
}

export default router;
