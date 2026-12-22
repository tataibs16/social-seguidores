import {
  Router,
  type IRouter,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import {
  getPlanConfig,
  setPlanConfig,
  validatePlanConfig,
  type FrontType,
} from "@workspace/db/plan-config-store";

const router: IRouter = Router();
const FRONT_TYPES: readonly FrontType[] = ["normal", "niche", "likes", "views", "upsell02"];

function parseFrontType(value: unknown): FrontType {
  return typeof value === "string" && FRONT_TYPES.includes(value as FrontType)
    ? value as FrontType
    : "normal";
}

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

async function handleGetPlanConfig(req: Request, res: Response): Promise<void> {
  const frontType = parseFrontType(req.query.frontType);
  try {
    const plans = await getPlanConfig(frontType);
    res.json({ frontType, plans });
  } catch (err) {
    req.log.error({ err }, "Failed to get plan config");
    res.status(500).json({ error: "Failed to load plan config" });
  }
}

// GET /api/plan-config?frontType=normal|niche|likes|views|upsell02
// Public — used by upsell pages to filter plans based on purchased plan.
router.get("/plan-config", handleGetPlanConfig);

// GET /api/admin/plan-config?frontType=normal|niche|likes|views|upsell02
// Public — the live front needs to load plan config without credentials.
router.get("/admin/plan-config", handleGetPlanConfig);

// PUT /api/admin/plan-config
// Admin-only — saves plan config for a given frontType.
router.put("/admin/plan-config", requireAdmin, async (req, res) => {
  const { frontType, plans } = req.body as { frontType?: string; plans?: unknown };
  if (!FRONT_TYPES.includes(frontType as FrontType)) {
    res.status(400).json({ error: "frontType must be 'normal', 'niche', 'likes', 'views', or 'upsell02'" });
    return;
  }
  const validation = validatePlanConfig(frontType as FrontType, plans);
  if (!validation.ok) {
    res.status(400).json({ error: validation.error });
    return;
  }
  try {
    await setPlanConfig(frontType as FrontType, validation.plans);
    res.json({ ok: true, frontType, count: validation.plans.length });
  } catch (err) {
    req.log.error({ err }, "Failed to save plan config");
    res.status(500).json({ error: "Failed to save plan config" });
  }
});

export default router;
