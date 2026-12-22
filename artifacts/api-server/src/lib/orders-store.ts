import { db, ordersTable, type OrderRow } from "@workspace/db";
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";

export type OrderStatus =
  | "awaiting_payment"
  | "pending"
  | "submitted"
  | "in_progress"
  | "completed"
  | "partial"
  | "cancelled";

export interface Order {
  id: string;
  createdAt: string;
  /** Optional — modal flow no longer requires name; admin-input only. */
  customerName?: string;
  customerEmail: string;
  instagramUsername: string;
  planName: string;
  /** Plan slug (e.g. "2k", "10k"). Optional for legacy orders. */
  planSlug?: string;
  quantity: number;
  /** Price in USD. Optional for legacy orders. */
  price?: number;
  /** Checkout-provider identity snapshotted before the customer is redirected. */
  checkoutIdentity?: string;
  niche?: string;
  status: OrderStatus;
  notes?: string;
  /** Set when an awaiting_payment order is marked paid by the admin. */
  paidAt?: string;
  /** UTM params captured at pre-order time. */
  utm?: Record<string, string>;
  /** Last time this record was touched (contact refresh or status change). */
  updatedAt: string;
  /** How many times the checkout form was submitted for this pre-order. */
  checkoutAttempts: number;
  // Peakerr fulfilment fields — may be a comma-separated list when multiple
  // Peakerr API calls were needed (plans > 100k followers).
  peakerrOrderId?: string;
  peakerrServiceId?: number;
  peakerrStatus?: string;
  peakerrCharge?: number;
  peakerrDispatchAt?: string;
  peakerrRetries?: number;
  /** Running total of followers already sent to Peakerr (set per-chunk). Used by retry to send only the delta. */
  peakerrDispatchedQty?: number;
  /** Cumulative followers actually delivered by Peakerr (incremented on each Partial cycle). */
  peakerrDeliveredQty?: number;
  /** ISO timestamp when the next chunk will be dispatched (set before inter-chunk sleep, cleared on completion). */
  peakerrNextChunkAt?: string;
  /** Individual Peakerr sub-order records for this order (one per chunk). Populated on admin list endpoint. */
  peakerrChunks?: PeakerrChunk[];
  // Perfect Pay / CenterPag webhook data
  perfectpayOrderId?: string;
  perfectpayProductName?: string;
  /** Instagram post URL for likes/views orders. When set, Peakerr delivery targets this URL instead of the profile. */
  postLink?: string;
}

/** One Peakerr API sub-order (chunk) for a customer order. */
export interface PeakerrChunk {
  id: string;
  peakerrOrderId: number;
  serviceId: number;
  quantity: number;
  status: string;
  charge?: number;
  attempt: number;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Row ↔ DTO mapping
// ---------------------------------------------------------------------------
// The DB columns are typed (Date, string|null, numeric-as-string, jsonb), but
// the rest of the codebase already consumes the legacy `Order` shape (ISO
// strings, `undefined` for missing fields, number for price). Keeping this
// translation at the store boundary means routes/UI don't have to change.

function rowToOrder(row: OrderRow): Order {
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    customerName: row.customerName ?? undefined,
    customerEmail: row.customerEmail,
    instagramUsername: row.instagramUsername,
    planName: row.planName,
    planSlug: row.planSlug ?? undefined,
    quantity: row.quantity,
    // numeric() is returned as a string by node-postgres — coerce to number.
    price: row.price !== null ? Number(row.price) : undefined,
    checkoutIdentity: row.checkoutIdentity ?? undefined,
    niche: row.niche ?? undefined,
    notes: row.notes ?? undefined,
    status: row.status,
    paidAt: row.paidAt ? row.paidAt.toISOString() : undefined,
    utm: row.utm ?? undefined,
    updatedAt: row.updatedAt.toISOString(),
    checkoutAttempts: row.checkoutAttempts ?? 1,
    // Peakerr fulfilment
    peakerrOrderId: row.peakerrOrderId ?? undefined,
    peakerrServiceId: row.peakerrServiceId ?? undefined,
    peakerrStatus: row.peakerrStatus ?? undefined,
    peakerrCharge: row.peakerrCharge !== null && row.peakerrCharge !== undefined ? Number(row.peakerrCharge) : undefined,
    peakerrDispatchAt: row.peakerrDispatchAt ? row.peakerrDispatchAt.toISOString() : undefined,
    peakerrRetries: row.peakerrRetries ?? 0,
    peakerrDispatchedQty: row.peakerrDispatchedQty ?? 0,
    peakerrDeliveredQty: row.peakerrDeliveredQty ?? 0,
    peakerrNextChunkAt: row.peakerrNextChunkAt ? row.peakerrNextChunkAt.toISOString() : undefined,
    perfectpayOrderId: row.perfectpayOrderId ?? undefined,
    perfectpayProductName: row.perfectpayProductName ?? undefined,
    postLink: row.postLink ?? undefined,
  };
}

