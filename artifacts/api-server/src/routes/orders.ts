import { Router, type IRouter } from "express";
import {
  readOrders,
  updateOrderStatusWithTransition,
} from "../lib/orders-store";
import { getChunksForOrders } from "../lib/peakerr-store";
import {
  sendCustomEmail,
} from "../lib/email";
import { appendEmailLog } from "../lib/email-store";
import {
  TPL_AUTO_DELIVERED,
  TPL_AUTO_PROCESSING,
  getServiceLabel,
  type ServerEmailTemplate,
} from "../lib/email-templates-server";

const router: IRouter = Router();

// POST /api/orders was a legacy post-payment form that trusted browser-provided
// offer data and created a dispatchable order. Checkout orders now originate
// exclusively from server-side preorders and the verified payment webhook.
router.post("/orders", async (req, res) => {
  req.log.warn({ bodyKeys: Object.keys(req.body ?? {}) }, "Blocked legacy browser-created order");
  res.status(410).json({
    error: "Orders must be created through a verified checkout pre-order",
  });
});

// GET /api/orders — legacy order listing used by admin views.
router.get("/orders", async (_req, res) => {
  try {
    const orders = await readOrders();
    orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    // Batch-fetch Peakerr chunks for dispatched orders AND for orders that had
    // at least one dispatch attempt but lost their peakerrOrderId (crash recovery).
    const dispatchedIds = orders
      .filter((o) => o.peakerrOrderId || (o.peakerrRetries ?? 0) > 0)
      .map((o) => o.id);
    const chunksMap = await getChunksForOrders(dispatchedIds);
    const ordersWithChunks = orders.map((o) => {
      const chunks = chunksMap.get(o.id);
      if (!chunks || chunks.length === 0) return o;
      return { ...o, peakerrChunks: chunks };
    });

    res.json({ orders: ordersWithChunks });
  } catch {
    res.status(500).json({ error: "Failed to read orders" });
  }
});

// PATCH /api/orders/:id — admin. Triggers auto emails on status transitions.
// Pass ?skipEmail=true to mutate the order without sending an email
// (useful when fixing typos or backfilling).
router.patch("/orders/:id", async (req, res) => {
  const { status, notes } = req.body ?? {};
  const VALID_STATUSES = ["awaiting_payment", "pending", "submitted", "in_progress", "completed", "partial", "cancelled"];
  if (!VALID_STATUSES.includes(status)) {
    res.status(400).json({ error: "Invalid status" });
    return;
  }
  const newStatus = status as "awaiting_payment" | "pending" | "submitted" | "in_progress" | "completed" | "partial" | "cancelled";

  try {
    // Atomic read-modify-write: returns both pre/post snapshots and whether
    // the status field actually changed value. This avoids a TOCTOU race
    // where two concurrent PATCHes could each see "old" status and both fire
    // the same auto-email.
    const transition = await updateOrderStatusWithTransition(
      String(req.params.id),
      newStatus,
      typeof notes === "string" ? notes : undefined,
    );
    if (!transition.found || !transition.before) {
      res.status(404).json({ error: "Order not found" });
      return;
    }

    const skipEmail = String(req.query.skipEmail ?? "").toLowerCase() === "true";
    const order = transition.before;

    if (!skipEmail && transition.statusChanged) {
      let template: ServerEmailTemplate | null = null;
      if (newStatus === "submitted") template = TPL_AUTO_PROCESSING;
      if (newStatus === "completed") template = TPL_AUTO_DELIVERED;

      if (template) {
        const tpl = template;
        const innerHtml = tpl.buildHtmlBody({
          customerName: order.customerName ?? "",
          instagramUsername: order.instagramUsername,
          quantity: order.quantity,
          serviceLabel: getServiceLabel(order.planSlug),
        });

        // Best effort — never blocks the response.
        void sendCustomEmail(order.customerEmail, tpl.subject, innerHtml, {
          orderId: order.id,
        })
          .then((result) =>
            appendEmailLog({
              orderId: order.id,
              customerEmail: order.customerEmail,
              subject: tpl.subject,
              htmlBody: innerHtml,
              templateId: tpl.templateId,
              source: "auto",
              status: result.success ? "sent" : "failed",
              errorMessage: result.error,
            }).catch((logErr) =>
              req.log.error(
                { err: logErr, orderId: order.id },
                "Failed to persist auto-email log",
              ),
            ),
          )
          .catch((err) =>
            req.log.error(
              { err, orderId: order.id, templateId: tpl.templateId },
              "Auto-email send failed (non-blocking)",
            ),
          );
      }
    }

    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Failed to update order");
    res.status(500).json({ error: "Failed to update order" });
  }
});

export default router;
