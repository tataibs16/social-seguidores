import { db, eventsTable, type EventRow } from "@workspace/db";
import { desc, gte, sql } from "drizzle-orm";

export interface TrackEvent {
  id: string;
  sessionId: string;
  timestamp: string; // ISO
  eventType: string;
  route: string;
  properties: Record<string, unknown>;
  utm?: Record<string, string | undefined>;
}

function rowToEvent(row: EventRow): TrackEvent {
  return {
    id: row.id,
    sessionId: row.sessionId ?? "",
    timestamp: row.timestamp.toISOString(),
    eventType: row.eventType,
    route: row.route ?? "",
    properties: row.properties ?? {},
    utm: row.utm ?? undefined,
  };
}

export async function appendEvent(event: TrackEvent): Promise<void> {
  await db.insert(eventsTable).values({
    id: event.id,
    sessionId: event.sessionId,
    eventType: event.eventType,
    route: event.route,
    properties: event.properties ?? {},
    utm: event.utm,
    timestamp: new Date(event.timestamp),
  });
}

/**
 * Read events from the last `days` days, newest first.
 */
export async function readEventsFromDays(days = 30): Promise<TrackEvent[]> {
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const rows = await db
    .select()
    .from(eventsTable)
    .where(gte(eventsTable.timestamp, cutoff))
    .orderBy(desc(eventsTable.timestamp));
  return rows.map(rowToEvent);
}

/**
 * Read events between two timestamps, newest first.
 */
export async function readEventsBetween(from: Date, to: Date): Promise<TrackEvent[]> {
  const { and, lte } = await import("drizzle-orm");
  const rows = await db
    .select()
    .from(eventsTable)
    .where(and(gte(eventsTable.timestamp, from), lte(eventsTable.timestamp, to)))
    .orderBy(desc(eventsTable.timestamp));
  return rows.map(rowToEvent);
}

// Re-exported for callers that want a raw count without pulling all rows.
export async function countEvents(): Promise<number> {
  const r = await db
    .select({ n: sql<number>`COUNT(*)::int` })
    .from(eventsTable);
  return r[0]?.n ?? 0;
}
