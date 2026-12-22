import { Router, type IRouter } from "express";
import { randomUUID } from "node:crypto";
import { appendEvent, readEventsFromDays, readEventsBetween } from "../lib/events-store";
import { db, ordersTable } from "@workspace/db";
import { and, gte, lte, notInArray, sql } from "drizzle-orm";

const router: IRouter = Router();

// POST /api/track — dispara evento
router.post("/track", async (req, res) => {
  try {
    const { sessionId, eventType, route, properties, utm } = (req.body ?? {}) as {
      sessionId?: unknown;
      eventType?: unknown;
      route?: unknown;
      properties?: unknown;
      utm?: unknown;
    };

    if (!sessionId || !eventType) {
      res.status(400).json({ error: "sessionId and eventType required" });
      return;
    }

    await appendEvent({
      id: randomUUID(),
      sessionId: String(sessionId).slice(0, 80),
      timestamp: new Date().toISOString(),
      eventType: String(eventType).slice(0, 80),
      route: String(route ?? "").slice(0, 200),
      properties:
        properties && typeof properties === "object"
          ? (properties as Record<string, unknown>)
          : {},
      utm:
        utm && typeof utm === "object"
          ? (utm as Record<string, string | undefined>)
          : undefined,
    });

    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Failed to append event");
    res.status(500).json({ error: "Failed to append event" });
  }
});

// GET /api/track/events — leitura pra dashboard (últimos N dias, default 30)
// Protegido por header x-admin-password (server-side, comparado com ADMIN_PASSWORD).
router.get("/track/events", async (req, res) => {
  try {
    const expected = process.env.ADMIN_PASSWORD;
    if (!expected) {
      res.status(503).json({ error: "ADMIN_PASSWORD not configured on server" });
      return;
    }
    const provided = req.header("x-admin-password");
    if (!provided || provided !== expected) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const fromRaw = req.query.from as string | undefined;
    const toRaw = req.query.to as string | undefined;

    let events;
    if (fromRaw && toRaw) {
      const from = new Date(fromRaw);
      const to = new Date(toRaw);
      if (isNaN(from.getTime()) || isNaN(to.getTime())) {
        res.status(400).json({ error: "Invalid from/to date" });
        return;
      }
      events = await readEventsBetween(from, to);
    } else {
      const daysRaw = Number(req.query.days);
      const days = Number.isFinite(daysRaw) && daysRaw > 0 ? Math.min(daysRaw, 90) : 30;
      events = await readEventsFromDays(days);
    }
    res.json({ events, count: events.length });
  } catch (err) {
    req.log.error({ err }, "Failed to read events");
    res.status(500).json({ error: "Failed to read events" });
  }
});

// GET /api/track/funnel-sales — conta orders confirmadas por front (v1/v2)
// Protegido por x-admin-password.
router.get("/track/funnel-sales", async (req, res) => {
  try {
    const expected = process.env.ADMIN_PASSWORD;
    if (!expected) { res.status(503).json({ error: "ADMIN_PASSWORD not configured" }); return; }
    const provided = req.header("x-admin-password");
    if (!provided || provided !== expected) { res.status(401).json({ error: "Unauthorized" }); return; }

    const fromRaw = req.query.from as string | undefined;
    const toRaw = req.query.to as string | undefined;
    const from = fromRaw ? new Date(fromRaw) : new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    const to = toRaw ? new Date(toRaw) : new Date();

    if (isNaN(from.getTime()) || isNaN(to.getTime())) {
      res.status(400).json({ error: "Invalid from/to date" }); return;
    }

    const rows = await db
      .select({
        front: sql<string | null>`utm->>'front'`,
        count: sql<number>`COUNT(*)::int`,
      })
      .from(ordersTable)
      .where(
        and(
          notInArray(ordersTable.status, ["awaiting_payment", "cancelled"] as const),
          gte(ordersTable.createdAt, from),
          lte(ordersTable.createdAt, to),
        )
      )
      .groupBy(sql`utm->>'front'`);

    let v1 = 0;
    let v2 = 0;
    for (const row of rows) {
      if (row.front === "v2") v2 += row.count;
      else v1 += row.count;
    }

    res.json({ v1, v2 });
  } catch (err) {
    req.log.error({ err }, "Failed to count funnel sales");
    res.status(500).json({ error: "Failed to count funnel sales" });
  }
});

export default router;
