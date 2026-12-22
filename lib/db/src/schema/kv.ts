import { pgTable, varchar, text, timestamp } from "drizzle-orm/pg-core";

export const kvStoreTable = pgTable("kv_store", {
  key: varchar("key", { length: 128 }).primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
