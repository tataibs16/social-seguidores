import { Router, type IRouter } from "express";
import { findAwaitingOrdersByEmail, findLatestPaidOrderByEmail, findOrderByPerfectpayOrderId, markOrderPaid, addOrder, getOrderById, DuplicateOrderError } from "../lib/orders-store";
import { sendCustomEmail } from "../lib/email";
import { appendEmailLog } from "../lib/email-store";
import { logger } from "../lib/logger";
import { TPL_AUTO_RECEIVED, TPL_AUTO_NEEDS_HANDLE, TPL_AUTO_NEEDS_POST_LINK, getServiceLabel } from "../lib/email-templates-server";
import { scheduleDispatch } from "../lib/peakerr-dispatch";
import {
  PLAN_REGISTRY,
  checkoutCodeFromUrl,
  checkoutCodeFromWebhook,
  getPlanBySlug,
  resolveCheckoutPlan,
  resolveCheckoutPlanFromWebhook,
  type CheckoutFront,
} from "../lib/plans";
import { recordWebhook, type WebhookLogEntry } from "../lib/webhook-log";
import { parseCheckoutReference } from "../lib/checkout-reference";
import { upsertUpsellLead, markUpsellConverted } from "../lib/upsell-sequences";

/**
 * Sentinel handle prefix used when a webhook arrives without a matching pre-order.
 * The order is created with status `pending` + `paid_at` set so it appears in admin
 * for the operator to fix the @ via the "✏️ Editar" button and then click Retry.
 */
const NEEDS_HANDLE_PREFIX = "__needs_handle__";
export function isPlaceholderHandle(handle: string): boolean {
  return handle.toLowerCase().startsWith(NEEDS_HANDLE_PREFIX);
}

const router: IRouter = Router();

// --- Upsell02 plans: separate checkout codes, different prices (50% off main page) ---
// These purchases arrive without a pre-order (user went straight from post-purchase
// upsell page to Perfect Pay). The webhook creates the order on the fly.
// --- Upsell Likes plans (Up5 page checkout codes) ---
const UPSELL_LIKES_PLANS: Record<string, { slug: string; name: string; quantity: number; price: number }> = {
  "PPU38CQC8RF": { slug: "likes-6k",   name: "Known — 6,000 Likes",                quantity: 6000,   price: 27.90 },
  "PPU38CQC8RH": { slug: "likes-10k",  name: "Small Influencer — 10,000 Likes",    quantity: 10000,  price: 37.90 },
  "PPU38CQC8RI": { slug: "likes-40k",  name: "Local Celebrity — 40,000 Likes",     quantity: 40000,  price: 117.90 },
  "PPU38CQC8RD": { slug: "likes-100k", name: "Digital Influencer — 100,000 Likes", quantity: 100000, price: 297.90 },
};

// --- Upsell Views plans (Up6 page checkout codes) ---
const UPSELL_VIEWS_PLANS: Record<string, { slug: string; name: string; quantity: number; price: number }> = {
  "PPU38CQC8UQ": { slug: "views-6k",   name: "Commercial Actor — 6,000 Views", quantity: 6000,   price: 27.90 },
  "PPU38CQC90A": { slug: "views-10k",  name: "Promoter — 10,000 Views",        quantity: 10000,  price: 37.90 },
  "PPU38CQC90F": { slug: "views-40k",  name: "Famous — 40,000 Views",          quantity: 40000,  price: 117.90 },
  "PPU38CQC90I": { slug: "views-100k", name: "PopStar — 100,000 Views",        quantity: 100000, price: 297.90 },
};

function extractLikesPlan(body: Record<string, unknown>): (typeof UPSELL_LIKES_PLANS)[string] | null {
  const plan = body.plan as Record<string, unknown> | undefined;
  const planCode = plan?.code;
  if (typeof planCode === "string") {
    const code = planCode.trim();
    if (UPSELL_LIKES_PLANS[code]) return UPSELL_LIKES_PLANS[code];
    const tail = code.split("/").pop() ?? "";
    if (UPSELL_LIKES_PLANS[tail]) return UPSELL_LIKES_PLANS[tail];
  }
  return null;
}

function extractViewsPlan(body: Record<string, unknown>): (typeof UPSELL_VIEWS_PLANS)[string] | null {
  const plan = body.plan as Record<string, unknown> | undefined;
  const planCode = plan?.code;
  if (typeof planCode === "string") {
    const code = planCode.trim();
    if (UPSELL_VIEWS_PLANS[code]) return UPSELL_VIEWS_PLANS[code];
    const tail = code.split("/").pop() ?? "";
    if (UPSELL_VIEWS_PLANS[tail]) return UPSELL_VIEWS_PLANS[tail];
  }
  return null;
}

// --- Upsell02 plans: separate checkout codes, different prices (50% off main page) ---
// These purchases arrive without a pre-order (user went straight from post-purchase
// upsell page to Perfect Pay). The webhook creates the order on the fly.
const UPSELL02_PLANS: Record<string, { slug: string; name: string; quantity: number; price: number }> = {
  "PPU38CQB37P": { slug: "upsell02-20k",  name: "Authority (Upsell)",  quantity: 20000,  price: 34.95 },
  "PPU38CQB5F9": { slug: "upsell02-100k", name: "Scale (Upsell)",      quantity: 100000, price: 99.95 },
  "PPU38CQB5FA": { slug: "upsell02-200k", name: "Dominance (Upsell)",  quantity: 200000, price: 149.95 },
  "PPU38CQB5FB": { slug: "upsell02-400k", name: "Ultimate (Upsell)",   quantity: 400000, price: 249.95 },
};

function extractUpsell02Plan(body: Record<string, unknown>): (typeof UPSELL02_PLANS)[string] | null {
  const plan = body.plan as Record<string, unknown> | undefined;
  const planCode = plan?.code;
  if (typeof planCode === "string") {
    const code = planCode.trim();
    if (UPSELL02_PLANS[code]) return UPSELL02_PLANS[code];
    const tail = code.split("/").pop() ?? "";
    if (UPSELL02_PLANS[tail]) return UPSELL02_PLANS[tail];
  }
  return null;
}

// --- Build lookup maps from PLAN_REGISTRY ---

/** checkout-code → planSlug  (e.g. "PPU38CQB5DL" → "2k") */
const CHECKOUT_CODE_TO_SLUG: Record<string, string> = {};
/** plan name lowercase → planSlug  (e.g. "starter" → "2k") */
const PLAN_NAME_TO_SLUG: Record<string, string> = {};
/** rounded price (cents) → planSlug  (e.g. 790 → "2k") */
const PRICE_CENTS_TO_SLUG: Record<number, string> = {};

for (const entry of Object.values(PLAN_REGISTRY)) {
  // Extract code from URL tail (last path segment)
  const aleatorioCode = entry.checkoutLink.split("/").pop() ?? "";
  const nichadoCode   = entry.nichadoCheckoutLink.split("/").pop() ?? "";
  if (aleatorioCode) CHECKOUT_CODE_TO_SLUG[aleatorioCode] = entry.slug;
  if (nichadoCode)   CHECKOUT_CODE_TO_SLUG[nichadoCode]   = entry.slug;

  PLAN_NAME_TO_SLUG[entry.name.toLowerCase()] = entry.slug;

  // Store both regular and nichado prices (nichado = 1.5x base)
  const baseCents    = Math.round(entry.price * 100);
  const nichadoCents = Math.round(entry.price * 1.5 * 100);
  PRICE_CENTS_TO_SLUG[baseCents]    = entry.slug;
  PRICE_CENTS_TO_SLUG[nichadoCents] = entry.slug;
}

