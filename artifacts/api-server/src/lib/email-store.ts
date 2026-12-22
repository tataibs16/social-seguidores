import { randomUUID } from "node:crypto";
import { db, emailsLogTable, type EmailLogRow } from "@workspace/db";
import { and, desc, eq } from "drizzle-orm";

export type EmailTemplateId =
  | "order_processing"
  | "delay_notice"
  | "order_delivered"
  | "need_username"
  | "custom"
  | "auto_received"
  | "auto_processing"
  | "auto_delivered"
  | "auto_needs_post_link";

export interface EmailLogEntry {
  id: string;
  orderId: string;
  customerEmail: string;
  subject: string;
  htmlBody: string;
  templateId?: EmailTemplateId | string;
  source: "manual" | "auto";
  sentAt: string;
  status: "sent" | "failed";
  errorMessage?: string;
}

function rowToEntry(row: EmailLogRow): EmailLogEntry {
  return {
    id: row.id,
    orderId: row.orderId,
    customerEmail: row.customerEmail,
    subject: row.subject,
    htmlBody: row.htmlBody,
    templateId: row.templateId ?? undefined,
    source: row.source,
    sentAt: row.sentAt.toISOString(),
    status: row.status,
    errorMessage: row.errorMessage ?? undefined,
  };
}

export async function appendEmailLog(
  entry: Omit<EmailLogEntry, "id" | "sentAt"> & {
    id?: string;
    sentAt?: string;
  },
): Promise<EmailLogEntry> {
  const inserted = await db
    .insert(emailsLogTable)
    .values({
      id: entry.id ?? `email_${randomUUID()}`,
      orderId: entry.orderId,
      customerEmail: entry.customerEmail,
      subject: entry.subject,
      htmlBody: entry.htmlBody,
      templateId: entry.templateId,
      source: entry.source,
      status: entry.status,
      errorMessage: entry.errorMessage,
      sentAt: entry.sentAt ? new Date(entry.sentAt) : new Date(),
    })
    .returning();
  return rowToEntry(inserted[0]);
}

/**
 * Reserve an automatic-email slot before delivery. The deterministic primary
 * key makes the reservation safe across concurrent API workers, preventing two
 * completion syncs from sending the same customer email twice.
 */
export async function claimAutoEmail(
  entry: Omit<EmailLogEntry, "id" | "sentAt" | "status" | "errorMessage">,
): Promise<boolean> {
  const id = `auto:${entry.orderId}:${entry.templateId ?? "custom"}`;
  const inserted = await db
    .insert(emailsLogTable)
    .values({
      id,
      orderId: entry.orderId,
      customerEmail: entry.customerEmail,
      subject: entry.subject,
      htmlBody: entry.htmlBody,
      templateId: entry.templateId,
      source: "auto",
      // A claim is deliberately recorded as sent before the provider call.
      // If a worker dies after handing the message to the provider, a retry
      // must not send a second customer email. A provider failure changes this
      // record to failed below.
      status: "sent",
      errorMessage: "Delivery attempt in progress",
    })
    .onConflictDoNothing()
    .returning({ id: emailsLogTable.id });
  return inserted.length > 0;
}

export async function finalizeAutoEmail(
  orderId: string,
  templateId: EmailTemplateId | string,
  result: { success: boolean; error?: string },
): Promise<void> {
  const id = `auto:${orderId}:${templateId}`;
  await db
    .update(emailsLogTable)
    .set({
      status: result.success ? "sent" : "failed",
      errorMessage: result.error ?? null,
      sentAt: new Date(),
    })
    .where(eq(emailsLogTable.id, id));
}

export async function getEmailsByOrderId(
  orderId: string,
): Promise<EmailLogEntry[]> {
  const rows = await db
    .select()
    .from(emailsLogTable)
    .where(eq(emailsLogTable.orderId, orderId))
    .orderBy(desc(emailsLogTable.sentAt));
  return rows.map(rowToEntry);
}

export async function getEmailLogById(
  id: string,
): Promise<EmailLogEntry | null> {
  const rows = await db
    .select()
    .from(emailsLogTable)
    .where(eq(emailsLogTable.id, id))
    .limit(1);
  return rows.length > 0 ? rowToEntry(rows[0]) : null;
}

export async function getAllEmails(): Promise<EmailLogEntry[]> {
  const rows = await db
    .select()
    .from(emailsLogTable)
    .orderBy(desc(emailsLogTable.sentAt));
  return rows.map(rowToEntry);
}

/**
 * Returns true if a specific auto-template email was already successfully
 * sent for this order. Used to prevent duplicate sends on dispatch retries.
 */
export async function hasAutoEmailBeenSent(
  orderId: string,
  templateId: EmailTemplateId,
): Promise<boolean> {
  const rows = await db
    .select({ id: emailsLogTable.id })
    .from(emailsLogTable)
    .where(
      and(
        eq(emailsLogTable.orderId, orderId),
        eq(emailsLogTable.templateId, templateId),
        eq(emailsLogTable.status, "sent"),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/**
 * Returns true if a cart_recovery email was already successfully sent for
 * this order. Used by the cart recovery scheduler to skip re-sending.
 */
export async function hasCartRecoveryEmailBeenSent(orderId: string): Promise<boolean> {
  const rows = await db
    .select({ id: emailsLogTable.id })
    .from(emailsLogTable)
    .where(
      and(
        eq(emailsLogTable.orderId, orderId),
        eq(emailsLogTable.templateId, "cart_recovery"),
        eq(emailsLogTable.status, "sent"),
      ),
    )
    .limit(1);
  return rows.length > 0;
}
