import { Router } from "express";
import {
  getActiveFunnel,
  setActiveFunnel,
  type ActiveFunnel,
} from "@workspace/db/active-funnel-store";

const router = Router();

router.get("/admin/active-funnel", async (req, res) => {
  try {
    const funnel = await getActiveFunnel();
    res.json({ funnel });
  } catch (err) {
    req.log.error({ err }, "Failed to get active funnel");
    res.status(500).json({ error: "Failed to load active funnel" });
  }
});

router.put("/admin/active-funnel", async (req, res) => {
  const adminPassword = process.env["ADMIN_PASSWORD"];
  if (adminPassword && req.headers["x-admin-password"] !== adminPassword) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const { funnel } = req.body as { funnel?: string };
  if (funnel !== "v1" && funnel !== "v2" && funnel !== "v3") {
    res.status(400).json({ error: "funnel must be v1, v2 or v3" });
    return;
  }
  try {
    await setActiveFunnel(funnel as ActiveFunnel);
    res.json({ ok: true, funnel });
  } catch (err) {
    req.log.error({ err }, "Failed to set active funnel");
    res.status(500).json({ error: "Failed to save active funnel" });
  }
});

export default router;