/**
 * Try to identify which plan was purchased from the Perfect Pay webhook payload.
 * Returns a planSlug ("2k", "6k", …) or null if we can't determine it.
 *
 * Strategy (most → least reliable):
 *   1. product.external_reference — set by the user in Perfect Pay (optional)
 *   2. plan.code — Perfect Pay plan code; often matches the checkout URL code
 *   3. plan.name — e.g. "Starter", "Growth" (case-insensitive)
 *   4. sale_amount — match the payment amount to a plan price
 */
function extractPlanSlug(body: Record<string, unknown>): string | null {
  const product = body.product as Record<string, unknown> | undefined;
  const plan    = body.plan    as Record<string, unknown> | undefined;

  // 1. external_reference (direct slug configured by admin in Perfect Pay)
  const extRef = product?.external_reference;
  if (typeof extRef === "string") {
    const slug = extRef.trim().toLowerCase();
    if (PLAN_REGISTRY[slug]) return slug;
  }

  // 2. plan.code — check likes/views upsell codes first, then follower checkout codes
  const planCode = plan?.code;
  if (typeof planCode === "string") {
    const code = planCode.trim();
    const tail = code.split("/").pop() ?? "";
    // Likes upsell codes take priority to avoid price-collision fallback
    if (UPSELL_LIKES_PLANS[code]) return UPSELL_LIKES_PLANS[code].slug;
    if (UPSELL_LIKES_PLANS[tail]) return UPSELL_LIKES_PLANS[tail].slug;
    // Views upsell codes
    if (UPSELL_VIEWS_PLANS[code]) return UPSELL_VIEWS_PLANS[code].slug;
    if (UPSELL_VIEWS_PLANS[tail]) return UPSELL_VIEWS_PLANS[tail].slug;
    // Follower checkout codes
    if (CHECKOUT_CODE_TO_SLUG[code]) return CHECKOUT_CODE_TO_SLUG[code];
    if (CHECKOUT_CODE_TO_SLUG[tail]) return CHECKOUT_CODE_TO_SLUG[tail];
  }

  // 3. plan.name — match against our plan names (word-boundary only, never substring).
  // Substring would wrongly match upsells like "Protect Your Account" → "pro" → 10k.
  const planName = plan?.name;
  if (typeof planName === "string") {
    const normalized = planName.trim().toLowerCase();
    if (PLAN_NAME_TO_SLUG[normalized]) return PLAN_NAME_TO_SLUG[normalized];
    const tokens = normalized.split(/[^a-z0-9]+/).filter(Boolean);
    for (const [key, slug] of Object.entries(PLAN_NAME_TO_SLUG)) {
      if (tokens.includes(key)) return slug;
    }
  }

  // 4. sale_amount — match payment amount to plan price (in cents to avoid float issues).
  // CAUTION: many upsells share prices with main plans ($39.90 Account Shield = Pro 10k,
  // $29.90 Protect Your Account = Growth 6k). Only fall back to price when we are sure
  // the webhook is for the main Follow-me follower product.
  const saleAmount = body.sale_amount;
  if (typeof saleAmount === "number" && saleAmount > 0 && isMainFollowerProduct(body)) {
    const cents = Math.round(saleAmount * 100);
    if (PRICE_CENTS_TO_SLUG[cents]) return PRICE_CENTS_TO_SLUG[cents];
  }

  return null;
}

/**
 * Returns true if the webhook is for the main Follow-me follower product
 * (not an upsell like Account Shield, Protect Your Account, etc.).
 *
 * Upsells reuse prices that overlap with main follower plans, so the
 * stub-creation path must guard against them or it will create fake
 * follower orders for upsell purchases.
 */
function isMainFollowerProduct(body: Record<string, unknown>): boolean {
  const product = body.product as Record<string, unknown> | undefined;
  const plan    = body.plan    as Record<string, unknown> | undefined;
  const productName = typeof product?.name === "string" ? product.name.toLowerCase() : "";
  const planName    = typeof plan?.name    === "string" ? plan.name.toLowerCase()    : "";

  // Block-list: any known upsell keyword in product OR plan name disqualifies.
  const UPSELL_KEYWORDS = ["shield", "protect", "activate", "boost", "guarantee", "warranty"];
  for (const kw of UPSELL_KEYWORDS) {
    if (productName.includes(kw) || planName.includes(kw)) return false;
  }

  // Allow-list: product must look like Follow-me OR plan must be a known follower plan.
  if (productName.includes("instapop")) return true;
  const tokens = planName.split(/[^a-z0-9]+/).filter(Boolean);
  for (const key of Object.keys(PLAN_NAME_TO_SLUG)) {
    if (tokens.includes(key)) return true;
  }
  if (planName.includes("followers")) return true;
  return false;
}

/**
 * Extracts the Perfect Pay / CenterPag transaction/sale ID from the payload.
 */
function extractPerfectpayOrderId(body: Record<string, unknown>): string | null {
  const candidates = [
    body.code,          // Perfect Pay transaction code e.g. "PPCPMTB5HE8A3O"
    body.sale_id,
    body.transaction_id,
    body.order_id,
    (body.sale as Record<string, unknown> | undefined)?.id,
    (body.sale as Record<string, unknown> | undefined)?.sale_id,
    (body.data as Record<string, unknown> | undefined)?.sale_id,
    (body.data as Record<string, unknown> | undefined)?.transaction_id,
    body.id,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) return c.trim();
    if (typeof c === "number") return String(c);
  }
  return null;
}

/**
 * Extracts the product/plan name from the Perfect Pay webhook payload.
 */
function extractPerfectpayProductName(body: Record<string, unknown>): string | null {
  const product = body.product as Record<string, unknown> | undefined;
  const plan    = body.plan    as Record<string, unknown> | undefined;
  const candidates = [
    product?.name,
    plan?.name,
    (body.sale as Record<string, unknown> | undefined)?.product_name,
    body.product_name,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) return c.trim();
  }
  return null;
}

function checkoutFrontForOrder(order: { planSlug?: string; niche?: string }): CheckoutFront {
  if (order.niche === "upsell02" || order.planSlug?.startsWith("upsell02-")) return "upsell02";
  if (order.planSlug?.startsWith("likes-")) return "likes";
  if (order.planSlug?.startsWith("views-")) return "views";
  return order.niche === "nichado" ? "niche" : "normal";
}

function extractSaleAmount(body: Record<string, unknown>): number | null {
  const value = body.sale_amount;
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * An external reference names an awaiting order, but does not prove which
 * checkout was paid. Require the provider's checkout code and sale amount to
 * match the server-created offer snapshot before releasing fulfillment.
 */
async function paymentMatchesAwaitingOrder(
  order: { planSlug?: string; niche?: string; price?: number; checkoutIdentity?: string; quantity: number },
  body: Record<string, unknown>,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (!order.planSlug) return { ok: false, reason: "order_missing_plan_slug" };
  const expected = await resolveCheckoutPlan(order.planSlug, checkoutFrontForOrder(order));
  if (!expected) return { ok: false, reason: "unknown_order_plan" };
  // The largest supported offer is 1M. Never automate a quantity that does not
  // belong to the server-side offer, even if checkout code and price match.
  if (order.quantity <= 0 || order.quantity > 1_000_000 || order.quantity !== expected.quantity) {
    return { ok: false, reason: "automation_quantity_mismatch" };
  }
  if ((checkoutFrontForOrder(order) === "normal" || checkoutFrontForOrder(order) === "niche") &&
      !isMainFollowerProduct(body)) {
    return { ok: false, reason: "product_mismatch" };
  }

  const paymentCode = checkoutCodeFromWebhook(body);
  const expectedCode = order.checkoutIdentity ?? checkoutCodeFromUrl(expected.checkoutLink);
  if (!paymentCode || !expectedCode || paymentCode !== expectedCode) {
    return { ok: false, reason: "checkout_code_mismatch" };
  }

  const saleAmount = extractSaleAmount(body);
  const expectedPrice = order.price ?? expected.price;
  if (saleAmount === null || Math.round(saleAmount * 100) !== Math.round(expectedPrice * 100)) {
    return { ok: false, reason: "sale_amount_mismatch" };
  }
  return { ok: true };
}

/**
 * Extracts customer email from the Perfect Pay / CenterpAg webhook payload.
 */
function extractCustomerName(body: Record<string, unknown>): string | null {
  const customer = body.customer as Record<string, unknown> | undefined;
  const candidates = [
    customer?.full_name,
    customer?.name,
    body.customer_name,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) return c.trim();
  }
  return null;
}

