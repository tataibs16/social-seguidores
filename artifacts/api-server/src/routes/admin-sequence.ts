import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { runSequenceBackfill, sendSequenceTestEmail } from "../lib/cart-recovery";
import { sendUpsellTestEmail } from "../lib/upsell-sequences";
import { db, leadsTable } from "@workspace/db";
import { sql } from "drizzle-orm";
import { logger } from "../lib/logger";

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

// POST /api/admin/email-sequence/backfill
// Sends sequence day 1 to all unconverted leads (step=0, >24h old).
// Optional body: { delayMs?: number } — default 400ms between sends.
router.post("/admin/email-sequence/backfill", requireAdmin, async (req, res) => {
  const delayMs = typeof req.body?.delayMs === "number" ? req.body.delayMs : 400;

  try {
    const result = await runSequenceBackfill(delayMs);
    res.json({ ok: true, ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({ ok: false, error: msg });
  }
});

// GET /api/admin/email-sequence/stats
// Returns a breakdown of where leads are in the 30-day sequence.
router.get("/admin/email-sequence/stats", requireAdmin, async (_req, res) => {
  try {
    const rows = await db
      .select({
        sequenceStep: leadsTable.sequenceStep,
        converted: leadsTable.convertedAt,
      })
      .from(leadsTable);

    const buckets: Record<string, number> = {
      converted: 0,
      not_started: 0,
      in_progress: 0,
      completed: 0,
    };

    const stepCounts: Record<number, number> = {};

    for (const row of rows) {
      if (row.converted) {
        buckets.converted++;
        continue;
      }
      const step = row.sequenceStep;
      stepCounts[step] = (stepCounts[step] ?? 0) + 1;
      if (step === 0) buckets.not_started++;
      else if (step >= 30) buckets.completed++;
      else buckets.in_progress++;
    }

    const eligibleNow = await db
      .select({ id: leadsTable.id })
      .from(leadsTable)
      .where(
        sql`
          ${leadsTable.convertedAt} IS NULL
          AND ${leadsTable.sequenceStep} < 30
          AND ${leadsTable.recoveryEmailSentAt} IS NOT NULL
          AND (
            (${leadsTable.sequenceStep} = 0 AND ${leadsTable.recoveryEmailSentAt} < NOW() - INTERVAL '24 hours')
            OR
            (${leadsTable.sequenceStep} > 0 AND ${leadsTable.sequenceLastSentAt} < NOW() - INTERVAL '24 hours')
          )
        `,
      );

    res.json({
      ok: true,
      totals: buckets,
      eligible_for_next_send: eligibleNow.length,
      step_distribution: stepCounts,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({ ok: false, error: msg });
  }
});

// POST /api/admin/email-sequence/test
// Body: { email, handle?, step } — step 1-30 = single email, step 0 = all 30 (background, 5s apart)
router.post("/admin/email-sequence/test", requireAdmin, async (req, res) => {
  const body = req.body as { email?: unknown; handle?: unknown; step?: unknown; delayMs?: unknown };
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const handle = typeof body.handle === "string" ? body.handle.trim().replace(/^@+/, "") : "";
  const stepRaw = typeof body.step === "number" ? body.step : parseInt(String(body.step ?? "1"), 10);
  const delayMs = typeof body.delayMs === "number" ? body.delayMs : 5000;

  if (!email) {
    res.status(400).json({ ok: false, error: "email is required" });
    return;
  }

  if (stepRaw === 0) {
    // Fire-and-forget: send all 30 in background with delayMs between each
    void (async () => {
      for (let i = 1; i <= 30; i++) {
        try {
          await sendSequenceTestEmail(i, email, handle || email.split("@")[0]);
        } catch (e) {
          logger.warn({ step: i, email, err: e }, "Sequence test: send failed");
        }
        if (i < 30) await new Promise<void>(r => setTimeout(r, delayMs));
      }
      logger.info({ email, total: 30 }, "Sequence test: all 30 sent");
    })();
    res.json({ ok: true, background: true, total: 30, delayMs });
    return;
  }

  if (isNaN(stepRaw) || stepRaw < 1 || stepRaw > 30) {
    res.status(400).json({ ok: false, error: "step must be 1–30, or 0 for all" });
    return;
  }

  const result = await sendSequenceTestEmail(stepRaw, email, handle || email.split("@")[0]);
  res.json({ ok: result.success, subject: result.subject, error: result.error });
});

// POST /api/admin/upsell-sequence/test
// Body: { sequenceType: "up5"|"up6", email, handle?, step }
router.post("/admin/upsell-sequence/test", requireAdmin, async (req, res) => {
  const body = req.body as { sequenceType?: unknown; email?: unknown; handle?: unknown; step?: unknown };
  const sequenceType = body.sequenceType === "up6" ? "up6" : "up5";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const handle = typeof body.handle === "string" ? body.handle.trim().replace(/^@+/, "") : "";
  const stepRaw = typeof body.step === "number" ? body.step : parseInt(String(body.step ?? "1"), 10);

  if (!email) {
    res.status(400).json({ ok: false, error: "email is required" });
    return;
  }
  if (isNaN(stepRaw) || stepRaw < 1 || stepRaw > 60) {
    res.status(400).json({ ok: false, error: "step must be 1–60" });
    return;
  }

  const result = await sendUpsellTestEmail(sequenceType, stepRaw, email, handle || undefined);
  res.json({ ok: result.success, subject: result.subject, error: result.error });
});

export default router;
