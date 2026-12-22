import { db, upsellLeadsTable, type UpsellLeadRow } from "@workspace/db";
import { and, asc, desc, isNull, lte, or, sql } from "drizzle-orm";

export type UpsellSequenceType = "up5" | "up6";

export interface UpsellLead {
  id: string;
  email: string;
  instagramUsername: string;
  sequenceType: UpsellSequenceType;
  sequenceStep: number;
  sequenceLastSentAt?: string;
  convertedAt?: string;
  unsubscribedAt?: string;
  createdAt: string;
}

function rowToLead(row: UpsellLeadRow): UpsellLead {
  return {
    id: row.id,
    email: row.email,
    instagramUsername: row.instagramUsername,
    sequenceType: row.sequenceType as UpsellSequenceType,
    sequenceStep: row.sequenceStep,
    sequenceLastSentAt: row.sequenceLastSentAt?.toISOString(),
    convertedAt: row.convertedAt?.toISOString(),
    unsubscribedAt: row.unsubscribedAt?.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

function generateId(): string {
  return `usl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Creates an upsell lead if one doesn't already exist for this email+sequenceType.
 * Idempotent — safe to call multiple times.
 */
export async function upsertUpsellLead(
  email: string,
  instagramUsername: string,
  sequenceType: UpsellSequenceType,
): Promise<UpsellLead | null> {
  const normEmail = email.trim().toLowerCase();
  const normHandle = instagramUsername.trim().replace(/^@+/, "").toLowerCase();

  // Check if a lead already exists (converted or active)
  const existing = await db
    .select()
    .from(upsellLeadsTable)
    .where(
      and(
        sql`LOWER(${upsellLeadsTable.email}) = ${normEmail}`,
        sql`${upsellLeadsTable.sequenceType} = ${sequenceType}`,
      ),
    )
    .orderBy(desc(upsellLeadsTable.createdAt))
    .limit(1);

  if (existing.length > 0) {
    // Already has a lead for this sequence — don't create another
    return rowToLead(existing[0]);
  }

  const id = generateId();
  const [row] = await db
    .insert(upsellLeadsTable)
    .values({
      id,
      email: normEmail,
      instagramUsername: normHandle,
      sequenceType,
      sequenceStep: 0,
    })
    .returning();

  return rowToLead(row);
}

/**
 * Marks all active upsell leads for this email+sequenceType as converted.
 */
export async function markUpsellConverted(
  email: string,
  sequenceType: UpsellSequenceType,
): Promise<void> {
  const normEmail = email.trim().toLowerCase();
  await db
    .update(upsellLeadsTable)
    .set({ convertedAt: new Date() })
    .where(
      and(
        sql`LOWER(${upsellLeadsTable.email}) = ${normEmail}`,
        sql`${upsellLeadsTable.sequenceType} = ${sequenceType}`,
        isNull(upsellLeadsTable.convertedAt),
      ),
    );
}

/**
 * Marks all upsell leads for this email as unsubscribed (refund / opt-out).
 */
export async function unsubscribeUpsellByEmail(email: string): Promise<void> {
  const normEmail = email.trim().toLowerCase();
  await db
    .update(upsellLeadsTable)
    .set({ unsubscribedAt: new Date() })
    .where(
      and(
        sql`LOWER(${upsellLeadsTable.email}) = ${normEmail}`,
        isNull(upsellLeadsTable.unsubscribedAt),
      ),
    );
}

/**
 * Finds upsell leads eligible for the next sequence step.
 *
 * Eligibility rules:
 *   - not converted, not unsubscribed
 *   - step < 60
 *   - step = 0 AND created_at is >20min ago (grace period before first email)
 *   - step > 0 AND sequence_last_sent_at is >24h ago
 */
export async function findUpsellLeadsEligibleForSequence(
  sequenceType: UpsellSequenceType,
): Promise<UpsellLead[]> {
  const cutoff20min = new Date(Date.now() - 20 * 60 * 1000);
  const cutoff24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const rows = await db
    .select()
    .from(upsellLeadsTable)
    .where(
      and(
        isNull(upsellLeadsTable.convertedAt),
        isNull(upsellLeadsTable.unsubscribedAt),
        sql`${upsellLeadsTable.sequenceType} = ${sequenceType}`,
        sql`${upsellLeadsTable.sequenceStep} < 60`,
        or(
          and(
            sql`${upsellLeadsTable.sequenceStep} = 0`,
            lte(upsellLeadsTable.createdAt, cutoff20min),
          ),
          and(
            sql`${upsellLeadsTable.sequenceStep} > 0`,
            lte(upsellLeadsTable.sequenceLastSentAt, cutoff24h),
          ),
        ),
      ),
    )
    .orderBy(desc(upsellLeadsTable.sequenceStep), asc(upsellLeadsTable.createdAt));

  // Deduplicate by email — one lead per address per sequence type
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
 * Advances the sequence step for this lead (and syncs all leads for same email+type).
 */
export async function updateUpsellSequenceStep(
  id: string,
  step: number,
): Promise<void> {
  const [row] = await db
    .select({ email: upsellLeadsTable.email, sequenceType: upsellLeadsTable.sequenceType })
    .from(upsellLeadsTable)
    .where(sql`${upsellLeadsTable.id} = ${id}`)
    .limit(1);

  if (!row) return;

  await db
    .update(upsellLeadsTable)
    .set({ sequenceStep: step, sequenceLastSentAt: new Date() })
    .where(
      and(
        sql`LOWER(${upsellLeadsTable.email}) = ${row.email.toLowerCase()}`,
        sql`${upsellLeadsTable.sequenceType} = ${row.sequenceType}`,
        isNull(upsellLeadsTable.convertedAt),
      ),
    );
}

/**
 * Returns existing upsell lead for email+sequenceType, or null.
 */
export async function getUpsellLeadByEmail(
  email: string,
  sequenceType: UpsellSequenceType,
): Promise<UpsellLead | null> {
  const normEmail = email.trim().toLowerCase();
  const rows = await db
    .select()
    .from(upsellLeadsTable)
    .where(
      and(
        sql`LOWER(${upsellLeadsTable.email}) = ${normEmail}`,
        sql`${upsellLeadsTable.sequenceType} = ${sequenceType}`,
      ),
    )
    .limit(1);

  return rows[0] ? rowToLead(rows[0]) : null;
}
