import { Router, type IRouter } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";
import { pool } from "@workspace/db";

const router: IRouter = Router();

router.get("/healthz", async (_req, res) => {
  const data = HealthCheckResponse.parse({ status: "ok" });
  // Ping Postgres so monitoring catches DB outages, not just dead processes.
  // We surface the result alongside the existing zod-validated payload —
  // extra `database` field is intentionally outside the generated schema.
  let database: "connected" | "disconnected" = "disconnected";
  try {
    await pool.query("SELECT 1");
    database = "connected";
  } catch {
    /* fall through — disconnected */
  }
  if (database === "disconnected") {
    res.status(503).json({ ...data, status: "error", database });
    return;
  }
  res.json({ ...data, database });
});

export default router;
