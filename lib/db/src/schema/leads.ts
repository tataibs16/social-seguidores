import { integer, jsonb, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";

export const leadsTable = pgTable("leads", {
  id: varchar("id", { length: 64 }).primaryKey(),
  email: text("email").notNull(),
  instagramUsername: text("instagram_username").notNull(),
  planSlug: varchar("plan_slug", { length: 50 }),
  planName: text("plan_name"),
  convertedAt: timestamp("converted_at", { withTimezone: true }),
  recoveryEmailSentAt: timestamp("recovery_email_sent_at", { withTimezone: true }),
  /** Which step of the 30-day follow-up sequence was last sent (0 = none yet). */
  sequenceStep: integer("sequence_step").notNull().default(0),
  /** When the last sequence email was dispatched. */
  sequenceLastSentAt: timestamp("sequence_last_sent_at", { withTimezone: true }),
  /** Set when the lead opts out of the follow-up sequence. Null = active. */
  unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true }),
  utm: jsonb("utm").$type<Record<string, string>>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type LeadRow = typeof leadsTable.$inferSelect;
export type NewLeadRow = typeof leadsTable.$inferInsert;