export async function readOrders(): Promise<Order[]> {
  const rows = await db
    .select()
    .from(ordersTable)
    .orderBy(desc(ordersTable.createdAt));
  return rows.map(rowToOrder);
}

export async function getOrderById(id: string): Promise<Order | null> {
  const rows = await db
    .select()
    .from(ordersTable)
    .where(eq(ordersTable.id, id))
    .limit(1);
  return rows[0] ? rowToOrder(rows[0]) : null;
}

export class DuplicateOrderError extends Error {
  constructor(public readonly existing: Order) {
    super("Duplicate order");
    this.name = "DuplicateOrderError";
  }
}

/** Statuses considered "active" — block new orders for the same customer+plan. */
const ACTIVE_STATUSES: ReadonlyArray<OrderStatus> = [
  "awaiting_payment",
  "pending",
  "submitted",
];

function normalizeHandle(s: string): string {
  const trimmed = s.trim();
  // If a full Instagram URL was pasted, extract just the username path segment
  const urlMatch = trimmed.match(/instagram\.com\/([^/?#\s]+)/i);
  if (urlMatch) return (urlMatch[1] ?? trimmed).toLowerCase().replace(/^@+/, "");
  return trimmed.toLowerCase().replace(/^@+/, "");
}

/**
 * Returns the existing ACTIVE order (status awaiting_payment/pending/submitted)
 * matching the same customer email + Instagram handle + planSlug, or null if
 * none exists. Comparison is case-insensitive for email and handle, and the
 * leading "@" on the handle is stripped before matching.
 */
export async function findActiveOrderForCustomer(params: {
  customerEmail: string;
  instagramUsername: string;
  planSlug: string;
}): Promise<Order | null> {
  const normEmail = params.customerEmail.trim().toLowerCase();
  const normHandle = normalizeHandle(params.instagramUsername);
  const planSlug = params.planSlug;

  if (!normEmail || !normHandle || !planSlug) return null;

  // Case-insensitive comparison via LOWER(...) — kept in SQL so we still
  // benefit from the orders_dup_check_idx range scan on customer_email.
  const rows = await db
    .select()
    .from(ordersTable)
    .where(
      and(
        sql`LOWER(${ordersTable.customerEmail}) = ${normEmail}`,
        sql`REGEXP_REPLACE(LOWER(${ordersTable.instagramUsername}), '^@+', '') = ${normHandle}`,
        eq(ordersTable.planSlug, planSlug),
        inArray(ordersTable.status, ACTIVE_STATUSES as OrderStatus[]),
      ),
    )
    .limit(1);

  return rows[0] ? rowToOrder(rows[0]) : null;
}

const DEDUP_WINDOW_MS = 60 * 60 * 1000; // 60 minutes

function makeId(): string {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Insert a new order. Defaults to status "pending" (post-payment form
 * submission). Throws DuplicateOrderError if a pending/submitted order with
 * the same email+handle+quantity already exists in the last 60min — this is
 * a safety net catching the race between findActiveOrderForCustomer (in the
 * route handler) and this insert.
 */
export async function addOrder(
  order: Omit<Order, "id" | "createdAt" | "status" | "updatedAt" | "checkoutAttempts"> & {
    status?: OrderStatus;
  },
): Promise<Order> {
  const cutoff = new Date(Date.now() - DEDUP_WINDOW_MS);
  const emailKey = order.customerEmail.trim().toLowerCase();
  const handleKey = order.instagramUsername.trim().toLowerCase();

  return db.transaction(async (tx) => {
    // Safety-net dedup inside the same TX so the read-then-write window
    // can't overlap a concurrent insert.
    const dupRows = await tx
      .select()
      .from(ordersTable)
      .where(
        and(
          inArray(ordersTable.status, [
            "pending",
            "submitted",
          ] as OrderStatus[]),
          sql`LOWER(${ordersTable.customerEmail}) = ${emailKey}`,
          sql`LOWER(${ordersTable.instagramUsername}) = ${handleKey}`,
          eq(ordersTable.quantity, order.quantity),
          gte(ordersTable.createdAt, cutoff),
        ),
      )
      .limit(1);

    if (dupRows[0]) throw new DuplicateOrderError(rowToOrder(dupRows[0]));

    const inserted = await tx
      .insert(ordersTable)
      .values({
        id: makeId(),
        customerName: order.customerName,
        customerEmail: order.customerEmail,
        instagramUsername: order.instagramUsername,
        planName: order.planName,
        planSlug: order.planSlug,
        quantity: order.quantity,
        price: order.price !== undefined ? order.price.toString() : null,
        checkoutIdentity: order.checkoutIdentity,
        niche: order.niche,
        notes: order.notes,
        postLink: order.postLink,
        status: (order.status ?? "pending") as OrderStatus,
        utm: order.utm,
      })
      .returning();

    return rowToOrder(inserted[0]);
  });
}

/**
 * Create an awaiting_payment pre-order.
 *
 * Guarantees at most ONE unpaid order per (handle + planSlug) pair:
 * - Same handle + same planSlug already awaiting → reuse that row (refresh
 *   contact info, bump attempt counter).
 * - Same handle + DIFFERENT planSlug → leave the other plan's order untouched.
 *   The webhook can now identify the plan precisely, so multiple plans can
 *   coexist as awaiting_payment simultaneously.
 *
 * If the customer already PAID for any plan (status ≠ awaiting_payment) it is
 * always left untouched.
 */
export async function addPreOrder(
  preorder: Omit<Order, "id" | "createdAt" | "status" | "updatedAt" | "checkoutAttempts">,
): Promise<{ order: Order; reused: boolean; cancelledIds: string[] }> {
  const handleKey = normalizeHandle(preorder.instagramUsername);
  // Lock on (handle + planSlug) so concurrent requests for the SAME plan are
  // serialised, while different plans for the same handle can proceed in parallel.
  const lockKey = `${handleKey}|${preorder.planSlug ?? ""}`;

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`);

    // Fetch awaiting_payment rows for this handle + this plan only.
    const samePlan = await tx
      .select()
      .from(ordersTable)
      .where(
        and(
          eq(ordersTable.status, "awaiting_payment"),
          sql`REGEXP_REPLACE(LOWER(${ordersTable.instagramUsername}), '^@+', '') = ${handleKey}`,
          preorder.planSlug
            ? eq(ordersTable.planSlug, preorder.planSlug)
            : sql`${ordersTable.planSlug} IS NULL`,
        ),
      )
      .orderBy(desc(ordersTable.createdAt));

    const cancelledIds: string[] = [];

    if (samePlan[0]) {
      const ageMs = Date.now() - new Date(samePlan[0].createdAt).getTime();
      if (ageMs <= 60_000) {
        // Within 60-second window: reuse the existing row.
        // This covers rapid re-clicks and page refreshes without creating duplicates.
        const updated = await tx
          .update(ordersTable)
          .set({
            customerEmail: preorder.customerEmail,
            customerName: preorder.customerName,
            planName: preorder.planName,
            // FIX (Bug 4): also update planSlug and quantity so that a plan
            // switch within the 60-second window picks up the correct values.
            planSlug: preorder.planSlug ?? samePlan[0].planSlug,
            quantity: preorder.quantity ?? samePlan[0].quantity,
            price:
              preorder.price !== undefined
                ? preorder.price.toString()
                : samePlan[0].price,
            checkoutIdentity: preorder.checkoutIdentity ?? samePlan[0].checkoutIdentity,
            postLink: preorder.postLink ?? samePlan[0].postLink,
            utm: preorder.utm ?? samePlan[0].utm,
            checkoutAttempts: sql`${ordersTable.checkoutAttempts} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(ordersTable.id, samePlan[0].id))
          .returning();

        // Cancel stale duplicates of the same plan (belt-and-suspenders).
        if (samePlan.length > 1) {
          const staleIds = samePlan.slice(1).map((r) => r.id);
          await tx
            .update(ordersTable)
            .set({ status: "cancelled", updatedAt: new Date() })
            .where(inArray(ordersTable.id, staleIds));
          cancelledIds.push(...staleIds);
        }

        return { order: rowToOrder(updated[0]), reused: true, cancelledIds };
      }
      // Older than 60 seconds: new independent purchase attempt.
      // Cancel ALL old awaiting_payment rows for this handle+plan so only the
      // fresh entry exists. This prevents stale pre-orders from:
      //   1. Accumulating indefinitely and cluttering the admin panel.
      //   2. Triggering spurious cart-recovery emails for "abandoned" carts.
      //   3. Being accidentally matched by a future webhook retry.
      // The webhook always stamps perfectpay_order_id on mark-paid, so cancelling
      // old rows here cannot affect in-flight payments.
      const staleAllIds = samePlan.map((r) => r.id);
      await tx
        .update(ordersTable)
        .set({ status: "cancelled", updatedAt: new Date() })
        .where(inArray(ordersTable.id, staleAllIds));
      cancelledIds.push(...staleAllIds);
    }

    const inserted = await tx
      .insert(ordersTable)
      .values({
        id: makeId(),
        customerName: preorder.customerName,
        customerEmail: preorder.customerEmail,
        instagramUsername: preorder.instagramUsername,
        planName: preorder.planName,
        planSlug: preorder.planSlug,
        quantity: preorder.quantity,
        price:
          preorder.price !== undefined ? preorder.price.toString() : null,
        checkoutIdentity: preorder.checkoutIdentity,
        niche: preorder.niche,
        postLink: preorder.postLink,
        utm: preorder.utm,
        status: "awaiting_payment",
      })
      .returning();

    return { order: rowToOrder(inserted[0]), reused: false, cancelledIds };
  });
}

