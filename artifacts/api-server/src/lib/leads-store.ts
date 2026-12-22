import { db, leadsTable, type LeadRow } from "@workspace/db";
import { and, asc, desc, gte, isNull, lte, lt, or, sql } from "drizzle-orm";

export interface Lead {
  id: string;
  email: string;
  instagramUsername: string;
  planSlug?: string;
  planName?: string;
  convertedAt?: string;
  recoveryEmailSentAt?: string;
  /** Which step of the 30-day follow-up sequence was last sent (0 = none yet). */
  sequenceStep: number;
  /** ISO timestamp of when the last sequence email was sent. */
  sequenceLastSentAt?: string;
  /** Set when the lead opted out of the follow-up sequence. Null = active. */
  unsubscribedAt?: string;
  utm?: Record<string, string>;
  createdAt: string;
}

function rowToLead(row: LeadRow): Lead {
  return {
    id: row.id,
    email: row.email,
    instagramUsername: row.instagramUsername,
    planSlug: row.planSlug ?? undefined,
    planName: row.planName ?? undefined,
    convertedAt: row.convertedAt?.toISOString(),
    recoveryEmailSentAt: row.recoveryEmailSentAt?.toISOString(),
    sequenceStep: row.sequenceStep,
    sequenceLastSentAt: row.sequenceLastSentAt?.toISOString(),
    unsubscribedAt: row.unsubscribedAt?.toISOString(),
    utm: (row.utm as Record<string, string>) ?? undefined,
    createdAt: row.createdAt.toISOString(),
  };
}

