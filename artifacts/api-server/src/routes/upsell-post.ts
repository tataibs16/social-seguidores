/**
 * POST /api/upsell-post-preorder
 *
 * Creates a pre-order for a Likes or Views purchase (V1 upsell pages or V3 quiz).
 *
 * Two usage modes:
 *   A) V3 quiz — caller provides instagramUsername directly (known from the quiz).
 *      postLink is required (collected in the modal before checkout).
 *   B) V1 Up5/Up6 upsell pages — caller provides only email + postLink.
 *      We look up the handle from the customer's most recent paid order.
 *
 * Returns the order ID so the frontend can append external_reference=<orderId>
 * to the CenterPag checkout URL. When the webhook fires (direct match by
 * external_reference), the post link is already stored — no manual admin step.
 */
import { Router, type IRouter } from "express";
import { findLatestPaidOrderByEmail, addPreOrder } from "../lib/orders-store";
import { logger } from "../lib/logger";
import { checkoutCodeFromUrl, resolveCheckoutPlan } from "../lib/plans";
import { checkoutUrlWithReference } from "../lib/checkout-reference";

const router: IRouter = Router();

interface UpsellPostPreorderBody {
  email?: unknown;
  instagramUsername?: unknown;
  postLink?: unknown;
  planSlug?: unknown;
  src?: unknown;
}

// POST /api/upsell-post-preorder
router.post("/upsell-post-preorder", async (req, res) => {
  const body = (req.body ?? {}) as UpsellPostPreorderBody;

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : null;
  const handleFromBody = typeof body.instagramUsername === "string"
    ? body.instagramUsername.replace(/^@+/, "").trim().slice(0, 100) || null
    : null;
  const postLink = typeof body.postLink === "string" ? body.postLink.trim() : null;
  const planSlug = typeof body.planSlug === "string" ? body.planSlug.trim() : null;

  if (!email || !email.includes("@")) {
    res.status(400).json({ error: "Valid email is required" });
    return;
  }
  if (!postLink || !postLink.startsWith("https://")) {
    res.status(400).json({ error: "Valid post link (https://...) is required" });
    return;
  }
  if (!planSlug) {
    res.status(400).json({ error: "planSlug is required" });
    return;
  }
  const frontType = planSlug.startsWith("likes-") ? "likes" : planSlug.startsWith("views-") ? "views" : null;
  if (!frontType) {
    res.status(400).json({ error: "Unsupported engagement plan" });
    return;
  }
  const plan = await resolveCheckoutPlan(planSlug, frontType);
  if (!plan) {
    res.status(400).json({ error: "Plan not found" });
    return;
  }

  // Mode A: handle provided directly (V3 quiz knows it from the quiz flow).
  // Mode B: look up handle from most recent paid order (V1 upsell pages).
  let instagramUsername = handleFromBody;
  let latestOrder = null;
  if (!instagramUsername) {
    latestOrder = await findLatestPaidOrderByEmail(email);
    // Fall back to __needs_handle__ sentinel so the dispatch guard blocks
    // accidental profile dispatch until admin corrects the handle.
    instagramUsername = latestOrder?.instagramUsername ?? `__needs_handle__nopriorder_${Date.now()}`;
  }

  try {
    const result = await addPreOrder({
      customerEmail: email,
      customerName: latestOrder?.customerName,
      instagramUsername,
      planName: plan.name,
      planSlug: plan.slug,
      quantity: plan.quantity,
      price: plan.price,
      checkoutIdentity: checkoutCodeFromUrl(plan.checkoutLink) ?? undefined,
      niche: latestOrder?.niche,
      postLink,
      notes: undefined,
      utm: latestOrder?.utm,
    });

    logger.info({ orderId: result.order.id, email, planSlug: plan.slug, postLink, reused: result.reused }, "Upsell post pre-order created");
    res.json({
      ok: true,
      orderId: result.order.id,
      redirectUrl: checkoutUrlWithReference(
        plan.checkoutLink,
        result.order.id,
        typeof body.src === "string" ? body.src.slice(0, 200) : latestOrder?.utm?.src,
      ),
      reused: result.reused,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error({ err, email, planSlug }, "Failed to create upsell post pre-order");
    res.status(500).json({ error: msg });
  }
});

export default router;
