import { db } from "./index";
import { kvStoreTable } from "./schema/kv";
import { eq } from "drizzle-orm";

export type ActiveFunnel = "v1" | "v2" | "v3";

const KV_KEY = "active_funnel";

export async function getActiveFunnel(): Promise<ActiveFunnel> {
  const rows = await db
    .select()
    .from(kvStoreTable)
    .where(eq(kvStoreTable.key, KV_KEY))
    .limit(1);
  const val = rows[0]?.value;
  if (val === "v1" || val === "v2" || val === "v3") return val;
  return "v3";
}

export async function setActiveFunnel(funnel: ActiveFunnel): Promise<void> {
  await db
    .insert(kvStoreTable)
    .values({ key: KV_KEY, value: funnel })
    .onConflictDoUpdate({
      target: kvStoreTable.key,
      set: { value: funnel, updatedAt: new Date() },
    });
}
