import {
  pgTable,
  pgEnum,
  varchar,
  text,
  timestamp,
  boolean,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { ordersTable } from "./orders";

export const emailSourceEnum = pgEnum("email_source", ["manual", "auto"]);
export const emailStatusEnum = pgEnum("email_status", ["sent", "failed"]);

export const emailsLogTable = pgTable(
  "emails_log",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    orderId: varchar("order_id", { length: 64 })
      .notNull()
      .references(() => ordersTable.id, { onDelete: "cascade" }),
    customerEmail: text("customer_email").notNull(),
    subject: text("subject").notNull(),
    htmlBody: text("html_body").notNull(),
    templateId: varchar("template_id", { length: 50 }),
    source: emailSourceEnum("source").notNull(),
    status: emailStatusEnum("status").notNull(),
    errorMessage: text("error_message"),
    sentAt: timestamp("sent_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("emails_log_order_id_idx").on(table.orderId),
    index("emails_log_sent_at_idx").on(table.sentAt),
  ],
);

export type EmailLogRow = typeof emailsLogTable.$inferSelect;
export type NewEmailLogRow = typeof emailsLogTable.$inferInsert;

// ---------------------------------------------------------------------------
// Customer reply inbox — inbound emails from customers replying to our emails
// ---------------------------------------------------------------------------
export const emailRepliesTable = pgTable(
  "email_replies",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    /** RFC Message-ID header — unique per email, used to prevent duplicates. */
    messageId: text("message_id").notNull(),
    fromEmail: text("from_email").notNull(),
    fromName: text("from_name"),
    subject: text("subject").notNull(),
    textBody: text("text_body"),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
    /** Best-matching order for this reply (matched by sender email). */
    orderId: varchar("order_id", { length: 64 }),
    isRead: boolean("is_read").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("email_replies_message_id_idx").on(table.messageId),
    index("email_replies_from_email_idx").on(table.fromEmail),
    index("email_replies_received_at_idx").on(table.receivedAt),
    index("email_replies_order_id_idx").on(table.orderId),
  ],
);

export type EmailReplyRow = typeof emailRepliesTable.$inferSelect;
export type NewEmailReplyRow = typeof emailRepliesTable.$inferInsert;
