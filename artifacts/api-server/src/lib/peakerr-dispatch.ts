/**
 * Peakerr automatic dispatch service.
 *
 * Runs on a setInterval from server/index.ts and handles:
 * - Dispatching pending orders when their scheduled time arrives
 * - Syncing status of in-flight orders
 * - Sending low-balance alert emails
 * - Retry with fallback service
 */

import {
  findOrdersReadyForDispatch,
  claimOrderForDispatch,
  savePeakerrOrderId,
  markPeakerrFailed,
  updatePeakerrStatus,
  findActivelyDispatchedOrders,
  findAllDispatchedOrders,
  schedulePeakerrDispatch,
  scheduleNextPeakerrChunk,
  resetForRetry,
  findStuckPaidOrdersForRecovery,
  releaseDeadDispatchClaims,
  incrementDispatchedQty,
  setNextChunkAt,
  insertPeakerrChunk,
  updatePeakerrChunkStatus,
  upsertPeakerrChunk,
  getChunkCountForOrder,
  getChunksForOrder,
  getLiveChunkQty,
  restorePeakerrOrderIdFromChunks,
  incrementDeliveredQty,
  forceSetPeakerrOrderId,
} from "./peakerr-store";
import { kvGet, kvSet } from "./kv-store";
import { placeOrder, getOrderStatus, getBalance } from "./peakerr";
import { sendCustomEmail } from "./email";
import {
  appendEmailLog,
  claimAutoEmail,
  finalizeAutoEmail,
  hasAutoEmailBeenSent,
} from "./email-store";
import { updateOrderStatus, getOrderById, type Order } from "./orders-store";
import {
  TPL_AUTO_PROCESSING,
  TPL_AUTO_DELIVERED,
  TPL_AUTO_NEEDS_POST_LINK,
  getServiceLabel,
} from "./email-templates-server";
import { logger } from "./logger";

import {
  getServiceForRetry,
  hasNextService,
  getLikesServiceForRetry,
  hasNextLikesService,
  getViewsServiceForRetry,
  hasNextViewsService,
} from "./peakerr-services";
export const DISPATCH_DELAY_MINUTES = Number(
  process.env.PEAKERR_DISPATCH_DELAY_MINUTES ?? "15",
);
const INTER_CHUNK_DELAY_MS =
  Number(process.env.PEAKERR_INTER_CHUNK_DELAY_MINUTES ?? "10") * 60_000;
const LOW_BALANCE_THRESHOLD = Number(
  process.env.PEAKERR_LOW_BALANCE_THRESHOLD ?? "50",
);

const ADMIN_ALERT_EMAIL =
  process.env.ADMIN_ALERT_EMAIL || "instapopsoftware@gmail.com";

/**
 * Total followers to deliver to Peakerr per plan slug (including bonus).
 * Falls back to order.quantity if the slug isn't found.
 */
const PLAN_PEAKERR_TOTAL: Record<string, number> = {
  // Followers
  "2k":   2_000,     // Starter: 2k flat, no bonus
  "6k":   6_000,     // Growth: 6k flat, no bonus
  "10k":  10_500,    // Pro: 10k + 500 bonus
  "20k":  21_000,    // Authority: 20k + 1k bonus
  "40k":  42_500,    // Influencer: 40k + 2.5k bonus
  "100k": 105_000,   // Scale: 100k + 5k bonus
  "200k": 215_000,   // Dominance: 200k + 15k bonus
  "400k": 425_000,   // Ultimate: 400k + 25k bonus
  "1M":   1_050_000, // DEFINITIVE: 1M + 50k bonus
  // Likes
  "likes-6k":    6_500,   // 6k + 500 bonus
  "likes-10k":  11_000,   // 10k + 1k bonus
  "likes-40k":  44_000,   // 40k + 4k bonus
  "likes-100k": 110_000,  // 100k + 10k bonus
  // Views
  "views-6k":    6_600,   // 6k + 600 bonus
  "views-10k":  11_000,   // 10k + 1k bonus
  "views-40k":  44_000,   // 40k + 4k bonus
  "views-100k": 110_000,  // 100k + 10k bonus
  // Niche Upsell
  "upsell02-20k":  21_000,
  "upsell02-100k": 105_000,
  "upsell02-200k": 215_000,
  "upsell02-400k": 425_000,
};

/** Maximum quantity per individual Peakerr API call. */
const PEAKERR_MAX_CHUNK = 100_000;

/**
 * Split a total quantity into chunks of at most PEAKERR_MAX_CHUNK.
 * e.g. 150_000 → [100_000, 50_000]
 */
function splitIntoChunks(total: number): number[] {
  const chunks: number[] = [];
  let remaining = total;
  while (remaining > 0) {
    chunks.push(Math.min(remaining, PEAKERR_MAX_CHUNK));
    remaining -= PEAKERR_MAX_CHUNK;
  }
  return chunks;
}

/**
 * Build a slug→peakerrTotal override map from the plan config stored in the DB.
 * Falls back to an empty map if the config is missing or malformed.
 * Uses the explicit delivery + bonus split when configured, otherwise keeps
 * supporting legacy peakerrTotal-only entries.
 */