export async function updateOrderStatus(
  id: string,
  status: OrderStatus,
  notes?: string,
): Promise<boolean> {
  const result = await updateOrderStatusWithTransition(id, status, notes);
  return result.found;
}

export interface OrderTransition {
  found: boolean;
  before?: Order; // snapshot before mutation (only when found)
  after?: Order; // snapshot after mutation (only when found)
  /** True iff the status field actually changed value. */
  statusChanged: boolean;
}

/**
 * Atomic read-modify-write for order status. Returns both pre/post snapshots
 * so callers can decide whether a real status transition occurred without
 * risking a TOCTOU race against a concurrent PATCH.
 */
export async function updateOrderStatusWithTransition(
  id: string,
  status: OrderStatus,
  notes?: string,
): Promise<OrderTransition> {
  return db.transaction(async (tx) => {
    const beforeRows = await tx
      .select()
      .from(ordersTable)
      .where(eq(ordersTable.id, id))
      .limit(1);
    if (!beforeRows[0]) return { found: false, statusChanged: false };

    const before = rowToOrder(beforeRows[0]);

    const updated = await tx
      .update(ordersTable)
      .set({
        status,
        notes: notes !== undefined ? notes : beforeRows[0].notes,
        updatedAt: new Date(),
      })
      .where(eq(ordersTable.id, id))
      .returning();

    const after = rowToOrder(updated[0]);
    return {
      found: true,
      before,
      after,
      statusChanged: before.status !== after.status,
    };
  });
}