function extractEmail(body: Record<string, unknown>): string | null {
  const candidates = [
    (body.customer as Record<string, unknown> | undefined)?.email,
    body.customer_email,
    body.email,
    (body.sale as Record<string, unknown> | undefined)?.customer_email,
    ((body.sale as Record<string, unknown> | undefined)?.customer as Record<string, unknown> | undefined)?.email,
    (body.data as Record<string, unknown> | undefined)?.customer_email,
    ((body.data as Record<string, unknown> | undefined)?.customer as Record<string, unknown> | undefined)?.email,
    (body.buyer as Record<string, unknown> | undefined)?.email,
    (body.payer as Record<string, unknown> | undefined)?.email,
  ];

  for (const c of candidates) {
    if (typeof c === "string" && c.includes("@")) return c.trim().toLowerCase();
  }
  return null;
}

/**
 * Returns true if the webhook event represents an approved/completed payment.
 * Perfect Pay sends sale_status_enum = 2 for approved.
 */
function isApproved(body: Record<string, unknown>): boolean {
  // Perfect Pay numeric enum: 2 = approved
  if (body.sale_status_enum === 2) return true;

  const APPROVED_STRINGS = new Set([
    "approved", "paid", "completed", "captured",
    "sale_approved", "payment_approved", "order_approved",
    "pago", "aprovado", "concluido",
  ]);

  const statusFields = [
    body.sale_status_enum_key,
    body.sale_status_detail,
    body.sale_status,
    body.status,
    body.event,
    (body.sale as Record<string, unknown> | undefined)?.status,
    (body.data as Record<string, unknown> | undefined)?.status,
    body.payment_status,
  ];

  for (const f of statusFields) {
    if (typeof f === "string" && APPROVED_STRINGS.has(f.toLowerCase())) return true;
  }
  return false;
}

