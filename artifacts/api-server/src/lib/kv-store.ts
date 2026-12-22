import { randomUUID } from "crypto";
import { db, kvStoreTable } from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";

export async function kvGet(key: string): Promise<string | null> {
  const rows = await db
    .select({ value: kvStoreTable.value })
    .from(kvStoreTable)
    .where(eq(kvStoreTable.key, key))
    .limit(1);
  return rows[0]?.value ?? null;
}

export async function kvSet(key: string, value: string): Promise<void> {
  await db
    .insert(kvStoreTable)
    .values({ key, value })
    .onConflictDoUpdate({
      target: kvStoreTable.key,
      set: { value, updatedAt: sql`NOW()` },
    });
}

/**
 * Try to acquire a cross-process lock backed by kv_store.
 * Returns an ownership token (UUID) on success — caller MUST pass it to
 * `releaseLock` so we only delete the row if we still own it. Returns
 * null if another holder still owns the lock within the TTL.
 *
 * Atomic: a single INSERT ... ON CONFLICT DO UPDATE with a WHERE clause
 * on the existing row's `updated_at`. The RETURNING clause only emits
 * a row when our INSERT/UPDATE actually wrote, so its presence is the
 * acquire signal.
 */
export async function tryAcquireLock(
  key: string,
  ttlSeconds: number,
): Promise<string | null> {
  const token = randomUUID();
  const result = await db.execute(sql`
    INSERT INTO kv_store (key, value, updated_at)
    VALUES (${key}, ${token}, NOW())
    ON CONFLICT (key) DO UPDATE
      SET value = ${token}, updated_at = NOW()
      WHERE kv_store.updated_at < NOW() - make_interval(secs => ${ttlSeconds})
    RETURNING key
  `);
  const rows = (result as unknown as { rows?: unknown[] }).rows ?? (result as unknown as unknown[]);
  return Array.isArray(rows) && rows.length > 0 ? token : null;
}

/**
 * Release a lock only if we still own it (token matches). Prevents a
 * stale holder whose TTL expired from deleting a newer holder's lock.
 */
export async function releaseLock(key: string, token: string): Promise<void> {
  await db
    .delete(kvStoreTable)
    .where(and(eq(kvStoreTable.key, key), eq(kvStoreTable.value, token)));
}