/**
 * Find the most recent PAID order for a customer email (any status except
 * awaiting_payment and cancelled). Used by the upsell02 webhook handler to
 * retrieve the customer's Instagram handle when no pre-order exists.
 */
export async function findLatestPaidOrderByEmail(email: string): Promise<Order | null> {
  const normEmail = email.trim().toLowerCase();
  const rows = await db
    .select()
    .from(ordersTable)
    .where(
      and(
        sql`LOWER(${ordersTable.customerEmail}) = ${normEmail}`,
        inArray(ordersTable.status, ["pending", "submitted", "in_progress", "completed", "partial"] as OrderStatus[]),
      ),
    )
    .orderBy(desc(ordersTable.createdAt))
    .limit(1);
  return rows[0] ? rowToOrder(rows[0]) : null;
}

/**
 * Find any order previously created/marked from this Perfect Pay payment.
 * Used by the webhook stub-creation path to be idempotent against retries:
 * Perfect Pay frequently re-delivers the same webhook, and we must not create
 * a second stub order for the same payment.
 */
export async function findOrderByPerfectpayOrderId(
  perfectpayOrderId: string,
): Promise<Order | null> {
  const rows = await db
    .select()
    .from(ordersTable)
    .where(eq(ordersTable.perfectpayOrderId, perfectpayOrderId))
    .orderBy(desc(ordersTable.createdAt))
    .limit(1);
  return rows[0] ? rowToOrder(rows[0]) : null;
}

