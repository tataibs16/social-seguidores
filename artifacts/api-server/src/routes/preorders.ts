import { Router, type IRouter } from "express";
import { addPreOrder, findActiveOrderForCustomer } from "../lib/orders-store";
import { markLeadConverted } from "../lib/leads-store";
import { checkoutUrlWithReference } from "../lib/checkout-reference";
import {
  checkoutCodeFromUrl,
  isAllowedCheckoutSlug,
  resolveCheckoutPlan,
  type CheckoutFront,
} from "../lib/plans";

const router: IRouter = Router();

// Conservative email regex — enough to catch typos like missing @ or TLD.
// We intentionally don't try to fully validate RFC 5322; that's the email
// provider's job. We just want to reject obviously-broken input.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface PreorderBody {
  instagramUsername?: unknown;
  email?: unknown;
  customerName?: unknown;
  planSlug?: unknown;
  niche?: unknown; // "aleatorio" | "nichado" — picks pricing tier + checkout link
  frontType?: unknown; // "upsell02" — dedicated post-purchase niche offer
  utm?: unknown;
}

function normalizeFollowerPlanSlug(value: string): string {
  const normalized = value.trim().toLowerCase().replace(/[\s_-]+/g, "");
  if (normalized === "ultimate" || normalized === "400k" || normalized === "400000") {
    return "400k";
  }
  if (normalized === "1m" || normalized === "1000k" || normalized === "1000000") {
    return "1M";
  }
  return value.trim();
}

// POST /api/preorders — public.
// Captures the customer's @ + email BEFORE redirecting them to Perfect Pay
// so we don't lose the lead if they pay and then bounce. Returns the new
// order id and the Perfect Pay redirect URL. Idempotent within a 60-min
// window for the same (handle, plan) pair so refreshes don't pile up rows.
router.post("/preorders", async (req, res) => {
  const body = (req.body ?? {}) as PreorderBody;

  const username = String(body.instagramUsername ?? "")
    .replace(/^@+/, "")
    .trim()
    .slice(0, 100);
  const email = String(body.email ?? "").trim().toLowerCase().slice(0, 200);
  const requestedPlanSlug = String(body.planSlug ?? "").trim();
  const customerName = body.customerName
    ? String(body.customerName).trim().slice(0, 200) || undefined
    : undefined;
  const nicheRaw = String(body.niche ?? "aleatorio").trim();
  const requestedFront = String(body.frontType ?? "").trim();
  const frontType: CheckoutFront =
    requestedFront === "upsell02"
      ? "upsell02"
      : nicheRaw === "nichado"
        ? "niche"
        : "normal";
  const planSlug =
    frontType === "normal" || frontType === "niche"
      ? normalizeFollowerPlanSlug(requestedPlanSlug)
      : requestedPlanSlug;
  const utm =
    body.utm && typeof body.utm === "object" && !Array.isArray(body.utm)
      ? sanitizeUtm(body.utm as Record<string, unknown>)
      : undefined;

  if (!username) {
    res.status(400).json({ error: "instagramUsername required" });
    return;
  }
  if (!email) {
    res.status(400).json({ error: "email required" });
    return;
  }
  if (!EMAIL_RE.test(email)) {
    res.status(400).json({ error: "Invalid email format" });
    return;
  }
  if (!isAllowedCheckoutSlug(planSlug, frontType)) {
    req.log.warn(
      {
        requestedPlanSlug,
        normalizedPlanSlug: planSlug,
        frontType,
      },
      "Rejected pre-order with invalid plan slug",
    );
    res.status(400).json({ error: "Invalid planSlug" });
    return;
  }

  const plan = await resolveCheckoutPlan(planSlug, frontType);
  if (!plan) {
    // Defensive — isAllowedSlug should have caught this.
    res.status(400).json({ error: "Plan not found" });
    return;
  }

  // Block creation when an ACTIVE order already exists for this customer+plan.
  // `addPreOrder` already dedupes its own (handle, planSlug, awaiting_payment)
  // entries within 60min — this catches the broader case of pending/submitted
  // orders from any source (including form submits and admin-created ones).
  const existing = await findActiveOrderForCustomer({
    customerEmail: email,
    instagramUsername: username,
    planSlug: plan.slug,
  });
  if (existing) {
    // Re-using an awaiting_payment row from the same handle+plan within 60min
    // is intentional (refresh-friendly), so let addPreOrder handle that case.
    if (existing.status !== "awaiting_payment") {
      req.log.warn(
        {
          attemptedEmail: email,
          attemptedUsername: username,
          attemptedPlan: plan.slug,
          existingOrderId: existing.id,
          existingStatus: existing.status,
          source: "checkout_modal",
        },
        "Blocked duplicate order attempt",
      );
      res.status(409).json({
        error: "duplicate_order",
        message: "You already have an active order for this plan",
        existingOrder: {
          id: existing.id,
          status: existing.status,
          planName: existing.planName,
          createdAt: existing.createdAt,
        },
      });
      return;
    }
  }

  try {
    const result = await addPreOrder({
      customerEmail: email,
      customerName,
      instagramUsername: username,
      planName: plan.name,
      planSlug: plan.slug,
      quantity: plan.quantity,
      price: plan.price,
      checkoutIdentity: checkoutCodeFromUrl(plan.checkoutLink) ?? undefined,
      niche: frontType === "upsell02" ? "upsell02" : frontType === "niche" ? "nichado" : undefined,
      utm,
    });

    req.log.info(
      {
        orderId: result.order.id,
        planSlug: plan.slug,
        reused: result.reused,
        cancelledIds: result.cancelledIds,
      },
      result.cancelledIds.length > 0
        ? "Pre-order created — cancelled previous different-plan awaiting_payment orders"
        : "Pre-order created",
    );

    // Mark any matching lead as converted so it leaves the "Não avançou" tab
    void markLeadConverted(email, plan.slug).catch(() => { /* fire-and-forget */ });

    const redirectUrl = checkoutUrlWithReference(plan.checkoutLink, result.order.id, utm?.src);
    res.json({
      ok: true,
      id: result.order.id,
      // Kept alongside `id` for the V3 client and any older checkout callers.
      orderId: result.order.id,
      redirectUrl,
      reused: result.reused,
    });
  } catch (err) {
    req.log.error({ err }, "Failed to create pre-order");
    res.status(500).json({ error: "Failed to create pre-order" });
  }
});

function sanitizeUtm(raw: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    // Keep utm_* keys + known tracking/attribution params (fbc, fbp, src, fbclid, gclid, front).
    if (!/^(utm_[a-z0-9_]{1,50}|fbc|fbp|src|fbclid|gclid|front)$/i.test(k)) continue;
    if (typeof v !== "string") continue;
    const trimmed = v.trim().slice(0, 500);
    // Drop unresolved Facebook Ads macro templates like {{campaign.name}}, {{ad.id}}, etc.
    if (!trimmed || /\{\{[^}]+\}\}/.test(trimmed)) continue;
    out[k.toLowerCase()] = trimmed;
  }
  return Object.keys(out).length > 0 ? out : {};
}

export default router;
