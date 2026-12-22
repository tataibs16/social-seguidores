import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { getBalance, getOrderStatus } from "../lib/peakerr";
import {
  getServiceChain, setServiceChain,
  getLikesServiceChain, setLikesServiceChain,
  getViewsServiceChain, setViewsServiceChain,
} from "../lib/peakerr-services";
import {
  retryOrderWithFallback, scheduleDispatch, dispatchOrderNow, DISPATCH_DELAY_MINUTES,
  bulkSyncAndRetry, getBulkSyncSchedule, setBulkSyncSchedule, getBulkSyncLastRun,
  backfillMissingChunks, abortBulkSync,
  type BulkSyncSchedule,
} from "../lib/peakerr-dispatch";
import { findActivelyDispatchedOrders, findOrdersReadyForDispatch, cancelPeakerrDispatch, restorePeakerrOrderIdFromChunks } from "../lib/peakerr-store";
import { getOrderById } from "../lib/orders-store";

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

// GET /api/admin/peakerr/balance
router.get("/admin/peakerr/balance", requireAdmin, async (req, res) => {
  const result = await getBalance();
  if (!result.ok) {
    res.status(502).json({ error: result.error });
    return;
  }
  res.json({ balance: result.balance, currency: result.currency });
});

// GET /api/admin/peakerr/services
router.get("/admin/peakerr/services", requireAdmin, async (_req, res) => {
  const services = await getServiceChain();
  res.json({ services });
});

// POST /api/admin/peakerr/services
// Body: { services: [number, number, number] }
router.post("/admin/peakerr/services", requireAdmin, async (req, res) => {
  const { services } = (req.body ?? {}) as { services?: unknown };
  if (
    !Array.isArray(services) ||
    services.length < 1 ||
    services.some((s) => typeof s !== "number")
  ) {
    res.status(400).json({ error: "services must be a non-empty array of numbers" });
    return;
  }
  await setServiceChain(services as number[]);
  const saved = await getServiceChain();
  req.log.info({ services: saved }, "Admin updated Peakerr service chain");
  res.json({ ok: true, services: saved });
});

// GET /api/admin/peakerr/services/likes
router.get("/admin/peakerr/services/likes", requireAdmin, async (_req, res) => {
  const services = await getLikesServiceChain();
  res.json({ services });
});

// POST /api/admin/peakerr/services/likes
router.post("/admin/peakerr/services/likes", requireAdmin, async (req, res) => {
  const { services } = (req.body ?? {}) as { services?: unknown };
  if (
    !Array.isArray(services) ||
    services.length < 1 ||
    services.some((s) => typeof s !== "number")
  ) {
    res.status(400).json({ error: "services must be a non-empty array of numbers" });
    return;
  }
  await setLikesServiceChain(services as number[]);
  const saved = await getLikesServiceChain();
  req.log.info({ services: saved }, "Admin updated Peakerr Likes service chain");
  res.json({ ok: true, services: saved });
});

// GET /api/admin/peakerr/services/views
router.get("/admin/peakerr/services/views", requireAdmin, async (_req, res) => {
  const services = await getViewsServiceChain();
  res.json({ services });
});

// POST /api/admin/peakerr/services/views
router.post("/admin/peakerr/services/views", requireAdmin, async (req, res) => {
  const { services } = (req.body ?? {}) as { services?: unknown };
  if (
    !Array.isArray(services) ||
    services.length < 1 ||
    services.some((s) => typeof s !== "number")
  ) {
    res.status(400).json({ error: "services must be a non-empty array of numbers" });
    return;
  }
  await setViewsServiceChain(services as number[]);
  const saved = await getViewsServiceChain();
  req.log.info({ services: saved }, "Admin updated Peakerr Views service chain");
  res.json({ ok: true, services: saved });
});

// GET /api/admin/peakerr/config
router.get("/admin/peakerr/config", requireAdmin, (_req, res) => {
  res.json({
    primaryService: Number(process.env.PEAKERR_SERVICE_PRIMARY ?? "22042"),
    fallbackService: Number(process.env.PEAKERR_SERVICE_FALLBACK ?? "22042"),
    dispatchDelayMinutes: DISPATCH_DELAY_MINUTES,
    lowBalanceThreshold: Number(process.env.PEAKERR_LOW_BALANCE_THRESHOLD ?? "50"),
  });
});