/**
 * Find recent awaiting_payment orders for a given planSlug, regardless of
 * email. Used as a fallback in the webhook when the customer paid with a
 * different email than the one on the pre-order.
 */
export async function findRecentAwaitingOrdersByPlanSlug(
  planSlug: string,
  since: Date,
): Promise<Order[]> {
  const rows = await db
    .select()
    .from(ordersTable)
    .where(
      and(
        eq(ordersTable.status, "awaiting_payment"),
        eq(ordersTable.planSlug, planSlug),
        gte(ordersTable.createdAt, since),
      ),
    )
    .orderBy(desc(ordersTable.createdAt));
  return rows.map(rowToOrder);
}

/**
 * Find awaiting_payment orders created between 15 minutes and 72 hours ago.
 * Used by the cart recovery scheduler to send a one-time recovery email.
 * Orders newer than 15 min haven't had enough time to pay; orders older than
 * 72 h are considered stale and not worth emailing.
 */
export async function findOrdersEligibleForCartRecovery(): Promise<Order[]> {
  const now = new Date();
  const olderThan = new Date(now.getTime() - 15 * 60 * 1000);       // > 15 min old
  const newerThan = new Date(now.getTime() - 72 * 60 * 60 * 1000);  // < 72 h old

  const rows = await db
    .select()
    .from(ordersTable)
    .where(
      and(
        eq(ordersTable.status, "awaiting_payment"),
        lte(ordersTable.createdAt, olderThan),
        gte(ordersTable.createdAt, newerThan),
      ),
    )
    .orderBy(desc(ordersTable.createdAt));
  return rows.map(rowToOrder);
}

export async function findAwaitingOrdersByEmail(email: string): Promise<Order[]> {
  const normEmail = email.trim().toLowerCase();
  const rows = await db
    .select()
    .from(ordersTable)
    .where(
      and(
        sql`LOWER(${ordersTable.customerEmail}) = ${normEmail}`,
        eq(ordersTable.status, "awaiting_payment"),
      ),
    )
    .orderBy(desc(ordersTable.createdAt));
  return rows.map(rowToOrder);
}

export type MarkPaidResult =
  | { ok: true; order: Order }
  | { ok: false; reason: "not_found" | "wrong_status" | "duplicate_perfectpay_order_id"; order?: Order };

