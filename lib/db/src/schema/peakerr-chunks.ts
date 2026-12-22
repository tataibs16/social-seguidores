import {
  pgTable,
  uuid,
  varchar,
  integer,
  text,
  numeric,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { ordersTable } from "./orders";

export const peakerrChunksTable = pgTable(
  "peakerr_chunks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: varchar("order_id", { length: 64 })
      .notNull()
      .references(() => ordersTable.id, { onDelete: "cascade" }),
    /** The numeric order ID returned by the Peakerr API. */
    peakerrOrderId: integer("peakerr_order_id").notNull(),
    serviceId: integer("service_id").notNull(),
    quantity: integer("quantity").notNull(),
    /** Peakerr status string: Pending | In progress | Completed | Cancelled | Partial */
    status: text("status").notNull().default("Pending"),
    charge: numeric("charge", { precision: 10, scale: 4 }),
    /** Retry cycle this chunk belongs to (1 = first dispatch, 2 = first retry, …) */
    attempt: integer("attempt").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("peakerr_chunks_peakerr_order_id_idx").on(table.peakerrOrderId),
    index("peakerr_chunks_order_id_idx").on(table.orderId),
  ],
);

export type PeakerrChunkRow = typeof peakerrChunksTable.$inferSelect;
