import { randomUUID } from "crypto";
import { db } from "@workspace/db";
import { emailRepliesTable } from "@workspace/db";
import { eq, desc, sql } from "drizzle-orm";

export interface ReplyPayload {
  messageId: string;
  fromEmail: string;
  fromName?: string;
  subject: string;
  textBody?: string;
  receivedAt: Date;
  orderId?: string;
}

/** Insert a reply. Silently ignores duplicates (same messageId). */
export async function saveReply(payload: ReplyPayload): Promise<void> {
  await db
    .insert(emailRepliesTable)
    .values({
      id: randomUUID(),
      messageId: payload.messageId,
      fromEmail: payload.fromEmail.toLowerCase(),
      fromName: payload.fromName ?? null,
      subject: payload.subject,
      textBody: payload.textBody ?? null,
      receivedAt: payload.receivedAt,
      orderId: payload.orderId ?? null,
      isRead: false,
    })
    .onConflictDoNothing();
}

/** Returns true if this messageId is already stored. */
export async function replyExists(messageId: string): Promise<boolean> {
  const rows = await db
    .select({ id: emailRepliesTable.id })
    .from(emailRepliesTable)
    .where(eq(emailRepliesTable.messageId, messageId))
    .limit(1);
  return rows.length > 0;
}

export interface ReplyRow {
  id: string;
  messageId: string;
  fromEmail: string;
  fromName: string | null;
  subject: string;
  textBody: string | null;
  receivedAt: string;
  orderId: string | null;
  isRead: boolean;
}

function toReplyRow(r: typeof emailRepliesTable.$inferSelect): ReplyRow {
  return {
    id: r.id,
    messageId: r.messageId,
    fromEmail: r.fromEmail,
    fromName: r.fromName ?? null,
    subject: r.subject,
    textBody: r.textBody ?? null,
    receivedAt: r.receivedAt.toISOString(),
    orderId: r.orderId ?? null,
    isRead: r.isRead,
  };
}

/** All replies, newest first. */
export async function getAllReplies(limit = 100, offset = 0): Promise<ReplyRow[]> {
  const rows = await db
    .select()
    .from(emailRepliesTable)
    .orderBy(desc(emailRepliesTable.receivedAt))
    .limit(limit)
    .offset(offset);
  return rows.map(toReplyRow);
}

/** Replies for a specific order. */
export async function getRepliesByOrder(orderId: string): Promise<ReplyRow[]> {
  const rows = await db
    .select()
    .from(emailRepliesTable)
    .where(eq(emailRepliesTable.orderId, orderId))
    .orderBy(desc(emailRepliesTable.receivedAt));
  return rows.map(toReplyRow);
}

/** Replies for a specific customer email (across all orders). */
export async function getRepliesByEmail(email: string): Promise<ReplyRow[]> {
  const rows = await db
    .select()
    .from(emailRepliesTable)
    .where(eq(emailRepliesTable.fromEmail, email.toLowerCase()))
    .orderBy(desc(emailRepliesTable.receivedAt));
  return rows.map(toReplyRow);
}

/** Count of unread replies. */
export async function countUnreadReplies(): Promise<number> {
  const result = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(emailRepliesTable)
    .where(eq(emailRepliesTable.isRead, false));
  return result[0]?.count ?? 0;
}

/** Mark one reply as read. */
export async function markReplyRead(id: string): Promise<void> {
  await db
    .update(emailRepliesTable)
    .set({ isRead: true })
    .where(eq(emailRepliesTable.id, id));
}

/** Mark all replies as read. */
export async function markAllRepliesRead(): Promise<void> {
  await db
    .update(emailRepliesTable)
    .set({ isRead: true })
    .where(eq(emailRepliesTable.isRead, false));
}
