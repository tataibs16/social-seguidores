import { Router, type IRouter } from "express";
import healthRouter from "./health";
import instagramRouter from "./instagram";
import ordersRouter from "./orders";
import preordersRouter from "./preorders";
import adminOrdersRouter from "./admin-orders";
import eventsRouter from "./events";
import adminEmailRouter from "./admin-email";
import adminInboxRouter from "./admin-inbox";
import adminWebhookLogRouter from "./admin-webhook-log";
import adminHealthRouter from "./admin-health";
import adminPlanConfigRouter from "./admin-plan-config";
import webhookRouter from "./webhook";
import peakerrRouter from "./peakerr";
import upsellPostRouter from "./upsell-post";
import leadsRouter from "./leads";
import adminSequenceRouter from "./admin-sequence";
import activeFunnelRouter from "./active-funnel";
import unsubscribeRouter from "./unsubscribe";
import featuresRouter from "./features";
import adminAuthRouter from "./admin-auth";

const router: IRouter = Router();

// Convenience redirect — /admin → /v2/admin (the actual admin SPA route)
router.get("/admin", (_req, res) => { res.redirect(301, "/v2/admin"); });

router.use(healthRouter);
router.use(instagramRouter);
router.use(ordersRouter);
router.use(preordersRouter);
router.use(adminOrdersRouter);
router.use(eventsRouter);
router.use(adminEmailRouter);
router.use(adminInboxRouter);
router.use(adminWebhookLogRouter);
router.use(adminHealthRouter);
router.use(adminPlanConfigRouter);
router.use(webhookRouter);
router.use(peakerrRouter);
router.use(upsellPostRouter);
router.use(leadsRouter);
router.use(adminSequenceRouter);
router.use(activeFunnelRouter);
router.use(unsubscribeRouter);
router.use(featuresRouter);
router.use(adminAuthRouter);

export default router;