function generateLeadId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${Date.now()}_${rand}`;
}

export async function upsertLead(params: {
  email: string;
  instagramUsername: string;
  planSlug?: string;
  planName?: string;
  utm?: Record<string, string>;
}): Promise<Lead> {
  const normEmail = params.email.trim().toLowerCase();
  const normHandle = params.instagramUsername.trim().replace(/^@+/, "").toLowerCase();
  const windowMs = 30 * 60 * 1000;
  const windowStart = new Date(Date.now() - windowMs);

  const existing = await db
    .select()
    .from(leadsTable)
    .where(
      and(
        sql`LOWER(${leadsTable.email}) = ${normEmail}`,
        sql`LOWER(${leadsTable.instagramUsername}) = ${normHandle}`,
        sql`${leadsTable.planSlug} = ${params.planSlug ?? null}`,
        isNull(leadsTable.convertedAt),
        gte(leadsTable.createdAt, windowStart),
      ),
    )
    .limit(1);

  if (existing.length > 0) {
    return rowToLead(existing[0]);
  }

  // Before inserting, check if this email already has an in-progress sequence.
  // If so, inherit the step/timestamp so the new lead doesn't restart from 0.
  const advancedLead = await db
    .select({
      sequenceStep: leadsTable.sequenceStep,
      sequenceLastSentAt: leadsTable.sequenceLastSentAt,
    })
    .from(leadsTable)
    .where(
      and(
        sql`LOWER(${leadsTable.email}) = ${normEmail}`,
        isNull(leadsTable.convertedAt),
        sql`${leadsTable.sequenceStep} > 0`,
      ),
    )
    .orderBy(desc(leadsTable.sequenceStep))
    .limit(1);

  const inheritedStep = advancedLead[0]?.sequenceStep ?? 0;
  const inheritedLastSentAt = advancedLead[0]?.sequenceLastSentAt ?? null;

  const id = generateLeadId();
  const [row] = await db
    .insert(leadsTable)
    .values({
      id,
      email: normEmail,
      instagramUsername: normHandle,
      planSlug: params.planSlug,
      planName: params.planName,
      utm: params.utm,
      sequenceStep: inheritedStep,
      sequenceLastSentAt: inheritedLastSentAt ?? undefined,
    })
    .returning();

  return rowToLead(row);
}

export async function markLeadConverted(email: string, planSlug?: string): Promise<void> {
  const normEmail = email.trim().toLowerCase();
  const now = new Date();
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

  await db
    .update(leadsTable)
    .set({ convertedAt: now })
    .where(
      and(
        sql`LOWER(${leadsTable.email}) = ${normEmail}`,
        planSlug != null ? sql`${leadsTable.planSlug} = ${planSlug}` : isNull(leadsTable.planSlug),
        isNull(leadsTable.convertedAt),
        gte(leadsTable.createdAt, dayAgo),
      ),
    );
}

export async function findLeadsEligibleForRecovery(): Promise<Lead[]> {
  const olderThan = new Date(Date.now() - 15 * 60 * 1000);
  const newerThan = new Date(Date.now() - 72 * 60 * 60 * 1000);

  const rows = await db
    .select()
    .from(leadsTable)
    .where(
      and(
        isNull(leadsTable.convertedAt),
        isNull(leadsTable.recoveryEmailSentAt),
        isNull(leadsTable.unsubscribedAt),
        lte(leadsTable.createdAt, olderThan),
        gte(leadsTable.createdAt, newerThan),
      ),
    )
    .orderBy(desc(leadsTable.createdAt));

  return rows.map(rowToLead);
}

export async function unsubscribeLead(id: string): Promise<void> {
  await db
    .update(leadsTable)
    .set({ unsubscribedAt: new Date() })
    .where(sql`${leadsTable.id} = ${id}`);
}

export async function getLeadStatusByEmail(email: string): Promise<{ sequenceStep: number; unsubscribedAt: string | null } | null> {
  const rows = await db
    .select({ sequenceStep: leadsTable.sequenceStep, unsubscribedAt: leadsTable.unsubscribedAt })
    .from(leadsTable)
    .where(sql`lower(${leadsTable.email}) = lower(${email})`)
    .limit(1);
  if (!rows[0]) return null;
  return { sequenceStep: rows[0].sequenceStep, unsubscribedAt: rows[0].unsubscribedAt?.toISOString() ?? null };
}

export async function unsubscribeLeadByEmail(email: string): Promise<void> {
  await db
    .update(leadsTable)
    .set({ unsubscribedAt: new Date() })
    .where(sql`lower(${leadsTable.email}) = lower(${email})`);
}

export async function resubscribeLead(id: string): Promise<void> {
  await db
    .update(leadsTable)
    .set({ unsubscribedAt: null })
    .where(sql`${leadsTable.id} = ${id}`);
}

export async function markLeadRecoverySent(id: string): Promise<void> {
  await db
    .update(leadsTable)
    .set({ recoveryEmailSentAt: new Date() })
    .where(sql`${leadsTable.id} = ${id}`);
}

/**
 * Marks recovery email as sent for ALL unconverted leads matching this email
 * that haven't already been marked. Used by the orders-based cart recovery to
 * keep the leads table in sync so the 30-day sequence can start for V3 users.
 */
export async function markLeadRecoverySentByEmail(email: string): Promise<void> {
  const normEmail = email.trim().toLowerCase();
  await db
    .update(leadsTable)
    .set({ recoveryEmailSentAt: new Date() })
    .where(
      and(
        sql`LOWER(${leadsTable.email}) = ${normEmail}`,
        isNull(leadsTable.recoveryEmailSentAt),
        isNull(leadsTable.convertedAt),
      ),
    );
}

export async function findUnconvertedLeads(): Promise<Lead[]> {
  const newerThan = new Date(Date.now() - 72 * 60 * 60 * 1000);

  const rows = await db
    .select()
    .from(leadsTable)
    .where(
      and(
        isNull(leadsTable.convertedAt),
        gte(leadsTable.createdAt, newerThan),
      ),
    )
    .orderBy(desc(leadsTable.createdAt));

  return rows.map(rowToLead);
}

/**
 * Finds leads eligible to receive the next email in the 90-day follow-up
 * sequence. A lead is eligible when:
 *   - not yet converted
 *   - sequence_step < 90 (still has emails to receive)
 *   - got the initial recovery email (recovery_email_sent_at IS NOT NULL)
 *   - either: step=0 and initial email was sent >24h ago
 *   - or:     step>0 and last sequence email was sent >24h ago
 */
export async function findLeadsEligibleForSequence(): Promise<Lead[]> {
  const cutoff24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const rows = await db
    .select()
    .from(leadsTable)
    .where(
      and(
        isNull(leadsTable.convertedAt),
        isNull(leadsTable.unsubscribedAt),
        sql`${leadsTable.sequenceStep} < 90`,
        sql`${leadsTable.recoveryEmailSentAt} IS NOT NULL`,
        or(
          and(
            sql`${leadsTable.sequenceStep} = 0`,
            lte(leadsTable.recoveryEmailSentAt, cutoff24h),
          ),
          and(
            sql`${leadsTable.sequenceStep} > 0`,
            lte(leadsTable.sequenceLastSentAt, cutoff24h),
          ),
        ),
      ),
    )
    // Most-advanced step first, then most recent — so dedup always picks the
    // furthest-along record for each email, never regressing the sequence.
    .orderBy(desc(leadsTable.sequenceStep), desc(leadsTable.createdAt));

  // Deduplicate by email (case-insensitive): one lead per address
  const seen = new Set<string>();
  const deduped: typeof rows = [];
  for (const row of rows) {
    const key = row.email.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(row);
    }
  }

  return deduped.map(rowToLead);
}

/**
 * Finds ALL unconverted leads with sequence_step = 0 that are older than 24h.
 * Used by the admin backfill endpoint to retroactively start the sequence for
 * leads who never received any sequence email (regardless of recovery email).
 */
export async function findLeadsForBackfill(): Promise<Lead[]> {
  const cutoff24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const rows = await db
    .select()
    .from(leadsTable)
    .where(
      and(
        isNull(leadsTable.convertedAt),
        isNull(leadsTable.unsubscribedAt),
        sql`${leadsTable.sequenceStep} = 0`,
        lt(leadsTable.createdAt, cutoff24h),
      ),
    )
    // Most-advanced step first (safety net), then oldest first for backfill ordering
    .orderBy(desc(leadsTable.sequenceStep), asc(leadsTable.createdAt));

  // Deduplicate by email (case-insensitive): one lead per address.
  // Because we've already filtered for step=0, any email that has a more
  // advanced lead won't appear here — inherited step from upsertLead handles that.
  const seen = new Set<string>();
  const deduped: typeof rows = [];
  for (const row of rows) {
    const key = row.email.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(row);
    }
  }

  return deduped.map(rowToLead);
}

/**
 * Records that a sequence email was sent and advances the step counter.
 * Updates ALL unconverted lead records sharing the same email address so
 * that duplicate leads (multiple failed purchase attempts) are kept in sync
 * and never re-send an email the person already received.
 */
export async function updateLeadSequenceStep(id: string, step: number): Promise<void> {
  // Resolve the email for this lead ID
  const [row] = await db
    .select({ email: leadsTable.email })
    .from(leadsTable)
    .where(sql`${leadsTable.id} = ${id}`)
    .limit(1);

  if (!row) return;

  // Advance ALL unconverted leads with this email to the same step
  await db
    .update(leadsTable)
    .set({ sequenceStep: step, sequenceLastSentAt: new Date() })
    .where(
      and(
        sql`LOWER(${leadsTable.email}) = ${row.email.toLowerCase()}`,
        isNull(leadsTable.convertedAt),
      ),
    );
}
