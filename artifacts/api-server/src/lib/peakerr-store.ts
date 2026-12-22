import { db, ordersTable, peakerrChunksTable, type PeakerrChunkRow } from "@workspace/db";
import { and, eq, inArray, isNull, lte, isNotNull, ne, or, sql } from "drizzle-orm";
import type { Order, PeakerrChunk } from "./orders-store";
import { logger } from "./logger";

function rowToPeakerrOrder(row: typeof ordersTable.$inferSelect): Order {
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    customerName: row.customerName ?? undefined,
    customerEmail: row.customerEmail,
    instagramUsername: row.instagramUsername,
    planName: row.planName,
    planSlug: row.planSlug ?? undefined,
    quantity: row.quantity,
    price: row.price !== null ? Number(row.price) : undefined,
    niche: row.niche ?? undefined,
    notes: row.notes ?? undefined,
    status: row.status,
    paidAt: row.paidAt ? row.paidAt.toISOString() : undefined,
    utm: row.utm ?? undefined,
    updatedAt: row.updatedAt.toISOString(),
    checkoutAttempts: row.checkoutAttempts ?? 1,
    peakerrOrderId: row.peakerrOrderId ?? undefined,
    peakerrServiceId: row.peakerrServiceId ?? undefined,
    peakerrStatus: row.peakerrStatus ?? undefined,
    peakerrDispatchAt: row.peakerrDispatchAt ? row.peakerrDispatchAt.toISOString() : undefined,
    peakerrRetries: row.peakerrRetries ?? 0,
    peakerrDispatchedQty: row.peakerrDispatchedQty ?? 0,
    peakerrNextChunkAt: row.peakerrNextChunkAt ? row.peakerrNextChunkAt.toISOString() : undefined,
  };
}

/**
 * Schedule a Peakerr dispatch for an order after a configurable delay.
 * Idempotent: if dispatch_at is already set, does nothing.
 */
export async function schedulePeakerrDispatch(
  orderId: string,
  delayMinutes: number,
): Promise<void> {
  const dispatchAt = new Date(Date.now() + delayMinutes * 60_000);

  await db
    .update(ordersTable)
    .set({
      peakerrDispatchAt: dispatchAt,
      peakerrStatus: "pending_dispatch",
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(ordersTable.id, orderId),
        isNull(ordersTable.peakerrOrderId),
        isNull(ordersTable.peakerrDispatchAt),
      ),
    );
}

/**
 * Persist the pause between large Peakerr chunks and release the worker. The
 * regular dispatcher will atomically claim this same order again when due.
 */
export async function scheduleNextPeakerrChunk(orderId: string, nextChunkAt: Date): Promise<void> {
  await db
    .update(ordersTable)
    .set({
      peakerrDispatchAt: nextChunkAt,
      peakerrNextChunkAt: nextChunkAt,
      peakerrStatus: "pending_dispatch",
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(ordersTable.id, orderId),
        isNull(ordersTable.peakerrOrderId),
      ),
    );
}

/**
 * Cancel a pending dispatch — only works if the order hasn't been dispatched
 * yet (peakerr_order_id IS NULL). Clears dispatch_at and resets status.
 * Returns true if cancelled, false if already dispatched or not found.
 */
export async function cancelPeakerrDispatch(orderId: string): Promise<boolean> {
  const result = await db
    .update(ordersTable)
    .set({
      peakerrDispatchAt: null,
      peakerrStatus: null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(ordersTable.id, orderId),
        isNull(ordersTable.peakerrOrderId),
      ),
    )
    .returning({ id: ordersTable.id });

  return result.length > 0;
}

/**
 * Find all orders whose dispatch time has passed and that haven't been
 * dispatched yet (no peakerr_order_id). Excludes orders already being
 * claimed by another concurrent dispatch call ('dispatching' status) and
 * orders that previously failed — those require a manual Retry from the admin
 * to avoid hammering Peakerr with repeated attempts in a tight loop.
 * Only 'pending' orders qualify.
 */
