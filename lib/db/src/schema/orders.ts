import { sql } from "drizzle-orm";
import {
  pgTable,
  pgEnum,
  varchar,
  text,
  integer,
  numeric,
  jsonb,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const orderStatusEnum = pgEnum("order_status", [
  "awaiting_payment",
  "pending",
  "submitted",
  "in_progress",
  "completed",
  "partial",
  "cancelled",
]);

export const ordersTable = pgTable(
  "orders",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    customerName: text("customer_name"),
    customerEmail: text("customer_email").notNull(),
    instagramUsername: text("instagram_username").notNull(),
    planName: text("plan_name").notNull(),
    planSlug: varchar("plan_slug", { length: 50 }),
    quantity: integer("quantity").notNull(),
    price: numeric("price", { precision: 10, scale: 2 }),
    /**
     * Normalized checkout code captured when the pre-order is created.
     * This binds the awaiting order to the exact provider offer that was shown.
     */
    checkoutIdentity: varchar("checkout_identity", { length: 255 }),
    niche: text("niche"),
    notes: text("notes"),
    /** For likes/views orders: the Instagram post URL to deliver to. */
    postLink: text("post_link"),
    status: orderStatusEnum("status").notNull().default("awaiting_payment"),
    checkoutAttempts: integer("checkout_attempts").notNull().default(1),
    utm: jsonb("utm").$type<Record<string, string>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Peakerr fulfilment fields
    peakerrOrderId: text("peakerr_order_id"),
    peakerrServiceId: integer("peakerr_service_id"),
    peakerrStatus: text("peakerr_status"),
    peakerrCharge: numeric("peakerr_charge", { precision: 10, scale: 4 }),
    peakerrDispatchAt: timestamp("peakerr_dispatch_at", { withTimezone: true }),
    peakerrRetries: integer("peakerr_retries").default(0),
    peakerrDispatchedQty: integer("peakerr_dispatched_qty").default(0),
    /**
     * Cumulative qty actually delivered across all partial-delivery cycles.
     * Incremented each time Peakerr returns "Partial" and we record the
     * delivered portion. Used by dispatchOrder to compute remaining qty
     * accurately across retries, preventing over-delivery.
     */
    peakerrDeliveredQty: integer("peakerr_delivered_qty").notNull().default(0),
    peakerrNextChunkAt: timestamp("peakerr_next_chunk_at", { withTimezone: true }),
    // Perfect Pay / CenterPag webhook fields
    perfectpayOrderId: text("perfectpay_order_id"),
    perfectpayProductName: text("perfectpay_product_name"),
  },
  (table) => [
    index("orders_email_idx").on(table.customerEmail),
    index("orders_username_idx").on(table.instagramUsername),
    index("orders_status_idx").on(table.status),
    index("orders_created_at_idx").on(table.createdAt),
    index("orders_peakerr_dispatch_idx").on(table.peakerrDispatchAt),
    index("orders_peakerr_order_id_idx").on(table.peakerrOrderId),
    index("orders_dup_check_idx").on(
      sql`LOWER(${table.customerEmail})`,
      sql`REGEXP_REPLACE(LOWER(${table.instagramUsername}), '^@+', '')`,
      table.planSlug,
      table.status,
    ),
    uniqueIndex("orders_perfectpay_order_id_unique_idx")
      .on(table.perfectpayOrderId)
      .where(sql`${table.perfectpayOrderId} IS NOT NULL`),
  ],
);

export type OrderRow = typeof ordersTable.$inferSelect;
export type NewOrderRow = typeof ordersTable.$inferInsert;
