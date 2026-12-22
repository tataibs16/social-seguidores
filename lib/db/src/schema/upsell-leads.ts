import { integer, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";

export const upsellLeadsTable = pgTable("upsell_leads", {
  id: varchar("id", { length: 64 }).primaryKey(),
  email: text("email").notNull(),
  instagramUsername: text("instagram_username").notNull(),
  /** 'up5' = likes follow-up sequence, 'up6' = views follow-up sequence */
  sequenceType: varchar("sequence_type", { length: 10 }).notNull(),
  sequenceStep: integer("sequence_step").notNull().default(0),
  sequenceLastSentAt: timestamp("sequence_last_sent_at", { withTimezone: true }),
  convertedAt: timestamp("converted_at", { withTimezone: true }),
  unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type UpsellLeadRow = typeof upsellLeadsTable.$inferSelect;
export type NewUpsellLeadRow = typeof upsellLeadsTable.$inferInsert;
