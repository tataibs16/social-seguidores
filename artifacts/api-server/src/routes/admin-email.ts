import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { getOrderById } from "../lib/orders-store";
import { sendCustomEmail, sendCustomEmailViaGmail } from "../lib/email";
import { appendEmailLog, getEmailsByOrderId, getEmailLogById } from "../lib/email-store";
import { enqueueJob, getActiveJobStatus } from "../lib/bulk-email-queue.js";

const router: IRouter = Router();

// Admin gate. Compares x-admin-password header against ADMIN_PASSWORD env.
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

interface SendRequestBody {
  orderIds?: unknown;
  subject?: unknown;
  htmlBodyByOrder?: unknown; // { [orderId]: string } — already-substituted HTML per recipient
  htmlBody?: unknown; // fallback: same HTML for all
  templateId?: unknown;
  sender?: unknown; // "resend" | "gmail"
}

// POST /api/admin/email/send
// Body: {
//   orderIds: string[],
//   subject: string,
//   htmlBodyByOrder: { [orderId]: string },  // OR htmlBody: string
//   templateId?: string,
// }
router.post("/admin/email/send", requireAdmin, async (req, res) => {
  const body = (req.body ?? {}) as SendRequestBody;
  const orderIds = Array.isArray(body.orderIds) ? body.orderIds : [];
  const subject = typeof body.subject === "string" ? body.subject.trim() : "";
  const fallbackHtml = typeof body.htmlBody === "string" ? body.htmlBody : "";
  const perOrderMap =
    body.htmlBodyByOrder && typeof body.htmlBodyByOrder === "object"
      ? (body.htmlBodyByOrder as Record<string, unknown>)
      : {};
  const templateId =
    typeof body.templateId === "string" ? body.templateId : "custom";

  if (orderIds.length === 0) {
    res.status(400).json({ error: "orderIds required" });
    return;
  }
  if (!subject) {
    res.status(400).json({ error: "subject required" });
    return;
  }
  if (!fallbackHtml && Object.keys(perOrderMap).length === 0) {
    res.status(400).json({ error: "htmlBody or htmlBodyByOrder required" });
    return;
  }

  const sender = typeof body.sender === "string" && body.sender === "gmail" ? "gmail" : "resend";

  const results: Array<{
    orderId: string;
    status: "sent" | "failed" | "skipped";
    error?: string;
  }> = [];

  for (const rawId of orderIds) {
    const orderId = String(rawId);
    const order = await getOrderById(orderId);
    if (!order) {
      results.push({ orderId, status: "skipped", error: "Order not found" });
      continue;
    }

    const html =
      typeof perOrderMap[orderId] === "string"
        ? (perOrderMap[orderId] as string)
        : fallbackHtml;
    if (!html) {
      results.push({ orderId, status: "skipped", error: "Empty body for order" });
      continue;
    }

    const sendFn = sender === "gmail" ? sendCustomEmailViaGmail : sendCustomEmail;
    const sendResult = await sendFn(order.customerEmail, subject, html, {
      orderId: order.id,
    });

    try {
      await appendEmailLog({
        orderId: order.id,
        customerEmail: order.customerEmail,
        subject,
        htmlBody: html,
        templateId,
        source: "manual",
        status: sendResult.success ? "sent" : "failed",
        errorMessage: sendResult.error,
      });
    } catch (logErr) {
      req.log.error(
        { err: logErr, orderId: order.id },
        "Failed to persist manual email log",
      );
    }

    results.push({
      orderId: order.id,
      status: sendResult.success ? "sent" : "failed",
      error: sendResult.error,
    });
  }

  const sentCount = results.filter((r) => r.status === "sent").length;
  res.json({ ok: true, sent: sentCount, total: orderIds.length, results });
});

// GET /api/admin/email/history?orderId=...
// POST /api/admin/email/test
// Body: { to: string }
// Sends a quick test email to verify Resend is working.
router.post("/admin/email/test", requireAdmin, async (req, res) => {
  const body = (req.body ?? {}) as { to?: unknown };
  const to = typeof body.to === "string" ? body.to.trim() : "";
  if (!to) {
    res.status(400).json({ error: "to email required" });
    return;
  }
  try {
    const result = await sendCustomEmail(
      to,
      "✅ Follow-me — Email Test",
      `<h2 style="color:#ec4899;margin:0 0 12px">Email test successful!</h2>
       <p style="margin:0 0 8px">If you received this message, your Follow-me email configuration is working correctly.</p>
       <p style="margin:0;color:#888;font-size:13px">Sent from Follow-me Admin panel.</p>`,
      { orderId: `test_${Date.now()}` },
    );
    if (result.success) {
      res.json({ ok: true, resendId: result.resendId });
    } else {
      res.status(500).json({ error: result.error ?? "Failed to send" });
    }
  } catch (err) {
    req.log.error({ err }, "Test email failed");
    res.status(500).json({ error: "Unexpected error sending test email" });
  }
});