export async function findOrdersReadyForDispatch(): Promise<Order[]> {
  const now = new Date();
  const rows = await db
    .select()
    .from(ordersTable)
    .where(
      and(
        eq(ordersTable.status, "pending"),
        lte(ordersTable.peakerrDispatchAt, now),
        isNull(ordersTable.peakerrOrderId),
        or(isNull(ordersTable.peakerrStatus), ne(ordersTable.peakerrStatus, "dispatching")),
        // Exclude orders that previously failed — they sit here waiting for
        // a manual admin Retry rather than being re-tried every minute.
        sql`(${ordersTable.peakerrStatus} IS NULL OR ${ordersTable.peakerrStatus} NOT LIKE 'failed%')`,
      ),
    );
  return rows.map(rowToPeakerrOrder);
}

/**
 * Atomically claim an order for dispatch by setting peakerr_status =
 * 'dispatching'. Returns true if this process won the race, false if
 * another process already claimed it (or it was already dispatched).
 * Must be called BEFORE making any Peakerr API call to prevent double-orders.
 */
export async function claimOrderForDispatch(orderId: string): Promise<boolean> {
  const result = await db
    .update(ordersTable)
    .set({ peakerrStatus: "dispatching", updatedAt: new Date() })
    .where(
      and(
        eq(ordersTable.id, orderId),
        isNull(ordersTable.peakerrOrderId),
        or(isNull(ordersTable.peakerrStatus), ne(ordersTable.peakerrStatus, "dispatching")),
      ),
    )
    .returning({ id: ordersTable.id });
  return result.length > 0;
}

/**
 * Save a successful Peakerr order ID onto the local order.
 * Protected: only updates if peakerr_order_id is still NULL to prevent
 * overwriting a previous successful dispatch.
 */
export async function savePeakerrOrderId(
  orderId: string,
  peakerrOrderId: string | number,
  serviceId: number,
): Promise<boolean> {
  // Atomic: save the Peakerr ID AND advance order status to "submitted" in
  // a single UPDATE. Previously these were two separate SQL statements; if
  // the process was killed (deploy/OOM) between them, the order ended up in
  // a stuck "pending" state with peakerrOrderId set — Peakerr would deliver
  // but the admin UI never advanced past "Pending" and the sync's
  // submitted→in_progress transition never fired.
  const result = await db
    .update(ordersTable)
    .set({
      peakerrOrderId: String(peakerrOrderId),
      peakerrServiceId: serviceId,
      peakerrStatus: "dispatched",
      status: "submitted",
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(ordersTable.id, orderId),
        isNull(ordersTable.peakerrOrderId),
      ),
    )
    .returning({ id: ordersTable.id });

  return result.length > 0;
}

/**
 * Find orders that should have been dispatched to Peakerr but are stuck.
 * Catches three failure modes the regular `dispatchPendingOrders` loop misses:
 *
 *   1. Paid orders whose `peakerrDispatchAt` was never set (e.g. the webhook
 *      crashed between markOrderPaid and scheduleDispatch).
 *   2. Orders stuck in `peakerr_status='dispatching'` (a process claimed them
 *      but died before saving the Peakerr order ID).
 *   3. Orders in `submitted` status but missing `peakerrOrderId` (atomicity
 *      bug — should be impossible after the atomic save+status fix, but the
 *      recovery job is a belt-and-braces guard for legacy stuck rows).
 *
 * Excludes:
 *   - Failed orders (need manual admin Retry to avoid hammering Peakerr).
 *   - Cancelled orders.
 *   - Stub orders with placeholder handles (admin must edit @ first).
 *
 * `paidBefore`: only return orders paid more than this cutoff to avoid racing
 * the normal scheduled-dispatch path (15 min delay by default).
 */
export async function findStuckPaidOrdersForRecovery(
  paidBefore: Date,
): Promise<Order[]> {
  const rows = await db
    .select()
    .from(ordersTable)
    .where(
      and(
        isNotNull(ordersTable.paidAt),
        lte(ordersTable.paidAt, paidBefore),
        isNull(ordersTable.peakerrOrderId),
        sql`${ordersTable.status} IN ('pending', 'submitted', 'in_progress')`,
        sql`${ordersTable.instagramUsername} NOT LIKE '\\_\\_needs\\_handle\\_\\_%' ESCAPE '\\'`,
        sql`(${ordersTable.peakerrStatus} IS NULL OR ${ordersTable.peakerrStatus} NOT LIKE 'failed%')`,
      ),
    );
  return rows.map(rowToPeakerrOrder);
}