// POST /api/admin/peakerr/orders/:id/restore-from-chunks
// Restores a lost peakerr_order_id from the chunks table (crash-recovery).
router.post("/admin/peakerr/orders/:id/restore-from-chunks", requireAdmin, async (req, res) => {
  const id = String(req.params.id);
  const order = await getOrderById(id);
  if (!order) { res.status(404).json({ error: "Order not found" }); return; }
  if (order.peakerrOrderId) {
    res.json({ ok: true, alreadyLinked: true, peakerrOrderId: order.peakerrOrderId });
    return;
  }
  const result = await restorePeakerrOrderIdFromChunks(id);
  if (!result.restored) {
    res.status(409).json({ error: "No chunks found to restore from" });
    return;
  }
  req.log.info({ orderId: id, peakerrOrderId: result.peakerrOrderId }, "Admin restored Peakerr order ID from chunks");
  res.json({ ok: true, peakerrOrderId: result.peakerrOrderId });
});

// POST /api/admin/peakerr/orders/:id/dispatch-now
// Dispatches immediately, skipping the scheduled delay. Does not increment retries.
router.post("/admin/peakerr/orders/:id/dispatch-now", requireAdmin, async (req, res) => {
  const id = String(req.params.id);

  const order = await getOrderById(id);
  if (!order) {
    res.status(404).json({ error: "Order not found" });
    return;
  }

  const { serviceId } = (req.body ?? {}) as { serviceId?: unknown };
  const svcOverride = typeof serviceId === "number" && serviceId > 0 ? serviceId : undefined;
  req.log.info({ orderId: id, serviceId: svcOverride }, "Admin dispatching order immediately (skip delay)");
  const result = await dispatchOrderNow(id, svcOverride);
  if (!result.ok) {
    res.status(502).json({ error: result.error });
    return;
  }

  res.json({ ok: true, message: "Dispatched immediately" });
});

// POST /api/admin/peakerr/orders/:id/retry
// Re-dispatches with fallback service. Idempotent: re-runs immediately.
router.post("/admin/peakerr/orders/:id/retry", requireAdmin, async (req, res) => {
  const id = String(req.params.id);

  const order = await getOrderById(id);
  if (!order) {
    res.status(404).json({ error: "Order not found" });
    return;
  }

  const { serviceId } = (req.body ?? {}) as { serviceId?: unknown };
  const svcOverride = typeof serviceId === "number" && serviceId > 0 ? serviceId : undefined;
  req.log.info({ orderId: id, serviceId: svcOverride }, "Admin triggering Peakerr retry");
  const result = await retryOrderWithFallback(id, svcOverride);
  if (!result.ok) {
    res.status(502).json({ error: result.error });
    return;
  }

  res.json({ ok: true, message: "Retry dispatched" });
});

// POST /api/admin/peakerr/orders/:id/schedule
// Manually schedule an order for dispatch (if not yet scheduled).
router.post("/admin/peakerr/orders/:id/schedule", requireAdmin, async (req, res) => {
  const id = String(req.params.id);

  const order = await getOrderById(id);
  if (!order) {
    res.status(404).json({ error: "Order not found" });
    return;
  }

  req.log.info({ orderId: id }, "Admin scheduling Peakerr dispatch");
  await scheduleDispatch(id);
  res.json({ ok: true, message: `Scheduled in ${DISPATCH_DELAY_MINUTES} min` });
});

// POST /api/admin/peakerr/orders/:id/cancel-dispatch
// Cancel a pending dispatch (only works before the order is dispatched to Peakerr).
router.post("/admin/peakerr/orders/:id/cancel-dispatch", requireAdmin, async (req, res) => {
  const id = String(req.params.id);

  const order = await getOrderById(id);
  if (!order) {
    res.status(404).json({ error: "Order not found" });
    return;
  }

  req.log.info({ orderId: id }, "Admin cancelling Peakerr dispatch");
  const cancelled = await cancelPeakerrDispatch(id);
  if (!cancelled) {
    res.status(409).json({ error: "Order already dispatched or not found" });
    return;
  }

  res.json({ ok: true, message: "Dispatch cancelled" });
});

// GET /api/admin/peakerr/bulk-sync-schedule
router.get("/admin/peakerr/bulk-sync-schedule", requireAdmin, async (_req, res) => {
  const schedule = await getBulkSyncSchedule();
  const lastRun = await getBulkSyncLastRun();
  res.json({ schedule, lastRun });
});