async function loadPlanConfigOverrides(): Promise<Record<string, number>> {
  try {
    const out: Record<string, number> = {};
    const rawConfigs = await Promise.all(
      ["normal", "niche", "likes", "views", "upsell02"].map(async (frontType) => ({
        frontType,
        raw: await kvGet(`plan_config:${frontType}`),
      })),
    );
    for (const { frontType, raw } of rawConfigs) {
      if (!raw) continue;
      const parsed = JSON.parse(raw) as Array<{
        slug?: string;
        peakerrTotal?: number;
        peakerrDelivery?: number;
        peakerrBonus?: number;
      }>;
      if (!Array.isArray(parsed)) continue;
      for (const entry of parsed) {
        const total = typeof entry.peakerrDelivery === "number"
          ? entry.peakerrDelivery + (typeof entry.peakerrBonus === "number" ? entry.peakerrBonus : 0)
          : entry.peakerrTotal;
        if (entry.slug && typeof total === "number" && total > 0) {
          out[`${frontType}:${entry.slug}`] = total;
          // Keep a slug-only key for engagement plans and backwards compatibility.
          if (frontType !== "niche") out[entry.slug] = total;
        }
      }
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * Get the Peakerr delivery chunks for an order.
 * Priority: DB plan config override → PLAN_PEAKERR_TOTAL hardcoded → order.quantity fallback.
 */
function getPeakerrChunks(
  planSlug: string | null | undefined,
  fallbackQuantity: number,
  configOverrides: Record<string, number> = {},
  niche?: "aleatorio" | "nichado" | "upsell02",
): number[] {
  const tier = niche === "upsell02" ? "upsell02" : niche === "nichado" ? "niche" : "normal";
  const fromConfig = planSlug
    ? configOverrides[`${tier}:${planSlug}`] ?? configOverrides[planSlug]
    : undefined;
  const fromHardcoded = planSlug ? PLAN_PEAKERR_TOTAL[planSlug] : undefined;
  const total = fromConfig ?? fromHardcoded ?? fallbackQuantity;
  return splitIntoChunks(total);
}

// Prevent concurrent runs of the same tick loop
let dispatchRunning = false;
let syncRunning = false;
let recoveryRunning = false;

// Recovery thresholds
const RECOVERY_PAID_GRACE_MIN = Math.max(
  DISPATCH_DELAY_MINUTES + 5,
  20,
);
const DEAD_CLAIM_STALE_MIN = 30;
const RECOVERY_MAX_PER_TICK = 20;

// Track last low-balance alert so we don't spam
let lastLowBalanceAlertAt = 0;
const LOW_BALANCE_ALERT_COOLDOWN_MS = 4 * 60 * 60_000; // 4 hours

// ─────────────────────────────────────────────────────────────────────────────

export { schedulePeakerrDispatch };

/** Choose the right service chain based on the order's plan slug. */
async function getServiceIdForOrder(planSlug: string | null | undefined, retries: number): Promise<number> {
  if (planSlug?.startsWith("likes-")) return getLikesServiceForRetry(retries);
  if (planSlug?.startsWith("views-")) return getViewsServiceForRetry(retries);
  return getServiceForRetry(retries);
}

async function hasNextServiceForOrder(planSlug: string | null | undefined, retries: number): Promise<boolean> {
  if (planSlug?.startsWith("likes-")) return hasNextLikesService(retries);
  if (planSlug?.startsWith("views-")) return hasNextViewsService(retries);
  return hasNextService(retries);
}

/**
 * Build the Instagram profile link from a handle or full URL.
 * - Strips leading @ if present.
 * - If the value is already a full Instagram URL, returns it as-is (avoids double-prepend).
 */
function instagramLink(username: string): string {
  const trimmed = username.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  // Strip leading @ and any whitespace (spaces inside handle break Peakerr)
  const clean = trimmed.replace(/^@+/, "").replace(/\s+/g, "");
  return `https://www.instagram.com/${clean}/`;
}

/**
 * Fire an automatic template email and log it — non-blocking, never throws.
 */
function fireAutoEmail(
  order: Order,
  tpl: { templateId: "auto_received" | "auto_processing" | "auto_delivered" | "auto_needs_handle" | "auto_needs_post_link"; subject: string; buildHtmlBody: (v: { customerName: string; instagramUsername: string; quantity: number; serviceLabel?: string }) => string },
): void {
  const innerHtml = tpl.buildHtmlBody({
    customerName: order.customerName ?? "",
    instagramUsername: order.instagramUsername,
    quantity: order.quantity,
    serviceLabel: getServiceLabel(order.planSlug),
  });
  void claimAutoEmail({
    orderId: order.id,
    customerEmail: order.customerEmail,
    subject: tpl.subject,
    htmlBody: innerHtml,
    templateId: tpl.templateId,
    source: "auto",
  }).then((claimed) => {
    if (!claimed) {
      logger.info({ orderId: order.id, templateId: tpl.templateId }, "Skipping duplicate automatic email");
      return;
    }
    return sendCustomEmail(order.customerEmail, tpl.subject, innerHtml, { orderId: order.id })
      .then((sendResult) => finalizeAutoEmail(order.id, tpl.templateId, sendResult))
      .catch((err) => finalizeAutoEmail(order.id, tpl.templateId, {
        success: false,
        error: err instanceof Error ? err.message : String(err),
      }));
  })
    .catch((err) =>
      logger.error({ err, orderId: order.id, templateId: tpl.templateId }, "Auto email failed"),
    );
}

/**
 * Dispatch all orders whose scheduled time has arrived.
 * Called every minute by the setInterval in index.ts.
 */
export async function dispatchPendingOrders(): Promise<void> {
  if (dispatchRunning) {
    logger.warn("Peakerr dispatch already running, skipping tick");
    return;
  }
  dispatchRunning = true;
  try {
    const orders = await findOrdersReadyForDispatch();
    if (orders.length === 0) return;

    logger.info({ count: orders.length }, "Peakerr dispatch: processing orders");

    // Load plan config overrides once for the whole batch (DB read, not per-order)
    const configOverrides = await loadPlanConfigOverrides();

    for (const order of orders) {
      const serviceId = await getServiceIdForOrder(order.planSlug, order.peakerrRetries ?? 0);
      await dispatchOrder(order, serviceId, configOverrides);
    }
  } catch (err) {
    logger.error({ err }, "Peakerr dispatchPendingOrders error");
  } finally {
    dispatchRunning = false;
  }
}

async function dispatchOrder(
  order: Order,
  serviceId: number,
  configOverrides: Record<string, number> = {},
): Promise<void> {
  // Hard guard: never dispatch a stub order whose handle is still the placeholder
  // sentinel set by the webhook when no pre-order existed. The operator must edit
  // the @ in admin first; only then will Retry produce a valid Peakerr request.
  if (order.instagramUsername.toLowerCase().startsWith("__needs_handle__")) {
    logger.warn(
      { orderId: order.id, handle: order.instagramUsername },
      "dispatchOrder: refusing to dispatch stub order with placeholder handle — edit @ in admin first",
    );
    return;
  }

  // Hard guard: Instagram usernames never contain '@'. If the handle looks like
  // an email address the customer put their email in the wrong field — dispatch
  // would create a Peakerr order for an invalid URL. Block and surface a clear
  // error so the admin knows to fix the handle before retrying.
  const handleStripped = order.instagramUsername.replace(/^@+/, "").trim();
  if (!handleStripped.startsWith("http") && handleStripped.includes("@")) {
    logger.error(
      { orderId: order.id, handle: order.instagramUsername },
      "dispatchOrder: handle looks like an email address — edit the Instagram @ in admin first",
    );
    await markPeakerrFailed(
      order.id,
      "Handle looks like an email — set the real Instagram username and retry",
    );
    return;
  }

  // Atomically claim the order before touching the Peakerr API.
  // If another concurrent call (timer + manual trigger) already claimed it,
  // abort here — prevents duplicate Peakerr orders.
  const claimed = await claimOrderForDispatch(order.id);
  if (!claimed) {
    logger.warn(
      { orderId: order.id },
      "dispatchOrder: order already claimed by another process — skipping to prevent double-order",
    );
    return;
  }

  // Likes and views orders MUST have a post link — they target a specific post,
  // not the profile. Falling back to the profile URL would silently deliver to
  // the wrong place. Abort and mark failed so the admin can set the link and retry.
  if ((order.planSlug?.startsWith("likes-") || order.planSlug?.startsWith("views-")) && !order.postLink) {
    logger.error(
      { orderId: order.id, planSlug: order.planSlug },
      "dispatchOrder: refusing to dispatch likes/views order without postLink — set post link in admin first",
    );
    await markPeakerrFailed(order.id, "Post link required for likes/views — set it in admin and retry");
    // Alert admin
    void sendCustomEmail(
      ADMIN_ALERT_EMAIL,
      `⚠️ Follow-me — Likes/Views order missing post link: ${order.id}`,
      `<p>Order <strong>${order.id}</strong> (${order.planName ?? order.planSlug}) for <strong>${order.customerEmail}</strong> reached dispatch without a post link.</p>
       <p><strong>Action required:</strong> open admin, set the post link on this order, then click Retry.</p>`,
      { orderId: order.id },
    ).catch((err) => logger.error({ err, orderId: order.id }, "Failed to send missing-post-link alert"));
    // Ask the customer for their post link at most once, even if a manual
    // dispatch and the background worker reach this state simultaneously.
    const html = TPL_AUTO_NEEDS_POST_LINK.buildHtmlBody({
      customerName: order.customerName ?? "",
      quantity: order.quantity,
      planName: order.planName ?? order.planSlug ?? "your plan",
      orderId: order.id,
    });
    void claimAutoEmail({
      orderId: order.id,
      customerEmail: order.customerEmail,
      subject: TPL_AUTO_NEEDS_POST_LINK.subject,
      htmlBody: html,
      templateId: "auto_needs_post_link",
      source: "auto",
    }).then((emailClaimed) => {
      if (!emailClaimed) return;
      return sendCustomEmail(order.customerEmail, TPL_AUTO_NEEDS_POST_LINK.subject, html, { orderId: order.id })
        .then((sendResult) => finalizeAutoEmail(order.id, "auto_needs_post_link", sendResult));
    }).catch((err) => logger.error({ err, orderId: order.id }, "Failed to send post-link request email to customer"));
    return;
  }

  const link = order.postLink ? order.postLink : instagramLink(order.instagramUsername);

  // Compute how many followers still need to be sent to Peakerr.
  // On a first dispatch alreadyDispatched is 0, so remainingQty == totalTarget.
  // On a retry after a partial failure, alreadyDispatched reflects the chunks
  // that were already accepted by Peakerr, so we only send the delta.
  const slug = order.planSlug ?? "";
  const tier = order.niche === "upsell02" ? "upsell02" : order.niche === "nichado" ? "niche" : "normal";
  const totalTarget =
    configOverrides[`${tier}:${slug}`]
    ?? configOverrides[slug]
    ?? PLAN_PEAKERR_TOTAL[slug]
    ?? order.quantity;
  const alreadyDispatched = order.peakerrDispatchedQty ?? 0;

  // On retries: effectiveDispatched = already-delivered (from partial cycles)
  // + currently-live chunks. This prevents over-delivery on both cancellation
  // retries (deliveredQty=0, liveQty=0 → full re-dispatch) and partial retries
  // (deliveredQty=7000, liveQty=3000 → nothing to add).
  const alreadyDelivered = order.peakerrDeliveredQty ?? 0;
  let effectiveDispatched = alreadyDispatched;
  if ((order.peakerrRetries ?? 0) > 0) {
    const liveQty = await getLiveChunkQty(order.id);
    if (liveQty > 0 || alreadyDispatched > 0 || alreadyDelivered > 0) {
      effectiveDispatched = alreadyDelivered + liveQty;
    }
  }

  const remainingQty = totalTarget - effectiveDispatched;

  if (remainingQty <= 0) {
    logger.info(
      { orderId: order.id, alreadyDispatched, effectiveDispatched, totalTarget },
      "dispatchOrder: already fully dispatched — nothing to send",
    );
    // If the order lost its peakerr_order_id (e.g. after a retry reset) but
    // live chunks still exist, restore the ID so the admin UI reflects the
    // real state and bulk-sync can pick it up.
    if (!order.peakerrOrderId) {
      const restored = await restorePeakerrOrderIdFromChunks(order.id);
      if (restored.restored) {
        logger.info(
          { orderId: order.id, peakerrOrderId: restored.peakerrOrderId },
          "dispatchOrder: auto-restored peakerr_order_id from live chunks",
        );
      }
    }
    return;
  }

  const chunks = splitIntoChunks(remainingQty);
  const totalQty = alreadyDispatched + remainingQty;

  logger.info(
    { orderId: order.id, serviceId, link, planSlug: order.planSlug, totalTarget, alreadyDispatched, remainingQty, chunks: chunks.length },
    "Dispatching Peakerr order",
  );

  const peakerrOrderIds: number[] = [];
  const chunkQty = chunks[0]!;
  const result = await placeOrder(link, chunkQty, serviceId);

  if (!result.ok) {
      logger.error(
        { orderId: order.id, serviceId, chunk: 1, of: chunks.length, error: result.error },
        "Peakerr dispatch chunk failed",
      );
      // If no new chunks succeeded at all (whether first attempt or a retry),
      // mark the order as failed so the stuck dispatch claim is released and
      // the admin can see the failure and retry manually.
      await markPeakerrFailed(order.id, result.error);
        // Alert admin by email so the failure doesn't go unnoticed
        void sendCustomEmail(
          ADMIN_ALERT_EMAIL,
          `⚠️ Follow-me — Peakerr dispatch failed: ${order.instagramUsername}`,
          `<p>Automatic follower delivery failed for order <strong>${order.id}</strong>.</p>
           <p><strong>Instagram:</strong> @${order.instagramUsername.replace(/^@+/, "")}</p>
           <p><strong>Plan:</strong> ${order.planName ?? order.planSlug ?? "?"} (${order.quantity.toLocaleString()} followers)</p>
           <p><strong>Peakerr error:</strong> ${result.error}</p>
           <p>Previous attempt qty: ${alreadyDispatched.toLocaleString()} (all chunks cancelled by Peakerr).</p>
           <p>Please use the "Retry" button in the admin panel to resend.</p>`,
          { orderId: "admin-alert" },
        ).catch((err) => logger.error({ err, orderId: order.id }, "Failed to send dispatch-failed alert email"));
      return;
  }

  peakerrOrderIds.push(result.orderId);
    // Persist dispatched quantity immediately after each successful chunk so
    // that a retry always knows exactly how much has already been sent.
  await incrementDispatchedQty(order.id, chunkQty);
    // Record this sub-order in the chunk tracking table for per-chunk history
  await insertPeakerrChunk(
    order.id,
    result.orderId,
    serviceId,
    chunkQty,
    (order.peakerrRetries ?? 0) + 1,
  );
  logger.info(
    { orderId: order.id, chunk: 1, of: chunks.length, peakerrOrderId: result.orderId, chunkQty },
    "Peakerr chunk placed",
  );

  // Never sleep while holding the dispatch worker. Persist the next due time;
  // a later worker tick resumes from peakerrDispatchedQty.
  if (chunks.length > 1) {
    const nextChunkAt = new Date(Date.now() + INTER_CHUNK_DELAY_MS);
    await scheduleNextPeakerrChunk(order.id, nextChunkAt);
    logger.info(
      { orderId: order.id, remainingChunks: chunks.length - 1, delayMs: INTER_CHUNK_DELAY_MS, nextChunkAt },
      "Peakerr next chunk scheduled",
    );
    return;
  }

  void totalQty;

  if (peakerrOrderIds.length === 0) return;

  const allChunks = await getChunksForOrder(order.id);
  const idsString = allChunks.map((chunk) => chunk.peakerrOrderId).join(",");
  const saved = await savePeakerrOrderId(order.id, idsString, serviceId);
  if (!saved) {
    logger.warn(
      { orderId: order.id, peakerrOrderIds },
      "savePeakerrOrderId: order already had a Peakerr order ID (race condition ignored)",
    );
    return;
  }

  await updateOrderStatus(order.id, "submitted");

  // Only send the "processing" email once — retries should not re-send it.
  const processingAlreadySent = await hasAutoEmailBeenSent(order.id, "auto_processing");
  if (!processingAlreadySent) {
    fireAutoEmail(order, TPL_AUTO_PROCESSING);
  } else {
    logger.info(
      { orderId: order.id },
      "Skipping auto_processing email — already sent for this order",
    );
  }

  logger.info(
    { orderId: order.id, peakerrOrderIds, totalChunks: chunks.length, totalQty, serviceId },
    "Peakerr order(s) placed successfully",
  );
}

/**
 * Aggregate multiple Peakerr chunk statuses into the single worst-case status.
 * Priority: Cancelled > Partial > In progress/Pending > Completed
 */
function aggregatePeakerrStatuses(statuses: string[]): string {
  const lower = statuses.map((s) => s.toLowerCase());
  if (lower.some((s) => s === "cancelled" || s === "canceled")) return "Cancelled";
  if (lower.some((s) => s === "partial")) return "Partial";
  if (lower.every((s) => s === "completed")) return "Completed";
  if (lower.some((s) => s === "in progress" || s === "processing")) return "In progress";
  return statuses[0] ?? "Pending";
}

/**
 * Sync Peakerr statuses for all in-flight orders.
 * Called every 10 minutes by the setInterval in index.ts.
 */
export async function syncPeakerrStatuses(): Promise<void> {
  if (syncRunning) {
    logger.warn("Peakerr sync already running, skipping tick");
    return;
  }
  syncRunning = true;
  try {
    const orders = await findActivelyDispatchedOrders();
    if (orders.length === 0) return;

    logger.info({ count: orders.length }, "Peakerr sync: checking statuses");

    for (const order of orders) {
      if (!order.peakerrOrderId) continue;

      // peakerrOrderId may be a single ID or a comma-separated list of IDs
      // for plans that required multiple Peakerr API calls (>100k followers).
      const ids = order.peakerrOrderId.split(",").map((s) => Number(s.trim())).filter(Boolean);
      if (ids.length === 0) continue;

      // Pre-fetch chunks so we can look up each chunk's original qty
      // when calculating delivered = chunk_qty - remains for Partial chunks.
      const orderChunks = await getChunksForOrder(order.id);
      const chunkQtyMap = new Map(orderChunks.map((c) => [c.peakerrOrderId, c.quantity]));

      const statuses: string[] = [];
      let totalCharge = 0;
      let anyCheckFailed = false;
      // Totals for partial-delivery re-dispatch (only populated when Partial)
      let totalRemains = 0;
      let totalDelivered = 0;
      let hasInvalidPartialRemains = false;

      for (const peakerrId of ids) {
        const result = await getOrderStatus(peakerrId);
        if (!result.ok) {
          logger.warn(
            { orderId: order.id, peakerrOrderId: peakerrId, error: result.error },
            "Peakerr status check failed for chunk",
          );
          anyCheckFailed = true;
          continue;
        }
        statuses.push(result.data.status);
        totalCharge += Number(result.data.charge ?? 0);
        // Track partial delivery amounts for re-dispatch
        if (result.data.status.toLowerCase() === "partial") {
          const chunkQty = chunkQtyMap.get(peakerrId) ?? 0;
          const rawRemains = result.data.remains;
          const remains = typeof rawRemains === "number"
            ? rawRemains
            : typeof rawRemains === "string" && rawRemains.trim() !== ""
              ? Number(rawRemains)
              : NaN;
          // A Partial response without a credible remainder cannot prove the
          // order is finished. Stop safely for an operator instead of treating
          // a missing field as zero and falsely sending the delivery email.
          if (!Number.isFinite(remains) || remains < 0 || (chunkQty > 0 && remains > chunkQty)) {
            hasInvalidPartialRemains = true;
            logger.error(
              { orderId: order.id, peakerrOrderId: peakerrId, remains: rawRemains, chunkQty },
              "Peakerr returned Partial with invalid remains; manual reconciliation required",
            );
            continue;
          }
          totalRemains += remains;
          totalDelivered += Math.max(0, chunkQty - remains);
        }
        // Keep per-chunk status in sync for admin history display
        await updatePeakerrChunkStatus(
          peakerrId,
          result.data.status,
          Number(result.data.charge ?? 0),
        );
      }

      // FIX (Bug 3): Also poll any non-terminal chunks from previous retry
      // attempts that are no longer tracked in order.peakerrOrderId.
      // After a retry, order.peakerrOrderId is overwritten with new IDs, so
      // old in-progress/pending chunks become orphaned from the regular poll.
      // We still update their chunk record statuses so the admin can see them,
      // but we do NOT use them for order-level status transitions (those are
      // driven by the current attempt's IDs only).
      const CHUNK_TERMINAL = new Set(["completed", "cancelled", "canceled", "partial"]);
      const currentIdSet = new Set(ids);
      try {
        const allChunks = await getChunksForOrder(order.id);
        const orphanedChunks = allChunks.filter(
          (c) => !currentIdSet.has(c.peakerrOrderId) && !CHUNK_TERMINAL.has(c.status.toLowerCase()),
        );
        for (const orphan of orphanedChunks) {
          const orphanResult = await getOrderStatus(orphan.peakerrOrderId);
          if (!orphanResult.ok) continue;
          await updatePeakerrChunkStatus(
            orphan.peakerrOrderId,
            orphanResult.data.status,
            Number(orphanResult.data.charge ?? 0),
          );
          logger.info(
            { orderId: order.id, peakerrOrderId: orphan.peakerrOrderId, status: orphanResult.data.status },
            "Sync: updated orphaned chunk from previous attempt",
          );
        }
      } catch (orphanErr) {
        logger.warn({ err: orphanErr, orderId: order.id }, "Sync: orphaned chunk poll failed (non-fatal)");
      }

      if (statuses.length === 0) continue;

      // Use the "worst" status as the representative peakerr status to store
      const worstStatus = aggregatePeakerrStatuses(statuses);
      const chargeToSave = totalCharge > 0 ? totalCharge : undefined;
      await updatePeakerrStatus(order.id, worstStatus, chargeToSave);

      const worstLower = worstStatus.toLowerCase();

      if (!anyCheckFailed && statuses.length === ids.length && worstLower === "completed") {
        await updateOrderStatus(order.id, "completed");
        fireAutoEmail(order, TPL_AUTO_DELIVERED);
        logger.info(
          { orderId: order.id, chunks: ids.length },
          "All Peakerr chunks completed — order marked completed, delivery email sent",
        );
      } else if (worstLower === "cancelled" || worstLower === "canceled") {
        const canAdvance = await hasNextServiceForOrder(order.planSlug, order.peakerrRetries ?? 0);
        if (canAdvance) {
          logger.warn(
            { orderId: order.id, retries: order.peakerrRetries },
            "Peakerr order cancelled — auto-retrying with next service in chain",
          );
          await retryOrderWithFallback(order.id);
        } else {
          await updateOrderStatus(order.id, "cancelled");
          logger.warn({ orderId: order.id }, "Peakerr order cancelled — no further services in chain");
        }
      } else if (worstLower === "partial") {
        if (hasInvalidPartialRemains) {
          await updateOrderStatus(order.id, "partial");
          logger.warn(
            { orderId: order.id },
            "Partial delivery not re-dispatched because Peakerr remains was invalid",
          );
          continue;
        }
        // Record how many followers were actually delivered in this cycle.
        if (totalDelivered > 0) {
          await incrementDeliveredQty(order.id, totalDelivered);
        }

        if (totalRemains <= 0) {
          // Peakerr said "Partial" but remains=0 — treat as fully completed.
          await updateOrderStatus(order.id, "completed");
          fireAutoEmail(order, TPL_AUTO_DELIVERED);
          logger.info(
            { orderId: order.id, totalDelivered },
            "Partial with remains=0 — treating as completed",
          );
        } else {
          // Re-dispatch only the remaining qty so the customer gets everything.

          // FIX (race condition / double-dispatch): Before placing new orders,
          // check whether a previous sync tick (possibly on another server instance)
          // already re-dispatched and left live chunks that haven't been picked up
          // as the active peakerrOrderId yet. This can happen when the process
          // crashes between placeOrder and forceSetPeakerrOrderId, or when two
          // autoscale instances run syncPeakerrStatuses concurrently.
          // If live non-current chunks exist, recover peakerrOrderId from them and
          // skip placing more orders — they will be tracked on the next sync tick.
          const PARTIAL_TERMINAL = new Set(["completed", "cancelled", "canceled", "partial"]);
          const allChunksForPartial = await getChunksForOrder(order.id);
          const liveNonCurrentChunks = allChunksForPartial.filter(
            (c) => !PARTIAL_TERMINAL.has(c.status.toLowerCase()) && !currentIdSet.has(c.peakerrOrderId),
          );
          if (liveNonCurrentChunks.length > 0) {
            const liveIds = liveNonCurrentChunks.map((c) => c.peakerrOrderId).join(",");
            const liveServiceId =
              liveNonCurrentChunks[0]!.serviceId ||
              order.peakerrServiceId ||
              (await getServiceIdForOrder(order.planSlug, order.peakerrRetries ?? 0));
            await forceSetPeakerrOrderId(order.id, liveIds, liveServiceId);
            await updateOrderStatus(order.id, "in_progress");
            logger.info(
              { orderId: order.id, liveIds, liveCount: liveNonCurrentChunks.length },
              "Partial: existing live chunks found — recovering peakerrOrderId, skipping re-dispatch",
            );
            continue;
          }

          const link = order.postLink ? order.postLink : instagramLink(order.instagramUsername);
          const serviceId = order.peakerrServiceId
            ?? await getServiceIdForOrder(order.planSlug, order.peakerrRetries ?? 0);
          const remainChunks = splitIntoChunks(totalRemains);
          const newIds: number[] = [];
          let dispatchFailed = false;
          const nextAttempt = (order.peakerrRetries ?? 0) + 1;

          for (const chunkQty of remainChunks) {
            const placed = await placeOrder(link, chunkQty, serviceId);
            if (!placed.ok) {
              logger.error(
                { orderId: order.id, error: placed.error, totalRemains },
                "Partial re-dispatch chunk failed",
              );
              dispatchFailed = true;
              break;
            }
            newIds.push(placed.orderId);
            await insertPeakerrChunk(order.id, placed.orderId, serviceId, chunkQty, nextAttempt);
            // FIX: mirror the main dispatch loop — track dispatched qty immediately
            // so any concurrent process sees this chunk was already sent and skips it.
            await incrementDispatchedQty(order.id, chunkQty);
          }

          if (!dispatchFailed && newIds.length > 0) {
            const newIdsString = newIds.join(",");
            await forceSetPeakerrOrderId(order.id, newIdsString, serviceId);
            await updateOrderStatus(order.id, "in_progress");
            logger.info(
              { orderId: order.id, totalDelivered, totalRemains, newIds, nextAttempt },
              "Partial delivery: re-dispatched remaining qty — order stays in_progress",
            );
          } else {
            // Could not re-dispatch; surface as partial so admin can retry.
            await updateOrderStatus(order.id, "partial");
            logger.warn(
              { orderId: order.id, totalDelivered, totalRemains },
              "Partial delivery: re-dispatch failed — marking order partial for manual retry",
            );
          }
        }
      } else if (worstLower === "in progress" || worstLower === "processing") {
        // Advance submitted → in_progress. Also rescue orders stuck in
        // "pending" with a peakerrOrderId set: this can happen if the
        // process was killed between savePeakerrOrderId and the status
        // update (now atomic, but old rows may exist).
        if (order.status === "submitted" || order.status === "pending") {
          await updateOrderStatus(order.id, "in_progress");
          logger.info({ orderId: order.id, prevStatus: order.status }, "Peakerr order in progress");
        }
      }
    }
  } catch (err) {
    logger.error({ err }, "Peakerr syncPeakerrStatuses error");
  } finally {
    syncRunning = false;
  }
}

/**
 * Check Peakerr balance and send an alert if below threshold.
 * Called every 30 minutes by the setInterval in index.ts.
 */
export async function checkBalance(): Promise<void> {
  try {
    const result = await getBalance();
    if (!result.ok) {
      logger.warn({ error: result.error }, "Peakerr balance check failed");
      return;
    }

    const balance = parseFloat(result.balance);
    logger.info({ balance, currency: result.currency }, "Peakerr balance check");

    if (balance < LOW_BALANCE_THRESHOLD) {
      const now = Date.now();
      if (now - lastLowBalanceAlertAt < LOW_BALANCE_ALERT_COOLDOWN_MS) return;
      lastLowBalanceAlertAt = now;

      await sendCustomEmail(
        ADMIN_ALERT_EMAIL,
        `⚠️ Follow-me — Peakerr balance low: ${result.currency} ${result.balance}`,
        `<p>Peakerr balance is below the configured threshold.</p>
         <p><strong>Current balance:</strong> ${result.currency} ${result.balance}</p>
         <p><strong>Threshold:</strong> ${result.currency} ${LOW_BALANCE_THRESHOLD}</p>
         <p>Please top up the account at <a href="https://peakerr.com/">peakerr.com</a> to avoid delivery failures.</p>`,
        { orderId: "admin-alert" },
      );
      logger.warn({ balance, threshold: LOW_BALANCE_THRESHOLD }, "Low-balance alert sent");
    }
  } catch (err) {
    logger.error({ err }, "Peakerr checkBalance error");
  }
}

/**
 * Retry an order with the fallback service.
 * Clears the previous Peakerr order ID and dispatches immediately.
 */
export async function retryOrderWithFallback(
  orderId: string,
  serviceIdOverride?: number,
): Promise<{ ok: boolean; error?: string }> {
  try {
    await resetForRetry(orderId);

    // Fetch directly by ID — findOrdersReadyForDispatch filters by status='pending'
    // which excludes already-dispatched orders (status='submitted'). We bypass
    // that filter here since resetForRetry already cleared the peakerr fields.
    const order = await getOrderById(orderId);
    if (!order) {
      return { ok: false, error: "Order not found" };
    }

    const serviceId = serviceIdOverride ?? await getServiceIdForOrder(order.planSlug, order.peakerrRetries ?? 0);
    const configOverrides = await loadPlanConfigOverrides();
    await dispatchOrder(order, serviceId, configOverrides);
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error({ err, orderId }, "retryOrderWithFallback error");
    return { ok: false, error: msg };
  }
}

/**
 * Dispatch an order immediately (skip the scheduled delay).
 * Does not increment retries — uses primary or fallback based on current retry count.
 */
export async function dispatchOrderNow(
  orderId: string,
  serviceIdOverride?: number,
): Promise<{ ok: boolean; error?: string }> {
  try {
    let order = await getOrderById(orderId);
    if (!order) return { ok: false, error: "Order not found" };

    // If the order is stuck in 'dispatching' with no Peakerr order ID, the
    // process that claimed it must have crashed. Release the dead lock so this
    // admin-triggered dispatch can proceed. We do NOT increment retries here
    // (unlike resetForRetry) since this is an explicit admin force-dispatch.
    if (order.peakerrStatus === "dispatching" && !order.peakerrOrderId) {
      logger.warn(
        { orderId, updatedAt: order.updatedAt },
        "dispatchOrderNow: releasing dead dispatching lock before admin force-dispatch",
      );
      await releaseDeadDispatchClaims(new Date(Date.now() + 60_000)); // staleSince=future → release all
      order = await getOrderById(orderId) ?? order;
    }

    const serviceId = serviceIdOverride ?? await getServiceIdForOrder(order.planSlug, order.peakerrRetries ?? 0);
    const configOverrides = await loadPlanConfigOverrides();
    await dispatchOrder(order, serviceId, configOverrides);
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error({ err, orderId }, "dispatchOrderNow error");
    return { ok: false, error: msg };
  }
}

/**
 * Recovery sweep: find orders that should have been delivered but are stuck,
 * release dead dispatch claims, then attempt to dispatch them. Runs every
 * 15 minutes from index.ts as a safety net for the main scheduled loop.
 *
 * Catches:
 *   - Paid orders whose dispatch was never scheduled (webhook crash mid-flow).
 *   - Orders left claimed in `peakerr_status='dispatching'` by a dead worker.
 *   - Atomicity-bug zombies stuck in `submitted` without a Peakerr order ID.
 *
 * Skips placeholder-handle stubs (admin must edit @ first) and previously
 * failed orders (admin Retry only, to avoid hammering Peakerr).
 *
 * If nothing can be auto-recovered for >2 hours past payment, sends a
 * one-shot admin alert email per stuck order so it doesn't go unnoticed.
 */
const recoveryAlertSentFor = new Set<string>();
const RECOVERY_ALERT_AFTER_MS = 2 * 60 * 60_000;

export async function recoverStuckOrders(): Promise<void> {
  if (recoveryRunning) {
    logger.warn("Peakerr recovery already running, skipping tick");
    return;
  }
  recoveryRunning = true;
  try {
    // 1. Release dead claims first so they become eligible again below.
    const staleSince = new Date(Date.now() - DEAD_CLAIM_STALE_MIN * 60_000);
    const released = await releaseDeadDispatchClaims(staleSince);
    if (released > 0) {
      logger.warn(
        { released, staleMin: DEAD_CLAIM_STALE_MIN },
        "Peakerr recovery: released dead dispatch claims",
      );
    }

    // 2. Find truly stuck paid orders.
    const cutoff = new Date(Date.now() - RECOVERY_PAID_GRACE_MIN * 60_000);
    const allStuck = await findStuckPaidOrdersForRecovery(cutoff);

    // Only auto-recover orders paid on or after PEAKERR_RECOVERY_CUTOFF_DATE.
    // Orders before that date must be retried manually from the admin panel.
    const recoveryCutoff = process.env.PEAKERR_RECOVERY_CUTOFF_DATE
      ? new Date(process.env.PEAKERR_RECOVERY_CUTOFF_DATE)
      : null;
    const stuck = recoveryCutoff
      ? allStuck.filter((o) => o.paidAt && new Date(o.paidAt) >= recoveryCutoff)
      : allStuck;

    if (allStuck.length !== stuck.length) {
      logger.info(
        { total: allStuck.length, eligible: stuck.length, cutoff: recoveryCutoff },
        "Peakerr recovery: skipping orders before cutoff date (manual retry required)",
      );
    }

    if (stuck.length === 0) return;

    logger.warn(
      { count: stuck.length, graceMin: RECOVERY_PAID_GRACE_MIN },
      "Peakerr recovery: found stuck paid orders",
    );

    const slice = stuck.slice(0, RECOVERY_MAX_PER_TICK);
    for (const order of slice) {
      const serviceId = await getServiceIdForOrder(order.planSlug, order.peakerrRetries ?? 0);

      logger.warn(
        {
          orderId: order.id,
          customerEmail: order.customerEmail,
          status: order.status,
          peakerrStatus: order.peakerrStatus,
          paidAt: order.paidAt,
          retries: order.peakerrRetries ?? 0,
        },
        "Peakerr recovery: attempting re-dispatch",
      );

      // dispatchOrder claims atomically + handles failure marking.
      // Load per-plan quantity overrides from DB (slug→peakerrTotal map).
      const configOverrides = await loadPlanConfigOverrides();
      await dispatchOrder(order, serviceId, configOverrides);

      // Re-read after dispatch — only alert if order is STILL undelivered
      // (avoids false-positive alert when dispatch just succeeded).
      const fresh = await getOrderById(order.id);
      if (!fresh || fresh.peakerrOrderId) continue;

      // If still undelivered after the long grace window, alert admin once.
      const paidMs = order.paidAt ? Date.parse(order.paidAt) : 0;
      const stuckMs = Date.now() - paidMs;
      if (
        stuckMs > RECOVERY_ALERT_AFTER_MS &&
        !recoveryAlertSentFor.has(order.id)
      ) {
        recoveryAlertSentFor.add(order.id);
        const hours = Math.round(stuckMs / 3600_000);
        void sendCustomEmail(
          ADMIN_ALERT_EMAIL,
          `⚠️ Follow-me — Order paid ${hours}h ago with no delivery: ${order.id}`,
          `<p>Order <strong>${order.id}</strong> has been paid for ~${hours}h but still has no Peakerr ID after automatic retries.</p>
           <p><strong>Email:</strong> ${order.customerEmail}</p>
           <p><strong>Instagram:</strong> @${order.instagramUsername.replace(/^@+/, "")}</p>
           <p><strong>Plan:</strong> ${order.planName ?? order.planSlug ?? "?"} (${order.quantity.toLocaleString()} followers)</p>
           <p><strong>Status:</strong> ${order.status} / peakerr=${order.peakerrStatus ?? "(none)"}</p>
           <p>Open the admin panel → find the order → click <em>Retry</em> or <em>Dispatch now</em>. If it keeps failing, check balance and Instagram link.</p>`,
          { orderId: "admin-alert" },
        ).catch((err) =>
          logger.error(
            { err, orderId: order.id },
            "Recovery: failed to send stuck-order alert",
          ),
        );
      }

      // Small delay between dispatches to be gentle on Peakerr.
      await new Promise((r) => setTimeout(r, 750));
    }

    if (stuck.length > RECOVERY_MAX_PER_TICK) {
      logger.warn(
        { remaining: stuck.length - RECOVERY_MAX_PER_TICK },
        "Peakerr recovery: capped at max-per-tick, will resume next run",
      );
    }
  } catch (err) {
    logger.error({ err }, "Peakerr recoverStuckOrders error");
  } finally {
    recoveryRunning = false;
  }
}

/**
 * Schedule an order for dispatch after the configured delay.
 */
export async function scheduleDispatch(orderId: string): Promise<void> {
  await schedulePeakerrDispatch(orderId, DISPATCH_DELAY_MINUTES);
  logger.info(
    { orderId, delayMinutes: DISPATCH_DELAY_MINUTES },
    "Peakerr dispatch scheduled",
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Bulk sync — check all dispatched orders and retry only cancelled chunks
// ─────────────────────────────────────────────────────────────────────────────

export type BulkSyncSchedule = "never" | "1h" | "6h" | "12h" | "24h";
const KV_BULK_SYNC_SCHEDULE = "peakerr_bulk_sync_schedule";
const KV_BULK_SYNC_LAST_RUN  = "peakerr_bulk_sync_last_run";

const SCHEDULE_MS: Record<BulkSyncSchedule, number> = {
  never: Infinity,
  "1h":   1 * 60 * 60_000,
  "6h":   6 * 60 * 60_000,
  "12h": 12 * 60 * 60_000,
  "24h": 24 * 60 * 60_000,
};

export async function getBulkSyncSchedule(): Promise<BulkSyncSchedule> {
  const raw = await kvGet(KV_BULK_SYNC_SCHEDULE);
  if (raw && raw in SCHEDULE_MS) return raw as BulkSyncSchedule;
  return "never";
}

export async function setBulkSyncSchedule(schedule: BulkSyncSchedule): Promise<void> {
  await kvSet(KV_BULK_SYNC_SCHEDULE, schedule);
}

export async function getBulkSyncLastRun(): Promise<string | null> {
  return kvGet(KV_BULK_SYNC_LAST_RUN);
}

let bulkSyncRunning = false;
let bulkSyncAbortRequested = false;

/** Request the running bulk sync to stop after the current order finishes. */
export function abortBulkSync(): void {
  if (bulkSyncRunning) bulkSyncAbortRequested = true;
}

export interface BulkSyncResult {
  checked: number;
  retried: string[];
  skipped: string[];
  errors: string[];
  ranAt: string;
}

/**
 * For every dispatched order, fetch real-time Peakerr status for each chunk
 * ID, update chunk records, then trigger a retry for orders that have at
 * least one Cancelled chunk. Only the undelivered qty is re-sent (getLiveChunkQty
 * correctly excludes cancelled chunks from the "already dispatched" count).
 *
 * @param includeCompleted - when true, also check orders already marked completed
 *                           (useful to catch Peakerr cancellations after our sync
 *                           marked them complete)
 */
export async function bulkSyncAndRetry(
  includeCompleted = false,
): Promise<BulkSyncResult> {
  if (bulkSyncRunning) {
    return { checked: 0, retried: [], skipped: [], errors: ["Bulk sync already running"], ranAt: new Date().toISOString() };
  }
  bulkSyncRunning = true;
  bulkSyncAbortRequested = false;
  const ranAt = new Date().toISOString();

  const retried: string[] = [];
  const skipped: string[] = [];
  const errors: string[] = [];

  try {
    const orders = await findAllDispatchedOrders(includeCompleted);

    for (const order of orders) {
      if (bulkSyncAbortRequested) {
        errors.push("Cancelado pelo admin");
        break;
      }
      try {
        // FIX (Bug 2): Never retry orders that were deliberately cancelled (by
        // admin or because the auto-retry chain was fully exhausted). Only the
        // Peakerr-level chunk status drives retries, not the order status.
        if (order.status === "cancelled") { skipped.push(order.id); continue; }

        const ids = (order.peakerrOrderId ?? "")
          .split(",")
          .map((s) => Number(s.trim()))
          .filter(Boolean);

        if (ids.length === 0) { skipped.push(order.id); continue; }

        // FIX (Bug 1): Collect all chunk statuses first; call updatePeakerrStatus
        // once with the aggregated worst-case value instead of overwriting per chunk.
        const chunkStatuses: string[] = [];
        let hasCancelled = false;
        const hasExistingChunks = (await getChunkCountForOrder(order.id)) > 0;

        // Distribute qty evenly across IDs (for legacy orders that have no chunks)
        const baseQty = Math.floor((order.quantity ?? 0) / ids.length);
        const remainder = (order.quantity ?? 0) - baseQty * ids.length;

        for (let ci = 0; ci < ids.length; ci++) {
          const peakerrId = ids[ci]!;
          const result = await getOrderStatus(peakerrId);
          if (!result.ok) {
            errors.push(`${order.id}#${peakerrId}: ${result.error}`);
            continue;
          }
          const status = result.data.status;
          const charge = Number(result.data.charge ?? 0);

          chunkStatuses.push(status);

          if (hasExistingChunks) {
            // Normal path: chunk row already exists, just update status
            await updatePeakerrChunkStatus(peakerrId, status, charge);
          } else {
            // Backfill path: create chunk record with real status inline
            const qty = ci === ids.length - 1 ? baseQty + remainder : baseQty;
            await upsertPeakerrChunk(order.id, peakerrId, 0, qty, 1, status, charge);
          }

          if (status.toLowerCase() === "cancelled" || status.toLowerCase() === "canceled") {
            hasCancelled = true;
          }
        }

        // Persist the aggregated worst-case status on the parent order once
        if (chunkStatuses.length > 0) {
          const aggregated = aggregatePeakerrStatuses(chunkStatuses);
          await updatePeakerrStatus(order.id, aggregated, undefined);
        }

        if (hasCancelled) {
          const retry = await retryOrderWithFallback(order.id);
          if (retry.ok) {
            retried.push(order.id);
            logger.info({ orderId: order.id }, "Bulk sync: triggered retry for cancelled chunks");
          } else {
            errors.push(`${order.id} retry failed: ${retry.error ?? "unknown"}`);
          }
        } else {
          skipped.push(order.id);
        }
      } catch (err) {
        errors.push(`${order.id}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    await kvSet(KV_BULK_SYNC_LAST_RUN, ranAt);
    logger.info({ checked: orders.length, retried: retried.length, errors: errors.length }, "Bulk Peakerr sync completed");
  } catch (err) {
    logger.error({ err }, "bulkSyncAndRetry: top-level error");
    errors.push(String(err));
  } finally {
    bulkSyncRunning = false;
  }

  return { checked: retried.length + skipped.length, retried, skipped, errors, ranAt };
}

/**
 * Check if the auto-sync schedule is due and run if needed.
 * Called every hour from index.ts.
 */
export async function maybeRunAutoSync(): Promise<void> {
  try {
    const schedule = await getBulkSyncSchedule();
    if (schedule === "never") return;

    const intervalMs = SCHEDULE_MS[schedule];
    const lastRunRaw = await getBulkSyncLastRun();
    const lastRunMs = lastRunRaw ? new Date(lastRunRaw).getTime() : 0;

    if (Date.now() - lastRunMs < intervalMs) return;

    logger.info({ schedule }, "Auto bulk sync: schedule due, running");
    await bulkSyncAndRetry(false);
  } catch (err) {
    logger.error({ err }, "maybeRunAutoSync error");
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Backfill — create peakerr_chunks rows for legacy orders that predate the
// chunk tracking feature (have peakerr_order_id but no chunk records).
// ─────────────────────────────────────────────────────────────────────────────

export interface BackfillResult {
  total: number;
  backfilled: number;
  alreadyHadChunks: number;
  errors: string[];
}

let backfillRunning = false;

/**
 * For every dispatched order that has no chunk records, fetch real-time
 * Peakerr status for each ID and create the missing chunk rows.
 *
 * Safe to run multiple times — uses upsert so existing records are only
 * status-updated, never duplicated.
 */
export async function backfillMissingChunks(): Promise<BackfillResult> {
  if (backfillRunning) {
    return { total: 0, backfilled: 0, alreadyHadChunks: 0, errors: ["Backfill already running"] };
  }
  backfillRunning = true;

  let backfilled = 0;
  let alreadyHadChunks = 0;
  const errors: string[] = [];

  try {
    // Include completed — backfill needs to cover all historical orders
    const orders = await findAllDispatchedOrders(true);

    for (const order of orders) {
      try {
        const ids = (order.peakerrOrderId ?? "")
          .split(",")
          .map((s) => Number(s.trim()))
          .filter(Boolean);
        if (ids.length === 0) continue;

        const existing = await getChunkCountForOrder(order.id);
        if (existing > 0) { alreadyHadChunks++; continue; }

        // Distribute quantity evenly across IDs; last chunk gets any remainder
        const baseQty = Math.floor((order.quantity ?? 0) / ids.length);
        const remainder = (order.quantity ?? 0) - baseQty * ids.length;

        let createdAny = false;
        for (let i = 0; i < ids.length; i++) {
          const peakerrId = ids[i]!;
          const qty = i === ids.length - 1 ? baseQty + remainder : baseQty;

          const result = await getOrderStatus(peakerrId);
          if (!result.ok) {
            // Create chunk with unknown status so it's visible in admin
            await upsertPeakerrChunk(order.id, peakerrId, 0, qty, 1, "Unknown");
            errors.push(`status fetch ${order.id}#${peakerrId}: ${result.error}`);
          } else {
            await upsertPeakerrChunk(
              order.id,
              peakerrId,
              0, // service ID unknown for legacy orders
              qty,
              1,
              result.data.status,
              Number(result.data.charge ?? 0),
            );
          }
          createdAny = true;
        }
        if (createdAny) backfilled++;
      } catch (err) {
        errors.push(`${order.id}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    logger.info({ total: orders.length, backfilled, errors: errors.length }, "Peakerr chunk backfill completed");
  } finally {
    backfillRunning = false;
  }

  return { total: backfilled + alreadyHadChunks, backfilled, alreadyHadChunks, errors };
}

/**
 * Silent startup backfill — runs once after server boot to ensure all
 * legacy orders have chunk records. Errors are logged but never thrown.
 */
export async function runStartupBackfill(): Promise<void> {
  try {
    const result = await backfillMissingChunks();
    if (result.backfilled > 0) {
      logger.info(result, "Startup backfill: created chunk records for legacy orders");
    }
  } catch (err) {
    logger.error({ err }, "Startup backfill failed");
  }
}
