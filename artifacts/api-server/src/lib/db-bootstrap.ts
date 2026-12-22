import { pool } from "@workspace/db";
import { logger } from "./logger";

export async function ensureSchemaInvariants(): Promise<void> {
  try {
    await pool.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS orders_perfectpay_order_id_unique_idx
         ON orders (perfectpay_order_id)
         WHERE perfectpay_order_id IS NOT NULL`,
    );
    logger.info("Schema invariants ensured (orders_perfectpay_order_id_unique_idx)");
  } catch (err) {
    logger.error({ err }, "Failed to ensure schema invariants");
  }
}
