import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { db } from "@workspace/db";
import { ordersTable } from "@workspace/db";
import { and, eq, isNull, isNotNull, ilike, notIlike, not, inArray, sql } from "drizzle-orm";

const router: IRouter = Router();

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const expected = process.env.ADMIN_PASSWORD;
  const provided = req.header("x-admin-password");
  if (!expected) { res.status(500).json({ error: "Admin password not configured on server" }); return; }
  if (!provided || provided !== expected) { res.status(401).json({ error: "Unauthorized" }); return; }
  next();
}

const NEEDS_HANDLE_PREFIX = "__needs_handle__";

const COLS = {
  id: ordersTable.id,
  customerEmail: ordersTable.customerEmail,
  customerName: ordersTable.customerName,
  instagramUsername: ordersTable.instagramUsername,
  planName: ordersTable.planName,
  planSlug: ordersTable.planSlug,
  quantity: ordersTable.quantity,
  perfectpayOrderId: ordersTable.perfectpayOrderId,
  peakerrOrderId: ordersTable.peakerrOrderId,
  peakerrStatus: ordersTable.peakerrStatus,
  status: ordersTable.status,
  createdAt: ordersTable.createdAt,
};

// GET /api/admin/health-check
router.get("/admin/health-check", requireAdmin, async (req, res) => {
  const notCancelled = not(inArray(ordersTable.status, ["cancelled", "completed", "partial"]));

  // 1. Paid stubs — payment received but no Instagram handle yet
  const stubs = await db
    .select(COLS)
    .from(ordersTable)
    .where(
      and(
        isNotNull(ordersTable.perfectpayOrderId),
        ilike(ordersTable.instagramUsername, `${NEEDS_HANDLE_PREFIX}%`),
        notCancelled,
      ),
    )
    .orderBy(ordersTable.createdAt);

  // 2. Paid but no Peakerr dispatch — not a stub, not cancelled
  const paidNoDispatch = await db
    .select(COLS)
    .from(ordersTable)
    .where(
      and(
        isNotNull(ordersTable.perfectpayOrderId),
        isNull(ordersTable.peakerrOrderId),
        notIlike(ordersTable.instagramUsername, `${NEEDS_HANDLE_PREFIX}%`),
        notCancelled,
        not(eq(ordersTable.peakerrStatus, "pending_dispatch")),
      ),
    )
    .orderBy(ordersTable.createdAt);

  // 3. Stuck in pending_dispatch > 30 min
  const stuckPendingDispatch = await db
    .select(COLS)
    .from(ordersTable)
    .where(
      and(
        eq(ordersTable.peakerrStatus, "pending_dispatch"),
        sql`${ordersTable.createdAt} < NOW() - INTERVAL '30 minutes'`,
        notCancelled,
      ),
    )
    .orderBy(ordersTable.createdAt);

  // 4. Peakerr failed
  const peakerrFailed = await db
    .select(COLS)
    .from(ordersTable)
    .where(
      and(
        ilike(ordersTable.peakerrStatus, "failed%"),
        not(inArray(ordersTable.status, ["cancelled"])),
      ),
    )
    .orderBy(ordersTable.createdAt);

  // 5. In_progress > 48h with no Peakerr order ID (never dispatched)
  const longInProgressNoId = await db
    .select(COLS)
    .from(ordersTable)
    .where(
      and(
        eq(ordersTable.status, "in_progress"),
        isNull(ordersTable.peakerrOrderId),
        sql`${ordersTable.createdAt} < NOW() - INTERVAL '48 hours'`,
      ),
    )
    .orderBy(ordersTable.createdAt);

  const toRow = (o: typeof stubs[0]) => ({
    id: o.id,
    customerEmail: o.customerEmail,
    customerName: o.customerName,
    instagramUsername: o.instagramUsername,
    planName: o.planName,
    planSlug: o.planSlug,
    quantity: o.quantity,
    perfectpayOrderId: o.perfectpayOrderId,
    peakerrOrderId: o.peakerrOrderId,
    peakerrStatus: o.peakerrStatus,
    status: o.status,
    createdAt: o.createdAt?.toISOString(),
  });

  res.json({
    stubs: stubs.map(toRow),
    paidNoDispatch: paidNoDispatch.map(toRow),
    stuckPendingDispatch: stuckPendingDispatch.map(toRow),
    peakerrFailed: peakerrFailed.map(toRow),
    longInProgressNoId: longInProgressNoId.map(toRow),
  });
});

export default router;
