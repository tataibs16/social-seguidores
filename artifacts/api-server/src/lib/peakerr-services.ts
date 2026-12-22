/**
 * Peakerr service chains — configurable via Admin UI, persisted in KV store.
 *
 * Chain semantics (up to 3 services, each tried twice before advancing):
 *   retries 0-1  → chain[0]
 *   retries 2-3  → chain[1]
 *   retries 4-5+ → chain[2]
 *
 * A value of 0 means "slot unused" — it is skipped when building the active chain.
 *
 * Three independent chains exist:
 *   - followers  (KV key: peakerr_service_chain)
 *   - likes      (KV key: peakerr_service_chain_likes)
 *   - views      (KV key: peakerr_service_chain_views)
 */
import { db, kvStoreTable } from "@workspace/db";
import { eq } from "drizzle-orm";

// ─── Helpers ────────────────────────────────────────────────────────────────

async function readChain(key: string): Promise<number[] | null> {
  const rows = await db
    .select({ value: kvStoreTable.value })
    .from(kvStoreTable)
    .where(eq(kvStoreTable.key, key))
    .limit(1);
  if (!rows[0]) return null;
  try {
    const parsed = JSON.parse(rows[0].value) as unknown;
    if (Array.isArray(parsed) && parsed.every((v) => typeof v === "number")) {
      const arr = parsed as number[];
      while (arr.length < 3) arr.push(0);
      return arr.slice(0, 3);
    }
  } catch {
    // fall through to null
  }
  return null;
}

async function writeChain(key: string, services: number[]): Promise<void> {
  const normalised = [0, 0, 0].map((_, i) => {
    const v = services[i];
    return typeof v === "number" && v > 0 ? Math.floor(v) : 0;
  });
  const value = JSON.stringify(normalised);
  await db
    .insert(kvStoreTable)
    .values({ key, value, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: kvStoreTable.key,
      set: { value, updatedAt: new Date() },
    });
}

function serviceForRetry(chain: number[], retries: number): number {
  const active = chain.filter((s) => s > 0);
  if (active.length === 0) return chain[0] ?? 0;
  const idx = Math.min(Math.floor(retries / 2), active.length - 1);
  return active[idx]!;
}

function hasNext(chain: number[], retries: number): boolean {
  const active = chain.filter((s) => s > 0);
  const currentIdx = Math.min(Math.floor(retries / 2), active.length - 1);
  return currentIdx < active.length - 1;
}

// ─── Followers chain ─────────────────────────────────────────────────────────

const FOLLOWERS_KV_KEY = "peakerr_service_chain";

function defaultFollowersChain(): number[] {
  return [
    Number(process.env.PEAKERR_SERVICE_PRIMARY ?? "30772"),
    Number(process.env.PEAKERR_SERVICE_FALLBACK ?? "22042"),
    0,
  ];
}

export async function getServiceChain(): Promise<number[]> {
  return (await readChain(FOLLOWERS_KV_KEY)) ?? defaultFollowersChain();
}

export async function setServiceChain(services: number[]): Promise<void> {
  await writeChain(FOLLOWERS_KV_KEY, services);
}

export async function getServiceForRetry(retries: number): Promise<number> {
  const chain = await getServiceChain();
  return serviceForRetry(chain, retries);
}

export async function hasNextService(retries: number): Promise<boolean> {
  const chain = await getServiceChain();
  return hasNext(chain, retries);
}

// ─── Likes chain ─────────────────────────────────────────────────────────────

const LIKES_KV_KEY = "peakerr_service_chain_likes";

function defaultLikesChain(): number[] {
  return [30295, 29166, 31316];
}

export async function getLikesServiceChain(): Promise<number[]> {
  return (await readChain(LIKES_KV_KEY)) ?? defaultLikesChain();
}

export async function setLikesServiceChain(services: number[]): Promise<void> {
  await writeChain(LIKES_KV_KEY, services);
}

export async function getLikesServiceForRetry(retries: number): Promise<number> {
  const chain = await getLikesServiceChain();
  return serviceForRetry(chain, retries);
}

export async function hasNextLikesService(retries: number): Promise<boolean> {
  const chain = await getLikesServiceChain();
  return hasNext(chain, retries);
}

// ─── Views chain ─────────────────────────────────────────────────────────────

const VIEWS_KV_KEY = "peakerr_service_chain_views";

function defaultViewsChain(): number[] {
  return [15420, 15460, 19006];
}

export async function getViewsServiceChain(): Promise<number[]> {
  return (await readChain(VIEWS_KV_KEY)) ?? defaultViewsChain();
}

export async function setViewsServiceChain(services: number[]): Promise<void> {
  await writeChain(VIEWS_KV_KEY, services);
}

export async function getViewsServiceForRetry(retries: number): Promise<number> {
  const chain = await getViewsServiceChain();
  return serviceForRetry(chain, retries);
}

export async function hasNextViewsService(retries: number): Promise<boolean> {
  const chain = await getViewsServiceChain();
  return hasNext(chain, retries);
}