// POST /api/admin/peakerr/bulk-sync-schedule
// Body: { schedule: "never" | "1h" | "6h" | "12h" | "24h" }
router.post("/admin/peakerr/bulk-sync-schedule", requireAdmin, async (req, res) => {
  const VALID: BulkSyncSchedule[] = ["never", "1h", "6h", "12h", "24h"];
  const { schedule } = (req.body ?? {}) as { schedule?: unknown };
  if (!schedule || !VALID.includes(schedule as BulkSyncSchedule)) {
    res.status(400).json({ error: `schedule must be one of: ${VALID.join(", ")}` });
    return;
  }
  await setBulkSyncSchedule(schedule as BulkSyncSchedule);
  req.log.info({ schedule }, "Admin updated bulk sync schedule");
  res.json({ ok: true, schedule });
});

// POST /api/admin/peakerr/bulk-sync
// Immediately run bulk sync for all dispatched orders.
// Body: { includeCompleted?: boolean }
router.post("/admin/peakerr/bulk-sync", requireAdmin, async (req, res) => {
  const { includeCompleted } = (req.body ?? {}) as { includeCompleted?: unknown };
  req.log.info({ includeCompleted }, "Admin triggered manual bulk Peakerr sync");
  const result = await bulkSyncAndRetry(includeCompleted === true);
  res.json(result);
});

// POST /api/admin/peakerr/bulk-sync/cancel
// Signal the running bulk sync to stop after the current order.
router.post("/admin/peakerr/bulk-sync/cancel", requireAdmin, (req, res) => {
  req.log.info("Admin requested bulk sync abort");
  abortBulkSync();
  res.json({ ok: true });
});

// POST /api/admin/peakerr/backfill-chunks
// Create missing peakerr_chunks rows for legacy orders that predate chunk tracking.
router.post("/admin/peakerr/backfill-chunks", requireAdmin, async (req, res) => {
  req.log.info("Admin triggered Peakerr chunk backfill");
  const result = await backfillMissingChunks();
  res.json(result);
});

// GET /api/admin/peakerr/orders/:id/status
// Get real-time Peakerr status for a specific order.
router.get("/admin/peakerr/orders/:id/status", requireAdmin, async (req, res) => {
  const id = String(req.params.id);

  const order = await getOrderById(id);
  if (!order) {
    res.status(404).json({ error: "Order not found" });
    return;
  }

  // Look for the peakerr_order_id in the extended data via store
  const activeOrders = await findActivelyDispatchedOrders();
  const ext = activeOrders.find((o) => o.id === id);
  if (!ext?.peakerrOrderId) {
    res.status(404).json({ error: "No Peakerr order ID on this order" });
    return;
  }

  // peakerrOrderId may be comma-separated; check all IDs and return all statuses
  const ids = ext.peakerrOrderId.split(",").map((s) => Number(s.trim())).filter(Boolean);
  const results = await Promise.all(ids.map((id) => getOrderStatus(id)));
  const failed = results.find((r) => !r.ok);
  if (failed && !failed.ok) {
    res.status(502).json({ error: failed.error });
    return;
  }

  const data = results.map((r, i) => ({ peakerrOrderId: ids[i], ...(r.ok ? r.data : {}) }));
  res.json(ids.length === 1 ? data[0] : { chunks: data });
});

// POST /api/admin/peakerr/orders/:id/resend-post-link-email
// Manually resend the "we need your post link" email to the customer.
router.post("/admin/peakerr/orders/:id/resend-post-link-email", requireAdmin, async (req, res) => {
  const id = String(req.params.id);
  const order = await getOrderById(id);
  if (!order) { res.status(404).json({ error: "Order not found" }); return; }

  const { TPL_AUTO_NEEDS_POST_LINK } = await import("../lib/email-templates-server");
  const { sendCustomEmail } = await import("../lib/email");
  const { appendEmailLog } = await import("../lib/email-store");

  const html = TPL_AUTO_NEEDS_POST_LINK.buildHtmlBody({
    customerName: order.customerName ?? "",
    quantity: order.quantity,
    planName: order.planName ?? order.planSlug ?? "your plan",
    orderId: order.id,
  });

  try {
    await sendCustomEmail(order.customerEmail, TPL_AUTO_NEEDS_POST_LINK.subject, html, { orderId: order.id });
    await appendEmailLog({
      orderId: order.id,
      customerEmail: order.customerEmail,
      subject: TPL_AUTO_NEEDS_POST_LINK.subject,
      htmlBody: html,
      templateId: "auto_needs_post_link",
      source: "manual",
      status: "sent",
    });
    req.log.info({ orderId: id, email: order.customerEmail }, "Admin resent post-link email to customer");
    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err, orderId: id }, "Failed to resend post-link email");
    res.status(500).json({ error: "Failed to send email" });
  }
});

export default router;