/**
 * Release dead dispatch claims: orders left in `peakerr_status='dispatching'`
 * by a process that crashed before saving the Peakerr order ID. Only releases
 * claims older than `staleSince` so we don't stomp an in-flight dispatch.
 *
 * Returns the count of released rows.
 */
export async function releaseDeadDispatchClaims(
  staleSince: Date,
): Promise<number> {
  const result = await db
    .update(ordersTable)
    .set({ peakerrStatus: "pending_dispatch", updatedAt: new Date() })
    .where(
      and(
        eq(ordersTable.peakerrStatus, "dispatching"),
        isNull(ordersTable.peakerrOrderId),
        lte(ordersTable.updatedAt, staleSince),
      ),
    )
    .returning({ id: ordersTable.id });
  return result.length;
}

/**
 * Mark a dispatch as failed so the Admin can retry manually.
 */
export async function markPeakerrFailed(
  orderId: string,
  errorMsg: string,
): Promise<void> {
  await db
    .update(ordersTable)
    .set({
      peakerrStatus: `failed: ${errorMsg.slice(0, 200)}`,
      updatedAt: new Date(),
    })
    .where(eq(ordersTable.id, orderId));
}

/**
 * Update the Peakerr status (and optionally the total charge) from a status poll.
 */
export async function updatePeakerrStatus(
  orderId: string,
  peakerrStatus: string,
  totalCharge?: number,
): Promise<void> {
  await db
    .update(ordersTable)
    .set({
      peakerrStatus,
      ...(totalCharge !== undefined ? { peakerrCharge: String(totalCharge) } : {}),
      updatedAt: new Date(),
    })
    .where(eq(ordersTable.id, orderId));
}

/**
 * Find all orders that have an active Peakerr order to sync
 * (dispatched / in_progress / partial).
 */
export async function findActivelyDispatchedOrders(): Promise<Order[]> {
  // Fetch all orders with a Peakerr order ID and filter out terminal statuses
  // in application code to avoid Drizzle enum typing issues with notInArray.
  const rows = await db
    .select()
    .from(ordersTable)
    .where(isNotNull(ordersTable.peakerrOrderId));
  return rows
    .map(rowToPeakerrOrder)
    .filter(
      (o) =>
        o.status !== "completed" &&
        o.status !== "partial" &&
        o.status !== "cancelled",
    );
}

/**
 * Find all orders that have ever been dispatched to Peakerr.
 * Used by the bulk-sync job.
 * @param includeCompleted - whether to include orders whose status is "completed"
 */
export async function findAllDispatchedOrders(
  includeCompleted: boolean,
): Promise<Order[]> {
  const rows = await db
    .select()
    .from(ordersTable)
    .where(isNotNull(ordersTable.peakerrOrderId));
  return rows
    .map(rowToPeakerrOrder)
    .filter((o) => includeCompleted || o.status !== "completed");
}

/**
 * Increment the retry counter and clear peakerr_order_id so the order
 * can be re-dispatched with the fallback service.
 *
 * NOTE: peakerrDispatchedQty is intentionally preserved — the retry will
 * compute remaining = totalTarget - dispatchedQty and only send the delta,
 * preventing over-delivery on partial-chunk retries.
 */
export async function resetForRetry(orderId: string): Promise<void> {
  const rows = await db
    .select({ retries: ordersTable.peakerrRetries })
    .from(ordersTable)
    .where(eq(ordersTable.id, orderId))
    .limit(1);
  const retries = (rows[0]?.retries ?? 0) + 1;
  logger.info({ orderId, retries }, "Resetting Peakerr order for retry");

  await db
    .update(ordersTable)
    .set({
      peakerrOrderId: null,
      peakerrServiceId: null,
      peakerrStatus: "pending_dispatch",
      peakerrDispatchAt: new Date(),
      peakerrRetries: retries,
      // peakerrDispatchedQty deliberately NOT reset — retry sends only delta
      updatedAt: new Date(),
    })
    .where(eq(ordersTable.id, orderId));
}

/**
 * Atomically increment peakerr_delivered_qty when Peakerr returns "Partial".
 * Tracks how many followers were actually delivered across all partial cycles
 * so retry logic can compute the true remaining qty without over-delivering.
 */