// POST /api/admin/email/bulk-queue
// Accepts same shape as /send but enqueues into the server-side draining queue.
// Returns immediately — no waiting for emails to be sent.
interface BulkQueueRequestBody {
  orderIds?: unknown;
  subject?: unknown;
  subjectByOrder?: unknown; // { [orderId]: string } — already-substituted
  htmlBodyByOrder?: unknown;
  htmlBodyByOrderB64?: unknown; // { [orderId]: base64-encoded HTML } — preferred, bypasses WAF
  htmlBody?: unknown;
  templateId?: unknown;
  sender?: unknown;
  label?: unknown; // human-readable description shown in progress bar
}

function decodeB64Map(input: unknown): Record<string, string> {
  if (!input || typeof input !== "object") return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (typeof v !== "string") continue;
    try {
      out[k] = Buffer.from(v, "base64").toString("utf-8");
    } catch {
      // ignore malformed entries
    }
  }
  return out;
}
router.post("/admin/email/bulk-queue", requireAdmin, async (req, res) => {
  const body = (req.body ?? {}) as BulkQueueRequestBody;
  const orderIds = Array.isArray(body.orderIds) ? body.orderIds.map(String) : [];
  const fallbackSubject = typeof body.subject === "string" ? body.subject.trim() : "";
  const perSubjectMap =
    body.subjectByOrder && typeof body.subjectByOrder === "object"
      ? (body.subjectByOrder as Record<string, string>)
      : {};
  const fallbackHtml = typeof body.htmlBody === "string" ? body.htmlBody : "";
  const perOrderMapB64 = decodeB64Map(body.htmlBodyByOrderB64);
  const perOrderMapRaw =
    body.htmlBodyByOrder && typeof body.htmlBodyByOrder === "object"
      ? (body.htmlBodyByOrder as Record<string, unknown>)
      : {};
  const perOrderMap: Record<string, string> = { ...perOrderMapB64 };
  for (const [k, v] of Object.entries(perOrderMapRaw)) {
    if (typeof v === "string" && !(k in perOrderMap)) perOrderMap[k] = v;
  }
  const templateId =
    typeof body.templateId === "string" ? body.templateId : "custom";
  const sender =
    typeof body.sender === "string" && body.sender === "gmail" ? "gmail" : "resend";
  const label =
    typeof body.label === "string" && body.label
      ? body.label
      : fallbackSubject || `${orderIds.length} emails`;

  if (orderIds.length === 0) {
    res.status(400).json({ error: "orderIds required" });
    return;
  }

  const items = orderIds.map((orderId) => ({
    orderId,
    subject: typeof perSubjectMap[orderId] === "string" ? perSubjectMap[orderId] : fallbackSubject,
    htmlBody:
      typeof perOrderMap[orderId] === "string" ? perOrderMap[orderId] : fallbackHtml,
    templateId,
    sender: sender as "resend" | "gmail",
  }));

  const status = enqueueJob(items, label);
  req.log.info({ jobId: status.id, total: status.total, label }, "Bulk email job enqueued");
  res.json({ ok: true, job: status });
});

// GET /api/admin/email/bulk-status
// Returns the current bulk job status (or null if none).
router.get("/admin/email/bulk-status", requireAdmin, (req, res) => {
  const status = getActiveJobStatus();
  res.json({ job: status });
});

// POST /api/admin/email/log/:logId/resend
// Resends the exact same email (subject + htmlBody) from a previous log entry.
// Creates a new log row for the resend attempt.
router.post("/admin/email/log/:logId/resend", requireAdmin, async (req, res) => {
  const logId = String(req.params["logId"] ?? "");
  const logEntry = await getEmailLogById(logId);
  if (!logEntry) {
    res.status(404).json({ error: "Email log entry not found" });
    return;
  }

  const sendResult = await sendCustomEmail(
    logEntry.customerEmail,
    logEntry.subject,
    logEntry.htmlBody,
    { orderId: logEntry.orderId },
  );

  try {
    await appendEmailLog({
      orderId: logEntry.orderId,
      customerEmail: logEntry.customerEmail,
      subject: logEntry.subject,
      htmlBody: logEntry.htmlBody,
      templateId: logEntry.templateId,
      source: "manual",
      status: sendResult.success ? "sent" : "failed",
      errorMessage: sendResult.error,
    });
  } catch (logErr) {
    req.log.error({ err: logErr, logId }, "Failed to persist resend email log");
  }

  if (sendResult.success) {
    res.json({ ok: true });
  } else {
    res.status(500).json({ ok: false, error: sendResult.error ?? "Failed to resend" });
  }
});

router.get("/admin/email/history", requireAdmin, async (req, res) => {
  const orderId = typeof req.query.orderId === "string" ? req.query.orderId : "";
  if (!orderId) {
    res.status(400).json({ error: "orderId query param required" });
    return;
  }
  try {
    const emails = await getEmailsByOrderId(orderId);
    res.json({ emails });
  } catch (err) {
    req.log.error({ err, orderId }, "Failed to read email history");
    res.status(500).json({ error: "Failed to read email history" });
  }
});

export default router;