// POST /api/webhook/centerpag
router.post("/webhook/centerpag", async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;

  // Keep debugging useful without persisting a reusable provider credential.
  const logPayload = { ...body };
  delete logPayload.token;
  delete logPayload.api_token;
  delete logPayload.public_token;
  req.log.info({ payload: logPayload }, "Perfect Pay webhook received");

  // Authentication is mandatory for a fulfillment webhook. Amount and checkout
  // values arrive inside the caller-controlled payload and are only meaningful
  // after the provider has authenticated the request.
  const expectedToken = process.env.CENTERPAG_WEBHOOK_TOKEN;
  if (!expectedToken) {
    req.log.error("Webhook authentication is not configured — refusing fulfillment webhook");
    res.status(503).json({ error: "Webhook authentication is not configured" });
    return;
  }
  const receivedToken =
    (body.token as string | undefined) ??
    (body.api_token as string | undefined) ??
    (body.public_token as string | undefined) ??
    (req.headers["x-webhook-token"] as string | undefined);

  if (receivedToken !== expectedToken) {
    req.log.warn("Webhook token mismatch — rejected");
    res.status(401).json({ error: "Invalid token" });
    return;
  }

  // ---- DEBUG LOG: capture every webhook into the in-memory ring buffer ----
  // The matchedBy/matchedOrderId/skipReason fields start null and are mutated
  // in place at each return point below so the admin debug UI can show what
  // happened to each payload (especially: did external_reference arrive?).
  const _productForLog = body.product as Record<string, unknown> | undefined;
  const _extRefForLog =
    (typeof body.external_reference === "string" ? body.external_reference : null) ??
    (typeof _productForLog?.external_reference === "string" ? (_productForLog.external_reference as string) : null);
  const logEntry: WebhookLogEntry = {
    receivedAt: new Date().toISOString(),
    externalReference: _extRefForLog ? String(_extRefForLog).trim() : null,
    email: extractEmail(body),
    saleAmount: typeof body.sale_amount === "number" ? body.sale_amount : null,
    productName: extractPerfectpayProductName(body),
    saleStatusEnum: (body.sale_status_enum as number | string | undefined) ?? null,
    checkoutType: (body.checkout_type_enum as string | undefined) ?? null,
    matchedBy: null,
    matchedOrderId: null,
    skipReason: null,
    rawPayload: body,
  };
  recordWebhook(logEntry);

  // Only process approved payments
  if (!isApproved(body)) {
    req.log.info({ sale_status_enum: body.sale_status_enum, sale_status_detail: body.sale_status_detail }, "Webhook event is not an approval — skipped");
    res.json({ ok: true, skipped: true, reason: "not_approved" });
    return;
  }

  // Order bumps NEVER deliver followers — skip immediately.
  // Only front-end plan purchases and Upsell02 should trigger follower delivery.
  const checkoutType = body.checkout_type_enum as string | undefined;
  if (checkoutType === "orderbump") {
    req.log.info({ checkoutType, plan: body.plan }, "Webhook: orderbump purchase — skipped (no follower delivery for orderbumps)");
    res.json({ ok: true, skipped: true, reason: "orderbump_no_delivery" });
    return;
  }

  // ---- GLOBAL IDEMPOTENCY GUARD (must run BEFORE any matching) ----
  // Perfect Pay re-delivers the same webhook on retry. If we have already
  // attached this perfectpay_order_id to ANY order (via direct ID match,
  // email/plan match, or stub creation), short-circuit immediately.
  // Without this, a retry can find a DIFFERENT awaiting_payment pre-order
  // for the same customer and mark it paid too, creating a duplicate.
  const _earlyPpId = extractPerfectpayOrderId(body);
  if (!_earlyPpId) {
    logEntry.matchedBy = "skipped";
    logEntry.skipReason = "missing_transaction_id";
    res.json({ ok: true, skipped: true, reason: "missing_transaction_id" });
    return;
  }
  if (_earlyPpId) {
    const existing = await findOrderByPerfectpayOrderId(_earlyPpId);
    if (existing) {
      req.log.info(
        { orderId: existing.id, perfectpayOrderId: _earlyPpId, status: existing.status },
        "Webhook: perfectpay_order_id already processed — short-circuiting (global idempotency)",
      );
      logEntry.matchedBy = "skipped";
      logEntry.matchedOrderId = existing.id;
      logEntry.skipReason = "duplicate_perfectpay_order_id";
      res.json({ ok: true, skipped: true, reason: "duplicate_perfectpay_order_id", orderId: existing.id });
      return;
    }
  }

  const email = extractEmail(body);
  if (!email) {
    req.log.warn("Webhook: could not extract customer email");
    logEntry.matchedBy = "skipped";
    logEntry.skipReason = "missing_customer_email";
    res.status(422).json({ error: "Could not extract customer email from payload" });
    return;
  }

  const metadata = body.metadata as Record<string, unknown> | undefined;
  const srcReferences = [metadata?.src, body.src].map(parseCheckoutReference);
  const signedOrders = srcReferences.filter((ref): ref is { kind: "valid"; orderId: string } => ref.kind === "valid");
  if (srcReferences.some((ref) => ref.kind === "invalid") ||
      new Set(signedOrders.map((ref) => ref.orderId)).size > 1) {
    req.log.warn({ transactionId: _earlyPpId }, "Webhook: invalid or conflicting signed checkout reference");
    logEntry.matchedBy = "skipped";
    logEntry.skipReason = "invalid_order_reference";
    res.json({ ok: true, skipped: true, reason: "invalid_order_reference" });
    return;
  }
  const signedOrderId = signedOrders[0]?.orderId;
  if (signedOrderId) logEntry.externalReference = signedOrderId;

  // ---- DIRECT MATCH BY ORDER ID (most reliable) ----
  // Perfect Pay documents metadata.src as checkout attribution. Prefer the
  // signed order reference there; accept external_reference from old links
  // only after validating buyer email, product, checkout code and amount.
  const product = body.product as Record<string, unknown> | undefined;
  const extRefRaw =
    (typeof body.external_reference === "string" ? body.external_reference : null) ??
    (typeof product?.external_reference === "string" ? (product.external_reference as string) : null);
  const extRef = extRefRaw?.trim();
  const legacyOrder = extRef && extRef.length >= 6 && !PLAN_REGISTRY[extRef.toLowerCase()]
    ? await getOrderById(extRef) : null;
  if (signedOrderId && (
    (typeof body.external_reference === "string" && body.external_reference.trim() !== signedOrderId &&
      !PLAN_REGISTRY[body.external_reference.trim().toLowerCase()]) ||
    (legacyOrder && legacyOrder.id !== signedOrderId)
  )) {
    req.log.warn({ transactionId: _earlyPpId, signedOrderId }, "Webhook: signed reference conflicts with external reference");
    logEntry.matchedBy = "skipped";
    logEntry.skipReason = "conflicting_order_reference";
    res.json({ ok: true, skipped: true, reason: "conflicting_order_reference" });
    return;
  }
  const directOrder = signedOrderId ? await getOrderById(signedOrderId) : legacyOrder;
  if (signedOrderId && !directOrder) {
    req.log.warn({ transactionId: _earlyPpId, signedOrderId }, "Webhook: signed reference points to an unknown order");
    logEntry.matchedBy = "skipped";
    logEntry.skipReason = "unknown_order_reference";
    res.json({ ok: true, skipped: true, reason: "unknown_order_reference" });
    return;
  }
  if (!signedOrderId && typeof body.external_reference === "string" &&
      body.external_reference.trim().length >= 6 && !legacyOrder) {
    req.log.warn({ transactionId: _earlyPpId }, "Webhook: unknown explicit order reference");
    logEntry.matchedBy = "skipped";
    logEntry.skipReason = "unknown_order_reference";
    res.json({ ok: true, skipped: true, reason: "unknown_order_reference" });
    return;
  }
  if (directOrder) {
      if (directOrder.status !== "awaiting_payment") {
        req.log.info(
          { orderId: directOrder.id, status: directOrder.status },
          "Webhook: external_reference matched order but it's not awaiting_payment — skipping",
        );
        res.json({ ok: true, skipped: true, reason: "order_not_awaiting", orderId: directOrder.id, status: directOrder.status });
        return;
      }

      if (directOrder.customerEmail.trim().toLowerCase() !== email) {
        req.log.warn({ orderId: directOrder.id, transactionId: _earlyPpId }, "Webhook: buyer email differs from referenced order");
        logEntry.matchedBy = "skipped";
        logEntry.matchedOrderId = directOrder.id;
        logEntry.skipReason = "customer_email_mismatch";
        res.json({ ok: true, skipped: true, reason: "customer_email_mismatch" });
        return;
      }
      const paymentValidation = await paymentMatchesAwaitingOrder(directOrder, body);
      if (!paymentValidation.ok) {
        req.log.warn(
          { orderId: directOrder.id, reason: paymentValidation.reason, planSlug: directOrder.planSlug },
          "Webhook: external reference did not match the stored checkout offer — skipping",
        );
        logEntry.matchedBy = "skipped";
        logEntry.matchedOrderId = directOrder.id;
        logEntry.skipReason = paymentValidation.reason;
        res.json({ ok: true, skipped: true, reason: paymentValidation.reason, orderId: directOrder.id });
        return;
      }

      const perfectpayOrderId = extractPerfectpayOrderId(body) ?? undefined;
      const perfectpayProductName = extractPerfectpayProductName(body) ?? undefined;
      const paidResult = await markOrderPaid(directOrder.id, { perfectpayOrderId, perfectpayProductName });
      if (!paidResult.ok) {
        req.log.warn({ orderId: directOrder.id, reason: paidResult.reason }, "Webhook: markOrderPaid failed for direct-ID match");
        res.json({ ok: true, skipped: true, reason: "mark_paid_failed", orderId: directOrder.id });
        return;
      }

      req.log.info(
        { orderId: directOrder.id, email: directOrder.customerEmail, planSlug: directOrder.planSlug },
        "Webhook: direct match by order ID (external_reference) — marked paid",
      );
      logEntry.matchedBy = signedOrderId ? "signed_src" : "external_reference";
      logEntry.matchedOrderId = directOrder.id;


      void scheduleDispatch(directOrder.id).catch((err) =>
        req.log.error({ err, orderId: directOrder.id }, "scheduleDispatch failed for direct-ID match"),
      );

      const innerHtml = TPL_AUTO_RECEIVED.buildHtmlBody({
        customerName: directOrder.customerName ?? "",
        instagramUsername: directOrder.instagramUsername,
        quantity: directOrder.quantity,
        serviceLabel: getServiceLabel(directOrder.planSlug),
      });
      void sendCustomEmail(directOrder.customerEmail, TPL_AUTO_RECEIVED.subject, innerHtml, { orderId: directOrder.id })
        .then((sendResult) =>
          appendEmailLog({
            orderId: directOrder.id,
            customerEmail: directOrder.customerEmail,
            subject: TPL_AUTO_RECEIVED.subject,
            htmlBody: innerHtml,
            templateId: "auto_received",
            source: "auto",
            status: sendResult.success ? "sent" : "failed",
            errorMessage: sendResult.error,
          }).catch((logErr) => req.log.error({ err: logErr, orderId: directOrder.id }, "Failed to log direct-match email")),
        )
        .catch((err) => req.log.error({ err, orderId: directOrder.id }, "Direct-match confirmation email failed"));

      res.json({ ok: true, matched_by: signedOrderId ? "signed_src" : "external_reference", orderId: directOrder.id, planSlug: directOrder.planSlug });
      return;
  }

  // Resolve configured checkout links before legacy code/name maps. This keeps
  // webhook matching aligned with the central Admin after a checkout is edited.
  const configuredCheckoutPlan = await resolveCheckoutPlanFromWebhook(body);
  // Try to identify the exact plan purchased.
  const planSlug = configuredCheckoutPlan?.slug ?? extractPlanSlug(body);
  if (configuredCheckoutPlan) {
    const saleAmount = extractSaleAmount(body);
    if (
      saleAmount === null ||
      Math.round(saleAmount * 100) !== Math.round(configuredCheckoutPlan.price * 100)
    ) {
      req.log.warn(
        {
          planSlug: configuredCheckoutPlan.slug,
          frontType: configuredCheckoutPlan.frontType,
          saleAmount,
          expectedPrice: configuredCheckoutPlan.price,
        },
        "Webhook: checkout code matched but payment amount did not — skipping",
      );
      res.json({ ok: true, skipped: true, reason: "sale_amount_mismatch", planSlug: configuredCheckoutPlan.slug });
      return;
    }
  }
  req.log.info(
    { email, planSlug, plan: body.plan, product: body.product, sale_amount: body.sale_amount },
    "Webhook: identified plan",
  );

  // Find all awaiting_payment orders for this email
  let allOrders = await findAwaitingOrdersByEmail(email);

  // Without a signed reference, email alone must never choose between orders.
  // Require a recognised provider checkout code, matching product/offer,
  // exact amount and exactly one eligible pre-order before auto-fulfillment.
  if (allOrders.length > 0) {
    const eligible = configuredCheckoutPlan
      ? (await Promise.all(allOrders.map(async (order) => {
          if (order.planSlug !== configuredCheckoutPlan.slug ||
              checkoutFrontForOrder(order) !== configuredCheckoutPlan.frontType) return null;
          return (await paymentMatchesAwaitingOrder(order, body)).ok ? order : null;
        }))).filter((order): order is (typeof allOrders)[number] => order !== null)
      : [];
    if (eligible.length !== 1) {
      req.log.warn(
        { email, candidateCount: allOrders.length, eligibleCount: eligible.length, planSlug },
        "Webhook: no unique eligible pre-order without signed reference",
      );
      logEntry.matchedBy = "skipped";
      logEntry.skipReason = "no_unique_eligible_order";
      res.json({ ok: true, skipped: true, reason: "no_unique_eligible_order" });
      return;
    }
    allOrders = eligible;
  }

  if (allOrders.length === 0) {
    // Check if this is a Upsell02 purchase (different checkout codes, no pre-order expected).
    const upsell02Plan = configuredCheckoutPlan?.frontType === "upsell02"
      ? configuredCheckoutPlan
      : extractUpsell02Plan(body);
    if (upsell02Plan) {
      req.log.info({ email, upsell02Plan }, "Webhook: Upsell02 purchase — creating order on the fly");

      // Find the customer's Instagram handle from their most recent paid main order.
      const latestOrder = await findLatestPaidOrderByEmail(email);
      if (!latestOrder) {
        req.log.warn({ email, upsell02Plan }, "Webhook: Upsell02 purchase but no prior paid order found — alerting admin");
        void sendCustomEmail(
          process.env.ADMIN_ALERT_EMAIL || "instapopsoftware@gmail.com",
          `⚠️ Follow-me — Upsell02 with no prior order: ${email}`,
          `<p>An upsell02 purchase (<strong>${upsell02Plan.name}</strong>) was received for <strong>${email}</strong>, but there is no associated paid main order.</p>
           <p><strong>Action required:</strong> create the order manually in admin with the correct handle.</p>`,
          { orderId: "admin-alert" },
        ).catch((err) => req.log.error({ err, email }, "Failed to send upsell02 no-handle alert"));
        res.json({ ok: true, skipped: true, reason: "upsell02_no_prior_order", email, upsell02: true });
        return;
      }

      let newOrder;
      try {
        newOrder = await addOrder({
          customerEmail: email,
          customerName: latestOrder.customerName,
          instagramUsername: latestOrder.instagramUsername,
          planName: upsell02Plan.name,
          planSlug: upsell02Plan.slug,
          quantity: upsell02Plan.quantity,
          price: upsell02Plan.price,
          niche: "upsell02",
          notes: undefined,
          utm: latestOrder.utm,
          status: "awaiting_payment",
        });
      } catch (err) {
        if (err instanceof DuplicateOrderError) {
          req.log.warn({ email, upsell02Plan }, "Webhook: Upsell02 duplicate — order already created for this customer+plan");
          res.json({ ok: true, skipped: true, reason: "upsell02_duplicate", email, upsell02: true });
          return;
        }
        throw err;
      }

      const perfectpayOrderId = extractPerfectpayOrderId(body) ?? undefined;
      const perfectpayProductName = extractPerfectpayProductName(body) ?? undefined;
      const paidResult = await markOrderPaid(newOrder.id, { perfectpayOrderId, perfectpayProductName });
      if (!paidResult.ok) {
        req.log.warn({ orderId: newOrder.id, reason: paidResult.reason }, "Webhook: markOrderPaid failed for upsell02 order");
        res.json({ ok: true, skipped: true, reason: "upsell02_mark_paid_failed", orderId: newOrder.id });
        return;
      }

      req.log.info({ orderId: newOrder.id, email, upsell02Plan }, "Webhook: Upsell02 order created and marked as paid");


      void scheduleDispatch(newOrder.id).catch((err) =>
        req.log.error({ err, orderId: newOrder.id }, "scheduleDispatch failed for upsell02 order"),
      );

      const innerHtml = TPL_AUTO_RECEIVED.buildHtmlBody({
        customerName: newOrder.customerName ?? "",
        instagramUsername: newOrder.instagramUsername,
        quantity: newOrder.quantity,
        serviceLabel: getServiceLabel(newOrder.planSlug),
      });
      void sendCustomEmail(newOrder.customerEmail, TPL_AUTO_RECEIVED.subject, innerHtml, { orderId: newOrder.id })
        .then((sendResult) =>
          appendEmailLog({
            orderId: newOrder.id,
            customerEmail: newOrder.customerEmail,
            subject: TPL_AUTO_RECEIVED.subject,
            htmlBody: innerHtml,
            templateId: "auto_received",
            source: "auto",
            status: sendResult.success ? "sent" : "failed",
            errorMessage: sendResult.error,
          }).catch((logErr) => req.log.error({ err: logErr, orderId: newOrder.id }, "Failed to log upsell02 email")),
        )
        .catch((err) => req.log.error({ err, orderId: newOrder.id }, "Upsell02 confirmation email failed"));

      res.json({ ok: true, email, upsell02: true, orderId: newOrder.id, planSlug: upsell02Plan.slug });
      return;
    }

    // ---- LIKES UPSELL (plan codes from /up5 page) ----
    const likesPlan = configuredCheckoutPlan?.frontType === "likes"
      ? configuredCheckoutPlan
      : extractLikesPlan(body);
    if (likesPlan) {
      req.log.info({ email, likesPlan }, "Webhook: Likes upsell purchase — creating order on the fly");

      const latestOrder = await findLatestPaidOrderByEmail(email);
      if (!latestOrder) {
        req.log.warn({ email, likesPlan }, "Webhook: Likes upsell but no prior paid order found — alerting admin");
        void sendCustomEmail(
          process.env.ADMIN_ALERT_EMAIL || "instapopsoftware@gmail.com",
          `⚠️ Follow-me — Likes upsell with no prior order: ${email}`,
          `<p>A Likes upsell purchase (<strong>${likesPlan.name}</strong>) was received for <strong>${email}</strong>, but there is no associated paid main order.</p>
           <p><strong>Action required:</strong> locate the order in admin, set the post link in the notes field, and manually dispatch.</p>`,
          { orderId: "admin-alert" },
        ).catch((err) => req.log.error({ err, email }, "Failed to send likes upsell no-handle alert"));
        res.json({ ok: true, skipped: true, reason: "likes_upsell_no_prior_order", email });
        return;
      }

      let newLikesOrder;
      try {
        newLikesOrder = await addOrder({
          customerEmail: email,
          customerName: latestOrder.customerName,
          instagramUsername: latestOrder.instagramUsername,
          planName: likesPlan.name,
          planSlug: likesPlan.slug,
          quantity: likesPlan.quantity,
          price: likesPlan.price,
          niche: latestOrder.niche,
          notes: "AUTO: likes upsell — post link required before dispatch. Edit order in admin.",
          utm: latestOrder.utm,
          status: "awaiting_payment",
        });
      } catch (err) {
        if (err instanceof DuplicateOrderError) {
          req.log.warn({ email, likesPlan }, "Webhook: Likes upsell duplicate");
          res.json({ ok: true, skipped: true, reason: "likes_upsell_duplicate", email });
          return;
        }
        throw err;
      }

      const ppOrderId = extractPerfectpayOrderId(body) ?? undefined;
      const ppProductName = extractPerfectpayProductName(body) ?? undefined;
      const paidResult = await markOrderPaid(newLikesOrder.id, { perfectpayOrderId: ppOrderId, perfectpayProductName: ppProductName });
      if (!paidResult.ok) {
        req.log.warn({ orderId: newLikesOrder.id, reason: paidResult.reason }, "Webhook: markOrderPaid failed for likes upsell");
        res.json({ ok: true, skipped: true, reason: "likes_upsell_mark_paid_failed", orderId: newLikesOrder.id });
        return;
      }

      req.log.info({ orderId: newLikesOrder.id, email, likesPlan }, "Webhook: Likes upsell order created and marked paid — post link needed");
      logEntry.matchedBy = "likes_upsell";
      logEntry.matchedOrderId = newLikesOrder.id;

      // Mark up5 sequence as converted + start up6 sequence (non-blocking)
      void markUpsellConverted(email, "up5").catch((err) =>
        req.log.error({ err, email }, "markUpsellConverted up5 failed"),
      );
      void upsertUpsellLead(email, newLikesOrder.instagramUsername, "up6").catch((err) =>
        req.log.error({ err, email }, "upsertUpsellLead up6 failed"),
      );


      // Ask the customer to reply with the post URL — we can't dispatch without it.
      const likesPostLinkHtml = TPL_AUTO_NEEDS_POST_LINK.buildHtmlBody({
        customerName: newLikesOrder.customerName ?? "",
        quantity: newLikesOrder.quantity,
        planName: likesPlan.name,
        orderId: newLikesOrder.id,
      });
      void sendCustomEmail(newLikesOrder.customerEmail, TPL_AUTO_NEEDS_POST_LINK.subject, likesPostLinkHtml, { orderId: newLikesOrder.id })
        .then((sendResult) =>
          appendEmailLog({
            orderId: newLikesOrder.id,
            customerEmail: newLikesOrder.customerEmail,
            subject: TPL_AUTO_NEEDS_POST_LINK.subject,
            htmlBody: likesPostLinkHtml,
            templateId: "auto_needs_post_link",
            source: "auto",
            status: sendResult.success ? "sent" : "failed",
            errorMessage: sendResult.error,
          }).catch((logErr) => req.log.error({ err: logErr, orderId: newLikesOrder.id }, "Failed to log likes needs-post-link email")),
        )
        .catch((err) => req.log.error({ err, orderId: newLikesOrder.id }, "Likes needs-post-link email failed"));

      res.json({ ok: true, email, likesUpsell: true, orderId: newLikesOrder.id, planSlug: likesPlan.slug, note: "post_link_required" });
      return;
    }

    // ---- VIEWS UPSELL (plan codes from /up6 page) ----
    const viewsPlan = configuredCheckoutPlan?.frontType === "views"
      ? configuredCheckoutPlan
      : extractViewsPlan(body);
    if (viewsPlan) {
      req.log.info({ email, viewsPlan }, "Webhook: Views upsell purchase — creating order on the fly");

      const latestOrder = await findLatestPaidOrderByEmail(email);
      if (!latestOrder) {
        req.log.warn({ email, viewsPlan }, "Webhook: Views upsell but no prior paid order found — alerting admin");
        void sendCustomEmail(
          process.env.ADMIN_ALERT_EMAIL || "instapopsoftware@gmail.com",
          `⚠️ Follow-me — Views upsell with no prior order: ${email}`,
          `<p>A Views upsell purchase (<strong>${viewsPlan.name}</strong>) was received for <strong>${email}</strong>, but there is no associated paid main order.</p>
           <p><strong>Action required:</strong> locate the order in admin, set the post link in the notes field, and manually dispatch.</p>`,
          { orderId: "admin-alert" },
        ).catch((err) => req.log.error({ err, email }, "Failed to send views upsell no-handle alert"));
        res.json({ ok: true, skipped: true, reason: "views_upsell_no_prior_order", email });
        return;
      }

      let newViewsOrder;
      try {
        newViewsOrder = await addOrder({
          customerEmail: email,
          customerName: latestOrder.customerName,
          instagramUsername: latestOrder.instagramUsername,
          planName: viewsPlan.name,
          planSlug: viewsPlan.slug,
          quantity: viewsPlan.quantity,
          price: viewsPlan.price,
          niche: latestOrder.niche,
          notes: "AUTO: views upsell — post link required before dispatch. Edit order in admin.",
          utm: latestOrder.utm,
          status: "awaiting_payment",
        });
      } catch (err) {
        if (err instanceof DuplicateOrderError) {
          req.log.warn({ email, viewsPlan }, "Webhook: Views upsell duplicate");
          res.json({ ok: true, skipped: true, reason: "views_upsell_duplicate", email });
          return;
        }
        throw err;
      }

      const ppOrderId = extractPerfectpayOrderId(body) ?? undefined;
      const ppProductName = extractPerfectpayProductName(body) ?? undefined;
      const paidResult = await markOrderPaid(newViewsOrder.id, { perfectpayOrderId: ppOrderId, perfectpayProductName: ppProductName });
      if (!paidResult.ok) {
        req.log.warn({ orderId: newViewsOrder.id, reason: paidResult.reason }, "Webhook: markOrderPaid failed for views upsell");
        res.json({ ok: true, skipped: true, reason: "views_upsell_mark_paid_failed", orderId: newViewsOrder.id });
        return;
      }

      req.log.info({ orderId: newViewsOrder.id, email, viewsPlan }, "Webhook: Views upsell order created and marked paid — post link needed");
      logEntry.matchedBy = "views_upsell";
      logEntry.matchedOrderId = newViewsOrder.id;

      // Mark up6 sequence as converted (non-blocking)
      void markUpsellConverted(email, "up6").catch((err) =>
        req.log.error({ err, email }, "markUpsellConverted up6 failed"),
      );


      // Ask the customer to reply with the post URL — we can't dispatch without it.
      const viewsPostLinkHtml = TPL_AUTO_NEEDS_POST_LINK.buildHtmlBody({
        customerName: newViewsOrder.customerName ?? "",
        quantity: newViewsOrder.quantity,
        planName: viewsPlan.name,
        orderId: newViewsOrder.id,
      });
      void sendCustomEmail(newViewsOrder.customerEmail, TPL_AUTO_NEEDS_POST_LINK.subject, viewsPostLinkHtml, { orderId: newViewsOrder.id })
        .then((sendResult) =>
          appendEmailLog({
            orderId: newViewsOrder.id,
            customerEmail: newViewsOrder.customerEmail,
            subject: TPL_AUTO_NEEDS_POST_LINK.subject,
            htmlBody: viewsPostLinkHtml,
            templateId: "auto_needs_post_link",
            source: "auto",
            status: sendResult.success ? "sent" : "failed",
            errorMessage: sendResult.error,
          }).catch((logErr) => req.log.error({ err: logErr, orderId: newViewsOrder.id }, "Failed to log views needs-post-link email")),
        )
        .catch((err) => req.log.error({ err, orderId: newViewsOrder.id }, "Views needs-post-link email failed"));

      res.json({ ok: true, email, viewsUpsell: true, orderId: newViewsOrder.id, planSlug: viewsPlan.slug, note: "post_link_required" });
      return;
    }

    // Non-upsell02: payment arrived but no pre-order exists. Auto-create a stub
    // order with a sentinel handle so the operator can edit the @ in admin and
    // click Retry to dispatch. Never call scheduleDispatch here — the handle is
    // a placeholder and would be sent to Peakerr verbatim.
    const planEntry =
      configuredCheckoutPlan && (configuredCheckoutPlan.frontType === "normal" || configuredCheckoutPlan.frontType === "niche")
        ? configuredCheckoutPlan
        : planSlug
          ? getPlanBySlug(planSlug)
          : null;
    const perfectpayOrderId = extractPerfectpayOrderId(body) ?? undefined;
    const perfectpayProductName = extractPerfectpayProductName(body) ?? undefined;
    const customerName = extractCustomerName(body);

    // Hard guard: never auto-create a follower stub for an upsell purchase
    // (Account Shield, Protect Your Account, etc.). These reuse main-plan
    // prices/keywords and would otherwise produce phantom follower orders.
    if (planEntry && !isMainFollowerProduct(body)) {
      req.log.warn(
        { email, planSlug, perfectpayOrderId, perfectpayProductName },
        "Webhook: payment without pre-order on a NON-follower product (upsell?) — skipping stub creation",
      );
      logEntry.matchedBy = "skipped";
      res.json({ ok: true, skipped: true, reason: "non_follower_product", email, perfectpayProductName });
      return;
    }

    if (planEntry) {
      // IDEMPOTENCY: Perfect Pay re-delivers webhooks on retry. If we already
      // processed this exact payment (matched a real pre-order, created a stub,
      // or anything in between), short-circuit instead of creating duplicates.
      if (perfectpayOrderId) {
        const existing = await findOrderByPerfectpayOrderId(perfectpayOrderId);
        if (existing) {
          req.log.info(
            { orderId: existing.id, email, planSlug, perfectpayOrderId, status: existing.status },
            "Webhook: payment already processed (matched by perfectpay_order_id) — skipping duplicate stub creation",
          );
          res.json({ ok: true, skipped: true, reason: "duplicate_webhook", orderId: existing.id });
          return;
        }
      }

      const placeholderHandle = `${NEEDS_HANDLE_PREFIX}${perfectpayOrderId ?? Date.now()}`;
      const saleAmountNum = typeof body.sale_amount === "number" ? body.sale_amount : null;
      try {
        const stub = await addOrder({
          customerEmail: email,
          customerName: customerName ?? undefined,
          instagramUsername: placeholderHandle,
          planName: planEntry.name,
          planSlug: planEntry.slug,
          quantity: planEntry.quantity,
          price: saleAmountNum ?? planEntry.price,
          niche: undefined,
          notes: "AUTO: webhook recebido sem pre-order — operador precisa editar o @ e clicar Retry.",
          utm: undefined,
          status: "awaiting_payment",
        });

        const paid = await markOrderPaid(stub.id, { perfectpayOrderId, perfectpayProductName });
        if (!paid.ok) {
          req.log.warn({ orderId: stub.id, reason: paid.reason }, "Webhook: stub created but markOrderPaid failed");
        } else {
        }

        req.log.warn(
          { orderId: stub.id, email, planSlug, perfectpayOrderId },
          "Webhook: payment without pre-order — created stub order with placeholder handle, awaiting admin to set the real @",
        );
        logEntry.matchedBy = "stub_no_preorder";
        logEntry.matchedOrderId = stub.id;

        // Email the CUSTOMER asking for the @ — they can simply reply.
        // Replies land in the Gmail inbox poller and surface in admin.
        const needsHandleHtml = TPL_AUTO_NEEDS_HANDLE.buildHtmlBody({
          customerName: customerName ?? "",
          quantity: planEntry.quantity,
          planName: planEntry.name,
          orderId: stub.id,
        });
        const needsHandleSubject = `${TPL_AUTO_NEEDS_HANDLE.subject} (${stub.id})`;
        void sendCustomEmail(email, needsHandleSubject, needsHandleHtml, { orderId: stub.id })
          .then((sendResult) =>
            appendEmailLog({
              orderId: stub.id,
              customerEmail: email,
              subject: needsHandleSubject,
              htmlBody: needsHandleHtml,
              templateId: TPL_AUTO_NEEDS_HANDLE.templateId,
              source: "auto",
              status: sendResult.success ? "sent" : "failed",
              errorMessage: sendResult.error,
            }).catch((logErr) => req.log.error({ err: logErr, orderId: stub.id }, "Failed to log needs-handle email")),
          )
          .catch((err) => req.log.error({ err, orderId: stub.id }, "Needs-handle customer email failed"));

        void sendCustomEmail(
          process.env.ADMIN_ALERT_EMAIL || "instapopsoftware@gmail.com",
          `⚠️ Follow-me — Payment with no pre-order: ${email}`,
          `<p>Approved payment of <strong>$${saleAmountNum?.toFixed(2) ?? planEntry.price.toFixed(2)}</strong> received for <strong>${email}</strong>${customerName ? ` (${customerName})` : ""} — plan <strong>${planEntry.name}</strong> (${planEntry.quantity.toLocaleString()} followers).</p>
           <p>The customer <strong>had no pre-order</strong> in the system (likely went straight to checkout without filling in the @).</p>
           <p>Order <code>${stub.id}</code> was created automatically with a placeholder handle. <strong>Action required:</strong></p>
           <ol>
             <li>Open admin → find order <code>${stub.id}</code>.</li>
             <li>Click <strong>✏️ Edit</strong> next to Instagram and enter the real @ (ask the customer by email if needed).</li>
             <li>Click <strong>Dispatch now</strong> (or <strong>Schedule</strong>) in the Peakerr section to send.</li>
           </ol>
           <p>Perfect Pay order ID: <code>${perfectpayOrderId ?? "—"}</code></p>`,
          { orderId: stub.id },
        ).catch((err) => req.log.error({ err, email }, "Failed to send stub-created alert email"));

        res.json({ ok: true, stub_created: true, orderId: stub.id, email, planSlug, needsHandle: true });
        return;
      } catch (err) {
        if (err instanceof DuplicateOrderError) {
          req.log.warn({ email, planSlug }, "Webhook: stub creation hit duplicate guard — admin already created order manually");
          res.json({ ok: true, skipped: true, reason: "stub_duplicate", email, planSlug });
          return;
        }
        req.log.error({ err, email, planSlug }, "Webhook: failed to create stub order — falling back to plain alert");
      }
    }

    // No planSlug or stub creation failed — fall back to plain alert.
    req.log.warn({ email, planSlug }, "Webhook: approved payment but no awaiting_payment order found — alerting admin");

    void sendCustomEmail(
      process.env.ADMIN_ALERT_EMAIL || "instapopsoftware@gmail.com",
      `⚠️ Follow-me — Payment with no order: ${email}`,
      `<p>An approved payment was received for <strong>${email}</strong>${planSlug ? ` (plan <strong>${planSlug}</strong>)` : ""}, but there is no <em>awaiting_payment</em> order in the system and an automatic stub could not be created.</p>
       <p><strong>Action required:</strong> verify the payment and create the order manually in admin.</p>`,
      { orderId: "admin-alert" },
    ).catch((err) => req.log.error({ err, email }, "Failed to send no-order alert email"));

    res.json({ ok: true, skipped: true, reason: "no_matching_orders", email, planSlug });
    return;
  }

  // Filter by planSlug if we identified the plan — keeps only orders for that plan.
  //
  // Safety rules:
  //   A) planSlug identified + matching orders found  → mark only those orders ✓
  //   B) planSlug identified + NO matching orders     → skip and alert (never fall back to all)
  //   C) planSlug=null + exactly 1 awaiting order     → mark it (only unambiguous case)
  //   D) planSlug=null + multiple awaiting orders     → skip and alert (cannot guess safely)
  let orders = allOrders;
  if (planSlug) {
    const filtered = allOrders.filter(
      (o) =>
        o.planSlug === planSlug &&
        (!configuredCheckoutPlan || checkoutFrontForOrder(o) === configuredCheckoutPlan.frontType),
    );
    if (filtered.length > 0) {
      orders = filtered;
      req.log.info({ email, planSlug, matched: filtered.length }, "Webhook: narrowed orders by planSlug");
    } else {
      // Rule B: planSlug known but no orders match — DO NOT fall back to all orders.
      req.log.warn(
        { email, planSlug, awaitingCount: allOrders.length },
        "Webhook: planSlug identified but no orders matched — skipping to avoid marking wrong orders",
      );
      void sendCustomEmail(
        process.env.ADMIN_ALERT_EMAIL || "instapopsoftware@gmail.com",
        `⚠️ Follow-me — Payment with no matching order: ${email}`,
        `<p>An approved payment was received for <strong>${email}</strong> (plan <strong>${planSlug}</strong>), but there is no <em>awaiting_payment</em> order with that plan.</p>
         <p>There are <strong>${allOrders.length}</strong> order(s) with other plans waiting — they were not auto-activated to avoid errors.</p>
         <p><strong>Action required:</strong> verify the payment in Perfect Pay and create/activate the correct order in admin.</p>`,
        { orderId: "admin-alert" },
      ).catch((err) => req.log.error({ err, email }, "Failed to send plan-mismatch alert email"));
      res.json({ ok: true, skipped: true, reason: "plan_identified_no_matching_order", email, planSlug });
      return;
    }
  } else if (allOrders.length > 1) {
    // Rule D: planSlug=null AND multiple orders — cannot safely guess which one.
    // This commonly happens with order-bumps or upsells for unrecognised products.
    const planName = (body.plan as Record<string, unknown> | undefined)?.name ?? "unknown";
    req.log.warn(
      { email, planName, awaitingCount: allOrders.length },
      "Webhook: planSlug=null with multiple awaiting orders — skipping to avoid marking wrong orders",
    );
    void sendCustomEmail(
      process.env.ADMIN_ALERT_EMAIL || "instapopsoftware@gmail.com",
      `⚠️ Follow-me — Payment with unidentified plan: ${email}`,
      `<p>An approved payment was received for <strong>${email}</strong> with product <strong>${String(planName)}</strong>, but the matching follower plan could not be identified.</p>
       <p>There are <strong>${allOrders.length}</strong> orders in <em>awaiting_payment</em> — the system did not mark them as paid automatically to avoid wrong activations.</p>
       <p><strong>Action required:</strong> manually verify which order is the correct one and mark it as paid in admin.</p>`,
      { orderId: "admin-alert" },
    ).catch((err) => req.log.error({ err, email }, "Failed to send ambiguous-plan alert email"));
    res.json({ ok: true, skipped: true, reason: "ambiguous_plan_multiple_orders", email, planName });
    return;
  } else {
    // Rule C (HARDENED): planSlug=null + exactly 1 awaiting order.
    // Previously auto-marked. Now requires a price match within $0.50 tolerance
    // to prevent unrelated small purchases (Engagement Booster, Speed Up, etc.)
    // from accidentally activating a forgotten high-value pre-order.
    const saleAmount = body.sale_amount;
    const onlyOrder = allOrders[0];
    const orderPrice = onlyOrder.price;
    const PRICE_TOLERANCE = 0.5;
    const priceMatches =
      typeof saleAmount === "number" &&
      typeof orderPrice === "number" &&
      Math.abs(saleAmount - orderPrice) <= PRICE_TOLERANCE;

    if (!priceMatches) {
      const planName = (body.plan as Record<string, unknown> | undefined)?.name ?? "unknown";
      req.log.warn(
        { email, planName, saleAmount, orderId: onlyOrder.id, orderPrice, orderPlan: onlyOrder.planSlug },
        "Webhook: planSlug=null + price mismatch — skipping to avoid wrong activation",
      );
      void sendCustomEmail(
        process.env.ADMIN_ALERT_EMAIL || "instapopsoftware@gmail.com",
        `⚠️ Follow-me — Payment does not match waiting order: ${email}`,
        `<p>An approved payment of <strong>$${typeof saleAmount === "number" ? saleAmount.toFixed(2) : "?"}</strong> (product: <strong>${String(planName)}</strong>) was received for <strong>${email}</strong>.</p>
         <p>There is an <em>awaiting_payment</em> order for <strong>$${typeof orderPrice === "number" ? orderPrice.toFixed(2) : "?"}</strong> (plan <strong>${onlyOrder.planSlug ?? "?"}</strong> · ${onlyOrder.quantity.toLocaleString()} followers · @${onlyOrder.instagramUsername}), but the amounts do not match.</p>
         <p>The system <strong>did NOT activate</strong> the order to avoid delivering followers for a different purchase type (engagement booster, speed up, etc.).</p>
         <p><strong>Action required:</strong> manually verify in Perfect Pay and activate the order if appropriate.</p>`,
        { orderId: "admin-alert" },
      ).catch((err) => req.log.error({ err, email }, "Failed to send price-mismatch alert email"));
      res.json({ ok: true, skipped: true, reason: "price_mismatch_no_plan", email, saleAmount, orderPrice });
      return;
    }
    // Price matches — safe to proceed (legitimate purchase where Perfect Pay
    // didn't include plan metadata but the amount confirms it's the right order).
    req.log.info({ email, saleAmount, orderId: onlyOrder.id }, "Webhook: planSlug=null but price matches single awaiting order");
  }

  // Deduplicate: keep only the MOST RECENT order per (handle + planSlug) pair.
  const seen = new Set<string>();
  const dedupedOrders = orders.filter((o) => {
    const key = `${o.instagramUsername.replace(/^@+/, "").toLowerCase()}|${o.planSlug ?? ""}`;
    if (seen.has(key)) {
      req.log.warn({ orderId: o.id, email, key }, "Webhook: skipping duplicate awaiting_payment order — not the most recent");
      return false;
    }
    seen.add(key);
    return true;
  });

  const results: { orderId: string; status: string }[] = [];

  const perfectpayOrderId = extractPerfectpayOrderId(body) ?? undefined;
  const perfectpayProductName = extractPerfectpayProductName(body) ?? undefined;
  req.log.info({ perfectpayOrderId, perfectpayProductName }, "Webhook: Perfect Pay metadata");

  for (const order of dedupedOrders) {
    const paymentValidation = await paymentMatchesAwaitingOrder(order, body);
    if (!paymentValidation.ok) {
      req.log.warn(
        { orderId: order.id, planSlug: order.planSlug, reason: paymentValidation.reason },
        "Webhook: awaiting order did not match the paid checkout offer — skipping",
      );
      results.push({ orderId: order.id, status: paymentValidation.reason });
      continue;
    }
    const result = await markOrderPaid(order.id, { perfectpayOrderId, perfectpayProductName });
    if (!result.ok) {
      results.push({ orderId: order.id, status: result.reason });
      continue;
    }

    results.push({ orderId: order.id, status: "marked_paid" });
    logEntry.matchedBy = "plan+email";
    logEntry.matchedOrderId = order.id;
    req.log.info({ orderId: order.id, email, planSlug }, "Webhook auto-marked order as paid");

    // Start up5 upsell follow-up sequence after grace period (non-blocking)
    void upsertUpsellLead(order.customerEmail, order.instagramUsername, "up5").catch((err) =>
      req.log.error({ err, orderId: order.id }, "upsertUpsellLead up5 failed"),
    );

    // Schedule Peakerr dispatch (non-blocking)
    void scheduleDispatch(order.id).catch((err) =>
      req.log.error({ err, orderId: order.id }, "scheduleDispatch failed after webhook"),
    );

    // Fire payment-received email (non-blocking)
    const innerHtml = TPL_AUTO_RECEIVED.buildHtmlBody({
      customerName: order.customerName ?? "",
      instagramUsername: order.instagramUsername,
      quantity: order.quantity,
      serviceLabel: getServiceLabel(order.planSlug),
    });

    void sendCustomEmail(
      order.customerEmail,
      TPL_AUTO_RECEIVED.subject,
      innerHtml,
      { orderId: order.id },
    )
      .then((sendResult) =>
        appendEmailLog({
          orderId: order.id,
          customerEmail: order.customerEmail,
          subject: TPL_AUTO_RECEIVED.subject,
          htmlBody: innerHtml,
          templateId: "auto_received",
          source: "auto",
          status: sendResult.success ? "sent" : "failed",
          errorMessage: sendResult.error,
        }).catch((logErr) =>
          req.log.error({ err: logErr, orderId: order.id }, "Failed to log webhook email"),
        ),
      )
      .catch((err) =>
        req.log.error({ err, orderId: order.id }, "Webhook confirmation email failed"),
      );
  }

  res.json({ ok: true, email, planSlug, results });
});

export default router;