export async function incrementDeliveredQty(
  orderId: string,
  deliveredQty: number,
): Promise<void> {
  await db
    .update(ordersTable)
    .set({
      peakerrDeliveredQty: sql`COALESCE(${ordersTable.peakerrDeliveredQty}, 0) + ${deliveredQty}`,
      updatedAt: new Date(),
    })
    .where(eq(ordersTable.id, orderId));
}

/**
 * Unconditionally overwrite peakerr_order_id and peakerr_service_id.
 * Used when a partial re-dispatch creates a new Peakerr sub-order that
 * should become the active chunk being tracked (the original Partial chunk
 * is terminal and excluded from getLiveChunkQty automatically).
 */
export async function forceSetPeakerrOrderId(
  orderId: string,
  peakerrOrderId: string,
  serviceId: number,
): Promise<void> {
  await db
    .update(ordersTable)
    .set({
      peakerrOrderId,
      peakerrServiceId: serviceId,
      updatedAt: new Date(),
    })
    .where(eq(ordersTable.id, orderId));
}

/**
 * Atomically increment peakerr_dispatched_qty after each successful chunk.
 * Using SQL COALESCE+increment avoids a read-modify-write race condition.
 */
export async function incrementDispatchedQty(
  orderId: string,
  additionalQty: number,
): Promise<void> {
  await db
    .update(ordersTable)
    .set({
      peakerrDispatchedQty: sql`COALESCE(${ordersTable.peakerrDispatchedQty}, 0) + ${additionalQty}`,
      updatedAt: new Date(),
    })
    .where(eq(ordersTable.id, orderId));
}

/**
 * Set (or clear) the timestamp of the next scheduled chunk dispatch.
 * Pass `null` to clear after the final chunk or on failure.
 */
export async function setNextChunkAt(
  orderId: string,
  nextAt: Date | null,
): Promise<void> {
  await db
    .update(ordersTable)
    .set({ peakerrNextChunkAt: nextAt, updatedAt: new Date() })
    .where(eq(ordersTable.id, orderId));
}

// ─────────────────────────────────────────────────────────────────────────────
// Peakerr chunk tracking — one row per Peakerr sub-order
// ─────────────────────────────────────────────────────────────────────────────