/**
 * Atomic transition awaiting_payment → pending + stamp paidAt. Returns
 * `wrong_status` if caller tries to mark an order that isn't currently
 * awaiting_payment (prevents accidentally double-firing the auto_received
 * email or overwriting paidAt on a re-marked order). Implemented as a
 * conditional UPDATE with WHERE-status guard so two concurrent mark-paid
 * calls can't both succeed.
 */
export async function markOrderPaid(
  id: string,
  webhookData?: { perfectpayOrderId?: string; perfectpayProductName?: string },
): Promise<MarkPaidResult> {
  const now = new Date();
  let updated;
  try {
    updated = await db
      .update(ordersTable)
      .set({
        status: "pending",
        paidAt: now,
        updatedAt: now,
        ...(webhookData?.perfectpayOrderId !== undefined && { perfectpayOrderId: webhookData.perfectpayOrderId }),
        ...(webhookData?.perfectpayProductName !== undefined && { perfectpayProductName: webhookData.perfectpayProductName }),
      })
      .where(
        and(eq(ordersTable.id, id), eq(ordersTable.status, "awaiting_payment")),
      )
      .returning();
  } catch (err) {
    // Race-safety: the partial unique index on perfectpay_order_id rejects
    // any second order trying to attach the same Perfect Pay transaction.
    // Treat as "already processed" so concurrent webhooks settle cleanly.
    const code = (err as { code?: string } | null)?.code;
    const constraint = (err as { constraint?: string } | null)?.constraint;
    if (code === "23505" && constraint === "orders_perfectpay_order_id_unique_idx") {
      return { ok: false, reason: "duplicate_perfectpay_order_id" };
    }
    throw err;
  }

  if (updated[0]) return { ok: true, order: rowToOrder(updated[0]) };

  // Update affected zero rows — disambiguate not_found vs wrong_status.
  const current = await db
    .select()
    .from(ordersTable)
    .where(eq(ordersTable.id, id))
    .limit(1);
  if (!current[0]) return { ok: false, reason: "not_found" };
  return { ok: false, reason: "wrong_status", order: rowToOrder(current[0]) };
}

/**
 * Update the Instagram handle on an order. Used when the customer reaches
 * out saying their @ was wrong — admin fixes the handle, then clicks Retry
 * so the dispatch goes out with the corrected target.
 * The stored value is the cleaned handle (lowercased, no leading @).
 */
export async function updateOrderInstagramUsername(
  id: string,
  newHandle: string,
): Promise<{ found: boolean; before?: Order; after?: Order }> {
  const cleaned = normalizeHandle(newHandle);
  if (!cleaned) return { found: false };
  const before = await getOrderById(id);
  if (!before) return { found: false };
  const updated = await db
    .update(ordersTable)
    .set({ instagramUsername: cleaned, updatedAt: new Date() })
    .where(eq(ordersTable.id, id))
    .returning();
  if (updated.length === 0) return { found: false };
  return { found: true, before, after: rowToOrder(updated[0]) };
}

/** Returns true if an order was removed, false if no order with that id existed. */
export async function removeOrder(id: string): Promise<boolean> {
  const deleted = await db
    .delete(ordersTable)
    .where(eq(ordersTable.id, id))
    .returning({ id: ordersTable.id });
  return deleted.length > 0;
}

/**
 * Returns true if the given email has at least one paid order (any status that
 * is not awaiting_payment or cancelled). Used by the email sequence runner to
 * stop sending follow-up emails to customers who have already converted.
 */
