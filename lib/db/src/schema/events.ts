import {
  pgTable,
  varchar,
  text,
  jsonb,
  timestamp,
  index,
} from "drizzle-orm/pg-core";

export const eventsTable = pgTable(
  "events",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    sessionId: varchar("session_id", { length: 80 }),
    eventType: varchar("event_type", { length: 80 }).notNull(),
    route: text("route"),
    properties: jsonb("properties")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    utm: jsonb("utm").$type<Record<string, string | undefined>>(),
    timestamp: timestamp("timestamp", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("events_session_idx").on(table.sessionId),
    index("events_event_type_idx").on(table.eventType),
    index("events_timestamp_idx").on(table.timestamp),
  ],
);

export type EventRow = typeof eventsTable.$inferSelect;
export type NewEventRow = typeof eventsTable.$inferInsert;