function rowToChunk(row: PeakerrChunkRow): PeakerrChunk {
  return {
    id: row.id,
    peakerrOrderId: row.peakerrOrderId,
    serviceId: row.serviceId,
    quantity: row.quantity,
    status: row.status,
    charge: row.charge !== null ? Number(row.charge) : undefined,
    attempt: row.attempt,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export { rowToChunk };

/**
 * Record a successfully placed Peakerr sub-order (chunk).
 * Idempotent: a duplicate peakerr_order_id is silently ignored.
 */
export async function insertPeakerrChunk(
  orderId: string,
  peakerrOrderId: number,
  serviceId: number,
  quantity: number,
  attempt: number,
): Promise<void> {
  await db
    .insert(peakerrChunksTable)
    .values({ orderId, peakerrOrderId, serviceId, quantity, attempt })
    .onConflictDoNothing();
}

/**
 * Update a chunk's status (and optionally charge) after a Peakerr status poll.
 */
export async function updatePeakerrChunkStatus(
  peakerrOrderId: number,
  status: string,
  charge?: number,
): Promise<void> {
  await db
    .update(peakerrChunksTable)
    .set({
      status,
      ...(charge !== undefined && charge > 0 ? { charge: String(charge) } : {}),
      updatedAt: new Date(),
    })
    .where(eq(peakerrChunksTable.peakerrOrderId, peakerrOrderId));
}

/**
 * Get all chunks for a single order, oldest attempt first.
 */
export async function getChunksForOrder(orderId: string): Promise<PeakerrChunk[]> {
  const rows = await db
    .select()
    .from(peakerrChunksTable)
    .where(eq(peakerrChunksTable.orderId, orderId))
    .orderBy(peakerrChunksTable.attempt, peakerrChunksTable.createdAt);
  return rows.map(rowToChunk);
}

/**
 * Batch-fetch chunks for multiple orders in a single query.
 * Returns a Map<orderId, PeakerrChunk[]>.
 */
export async function getChunksForOrders(
  orderIds: string[],
): Promise<Map<string, PeakerrChunk[]>> {
  if (orderIds.length === 0) return new Map();
  const rows = await db
    .select()
    .from(peakerrChunksTable)
    .where(inArray(peakerrChunksTable.orderId, orderIds))
    .orderBy(peakerrChunksTable.attempt, peakerrChunksTable.createdAt);
  const map = new Map<string, PeakerrChunk[]>();
  for (const row of rows) {
    const existing = map.get(row.orderId) ?? [];
    existing.push(rowToChunk(row));
    map.set(row.orderId, existing);
  }
  return map;
}

/**
 * Return the total quantity of chunks that are NOT cancelled/partial
 * (i.e., completed, in-progress, or pending). Used by retry logic to
 * calculate how many followers still need to be sent without over-delivering.
 * Returns 0 if there are no chunk records (legacy orders fallback).
 */
/**
 * Upsert a chunk record. Used by the backfill job which needs to create
 * chunk rows for legacy orders AND set their status in one shot.
 * On conflict (same peakerr_order_id) updates status and charge only.
 */
export async function upsertPeakerrChunk(
  orderId: string,
  peakerrOrderId: number,
  serviceId: number,
  quantity: number,
  attempt: number,
  status: string,
  charge?: number,
): Promise<void> {
  await db
    .insert(peakerrChunksTable)
    .values({
      orderId,
      peakerrOrderId,
      serviceId,
      quantity,
      attempt,
      status,
      ...(charge !== undefined && charge > 0 ? { charge: String(charge) } : {}),
    })
    .onConflictDoUpdate({
      target: peakerrChunksTable.peakerrOrderId,
      set: {
        status,
        ...(charge !== undefined && charge > 0 ? { charge: String(charge) } : {}),
        updatedAt: new Date(),
      },
    });
}

/**
 * Return the number of chunk records for an order.
 * 0 means the order was dispatched before chunk tracking was added (legacy).
 */
export async function getChunkCountForOrder(orderId: string): Promise<number> {
  const rows = await db
    .select({ id: peakerrChunksTable.id })
    .from(peakerrChunksTable)
    .where(eq(peakerrChunksTable.orderId, orderId))
    .limit(1);
  return rows.length;
}

/**
 * Restore a lost peakerr_order_id from the chunks table.
 * Handles the crash scenario where the process died between insertPeakerrChunk
 * and savePeakerrOrderId, leaving the order with chunks but no order ID.
 *
 * Prefers active (non-cancelled, non-completed) chunks. If all chunks are
 * cancelled, uses the most-recent chunk as a fallback so the admin can see
 * what happened. Returns { restored: false } if no chunks exist at all.
 */
export async function restorePeakerrOrderIdFromChunks(
  orderId: string,
): Promise<{ restored: boolean; peakerrOrderId?: string }> {
  const chunks = await db
    .select({
      peakerrOrderId: peakerrChunksTable.peakerrOrderId,
      serviceId: peakerrChunksTable.serviceId,
      status: peakerrChunksTable.status,
    })
    .from(peakerrChunksTable)
    .where(eq(peakerrChunksTable.orderId, orderId));

  if (chunks.length === 0) return { restored: false };

  const active = chunks.filter((c) => {
    const s = String(c.status).toLowerCase();
    return s !== "cancelled" && s !== "canceled" && s !== "completed";
  });
  const toUse = active.length > 0 ? active : chunks;

  const idsString = toUse.map((c) => String(c.peakerrOrderId)).join(",");
  const serviceId = toUse[0].serviceId;

  const saved = await savePeakerrOrderId(orderId, idsString, serviceId);
  return { restored: saved, peakerrOrderId: idsString };
}

export async function getLiveChunkQty(orderId: string): Promise<number> {
  const rows = await db
    .select({ qty: peakerrChunksTable.quantity, status: peakerrChunksTable.status })
    .from(peakerrChunksTable)
    .where(eq(peakerrChunksTable.orderId, orderId));
  if (rows.length === 0) return 0;
  return rows
    .filter((r) => {
      const s = r.status.toLowerCase();
      return s !== "cancelled" && s !== "canceled" && s !== "partial";
    })
    .reduce((sum, r) => sum + r.qty, 0);
}
