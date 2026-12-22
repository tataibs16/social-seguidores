import {
  Router,
  type IRouter,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import { getOrderById, markOrderPaid, removeOrder, updateOrderInstagramUsername } from "../lib/orders-store";
import { renderOrderConfirmationContent, sendCustomEmail } from "../lib/email";
import { appendEmailLog } from "../lib/email-store";
import { scheduleDispatch } from "../lib/peakerr-dispatch";

const router: IRouter = Router();

// Same gate pattern as admin-email.ts.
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

// POST /api/admin/orders/:id/mark-paid
// Transitions awaiting_payment → pending, stamps paidAt, fires the
// auto_received email (best-effort, non-blocking). Idempotency: returns 409
// if the order is not currently in awaiting_payment status to prevent
// accidental double-fires.
router.post("/admin/orders/:id/mark-paid", requireAdmin, async (req, res) => {
  const id = String(req.params.id);

  try {
    const result = await markOrderPaid(id);
    if (!result.ok) {
      if (result.reason === "not_found") {
        res.status(404).json({ error: "Order not found" });
        return;
      }
      // wrong_status — already moved past awaiting_payment.
      res.status(409).json({
        error: "Order is not awaiting payment",
        currentStatus: result.order?.status,
      });
      return;
    }

    const order = result.order;
    req.log.info({ orderId: order.id }, "Pre-order marked paid");

    // Schedule Peakerr dispatch (non-blocking)
    void scheduleDispatch(order.id).catch((err) =>
      req.log.error({ err, orderId: order.id }, "scheduleDispatch failed after mark-paid"),
    );

    // Fire auto_received in the background. Pre-rendering lets us log the
    // exact HTML the customer received (admin "View" button shows real body).
    const confirmation = renderOrderConfirmationContent({
      to: order.customerEmail,
      customerName: order.customerName ?? "",
      instagramUsername: order.instagramUsername,
      quantity: order.quantity,
      orderId: order.id,
      planSlug: order.planSlug,
    });

    void sendCustomEmail(
      order.customerEmail,
      confirmation.subject,
      confirmation.innerHtml,
      { orderId: order.id, preheader: confirmation.preheader },
    )
      .then((sendResult) =>
        appendEmailLog({
          orderId: order.id,
          customerEmail: order.customerEmail,
          subject: confirmation.subject,
          htmlBody: confirmation.innerHtml,
          templateId: "auto_received",
          source: "auto",
          status: sendResult.success ? "sent" : "failed",
          errorMessage: sendResult.error,
        }).catch((logErr) =>
          req.log.error(
            { err: logErr, orderId: order.id },
            "Failed to persist mark-paid email log",
          ),
        ),
      )
      .catch((err) =>
        req.log.error(
          { err, orderId: order.id },
          "mark-paid auto_received email failed (non-blocking)",
        ),
      );

    res.json({ ok: true, order });
  } catch (err) {
    req.log.error({ err, orderId: id }, "Failed to mark order paid");
    res.status(500).json({ error: "Failed to mark order paid" });
  }
});

// POST /api/admin/orders/:id/update-handle
// Body: { instagramUsername: string }
// Lets the admin fix a wrong Instagram @ that the customer typed at checkout.
// Stores the cleaned handle (lowercased, no leading @). Subsequent dispatch
// or Retry will target the corrected handle.
router.post("/admin/orders/:id/update-handle", requireAdmin, async (req, res) => {
  const id = String(req.params.id);
  const { instagramUsername } = (req.body ?? {}) as { instagramUsername?: unknown };
  if (typeof instagramUsername !== "string" || !instagramUsername.trim()) {
    res.status(400).json({ error: "instagramUsername is required" });
    return;
  }
  try {
    const result = await updateOrderInstagramUsername(id, instagramUsername);
    if (!result.found) {
      res.status(404).json({ error: "Order not found or invalid handle" });
      return;
    }
    req.log.info(
      { orderId: id, before: result.before?.instagramUsername, after: result.after?.instagramUsername },
      "Order Instagram handle updated by admin",
    );
    res.json({ ok: true, order: result.after });
  } catch (err) {
    req.log.error({ err, orderId: id }, "Failed to update order handle");
    res.status(500).json({ error: "Failed to update order handle" });
  }
});

// DELETE /api/admin/orders/:id
// Removes the order from orders.json. Used to clean up abandoned
// awaiting_payment entries — but accepts any status so admins can also
// purge bad test data.
router.delete("/admin/orders/:id", requireAdmin, async (req, res) => {
  const id = String(req.params.id);
  try {
    const existed = await getOrderById(id);
    const removed = await removeOrder(id);
    if (!removed) {
      res.status(404).json({ error: "Order not found" });
      return;
    }
    req.log.info(
      { orderId: id, previousStatus: existed?.status },
      "Order deleted",
    );
    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err, orderId: id }, "Failed to delete order");
    res.status(500).json({ error: "Failed to delete order" });
  }
});

export default router;
