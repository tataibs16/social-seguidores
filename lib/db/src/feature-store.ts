import { db } from "./index";
import { kvStoreTable } from "./schema/kv";
import { eq } from "drizzle-orm";

const KV_QUIZ_TOAST = "feature_quiz_social_proof_toast";

export async function getQuizSocialProofToast(): Promise<boolean> {
  const rows = await db
    .select()
    .from(kvStoreTable)
    .where(eq(kvStoreTable.key, KV_QUIZ_TOAST))
    .limit(1);
  const val = rows[0]?.value;
  return val !== "false";
}

export async function setQuizSocialProofToast(enabled: boolean): Promise<void> {
  await db
    .insert(kvStoreTable)
    .values({ key: KV_QUIZ_TOAST, value: enabled ? "true" : "false" })
    .onConflictDoUpdate({
      target: kvStoreTable.key,
      set: { value: enabled ? "true" : "false", updatedAt: new Date() },
    });
}