export async function hasPaidOrderForEmail(email: string): Promise<boolean> {
  const normEmail = email.trim().toLowerCase();
  const rows = await db
    .select({ id: ordersTable.id })
    .from(ordersTable)
    .where(
      and(
        sql`LOWER(${ordersTable.customerEmail}) = ${normEmail}`,
        inArray(ordersTable.status, ["pending", "submitted", "in_progress", "completed", "partial"]),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/** Returns true if the email has a paid likes upsell order (planSlug starts with 'likes-'). */
export async function hasPaidLikesOrderForEmail(email: string): Promise<boolean> {
  const normEmail = email.trim().toLowerCase();
  const rows = await db
    .select({ id: ordersTable.id })
    .from(ordersTable)
    .where(
      and(
        sql`LOWER(${ordersTable.customerEmail}) = ${normEmail}`,
        sql`${ordersTable.planSlug} LIKE 'likes-%'`,
        inArray(ordersTable.status, ["pending", "submitted", "in_progress", "completed", "partial"]),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/** Returns true if the email has a paid views upsell order (planSlug starts with 'views-'). */
export async function hasPaidViewsOrderForEmail(email: string): Promise<boolean> {
  const normEmail = email.trim().toLowerCase();
  const rows = await db
    .select({ id: ordersTable.id })
    .from(ordersTable)
    .where(
      and(
        sql`LOWER(${ordersTable.customerEmail}) = ${normEmail}`,
        sql`${ordersTable.planSlug} LIKE 'views-%'`,
        inArray(ordersTable.status, ["pending", "submitted", "in_progress", "completed", "partial"]),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/**
 * Returns true if the email has a main follower plan order that was paid
 * and then cancelled (refunded). Used to skip upsell emails to refunded customers.
 */
export async function hasRefundedMainOrderForEmail(email: string): Promise<boolean> {
  const normEmail = email.trim().toLowerCase();
  const rows = await db
    .select({ id: ordersTable.id })
    .from(ordersTable)
    .where(
      and(
        sql`LOWER(${ordersTable.customerEmail}) = ${normEmail}`,
        sql`${ordersTable.status} = 'cancelled'`,
        sql`${ordersTable.paidAt} IS NOT NULL`,
        sql`(${ordersTable.planSlug} NOT LIKE 'likes-%' OR ${ordersTable.planSlug} IS NULL)`,
        sql`(${ordersTable.planSlug} NOT LIKE 'views-%' OR ${ordersTable.planSlug} IS NULL)`,
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/**
 * Returns distinct email+handle pairs for customers who paid for a main follower plan
 * (not likes/views) within the last `daysBack` days. Used for retroactive up5 backfill.
 */
export async function findPaidFollowerOrderEmailsInWindow(
  daysBack: number,
): Promise<Array<{ email: string; instagramUsername: string }>> {
  const since = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000);
  const rows = await db
    .select({
      email: ordersTable.customerEmail,
      instagramUsername: ordersTable.instagramUsername,
    })
    .from(ordersTable)
    .where(
      and(
        inArray(ordersTable.status, ["pending", "submitted", "in_progress", "completed", "partial"]),
        sql`${ordersTable.paidAt} >= ${since}`,
        sql`(${ordersTable.planSlug} NOT LIKE 'likes-%' OR ${ordersTable.planSlug} IS NULL)`,
        sql`(${ordersTable.planSlug} NOT LIKE 'views-%' OR ${ordersTable.planSlug} IS NULL)`,
      ),
    )
    .orderBy(desc(ordersTable.paidAt));

  // Deduplicate by email (case-insensitive)
  const seen = new Set<string>();
  return rows.filter((r) => {
    const key = r.email.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Returns distinct email+handle pairs for customers who paid for a likes upsell
 * within the last `daysBack` days. Used for retroactive up6 backfill.
 */
export async function findPaidLikesOrderEmailsInWindow(
  daysBack: number,
): Promise<Array<{ email: string; instagramUsername: string }>> {
  const since = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000);
  const rows = await db
    .select({
      email: ordersTable.customerEmail,
      instagramUsername: ordersTable.instagramUsername,
    })
    .from(ordersTable)
    .where(
      and(
        sql`${ordersTable.planSlug} LIKE 'likes-%'`,
        inArray(ordersTable.status, ["pending", "submitted", "in_progress", "completed", "partial"]),
        sql`${ordersTable.paidAt} >= ${since}`,
      ),
    )
    .orderBy(desc(ordersTable.paidAt));

  const seen = new Set<string>();
  return rows.filter((r) => {
    const key = r.email.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
