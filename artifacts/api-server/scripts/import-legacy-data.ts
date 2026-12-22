/**
 * One-shot importer: copies rows from the legacy JSON files
 * (data/orders.json, data/emails-log.json) into the Postgres tables created
 * by @workspace/db. Idempotent — uses ON CONFLICT DO NOTHING on the primary
 * key so re-running can't create duplicates.
 *
 * Run from the api-server dir:
 *   pnpm exec tsx scripts/import-legacy-data.ts
 */
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import {
  db,
  ordersTable,
  emailsLogTable,
  type NewOrderRow,
  type NewEmailLogRow,
} from "@workspace/db";

interface LegacyOrder {
  id: string;
  createdAt: string;
  customerName?: string;
  customerEmail: string;
  instagramUsername: string;
  planName: string;
  planSlug?: string;
  quantity: number;
  price?: number;
  niche?: string;
  status: "awaiting_payment" | "pending" | "submitted" | "completed";
  notes?: string;
  paidAt?: string;
  utm?: Record<string, string>;
}

interface LegacyEmail {
  id: string;
  orderId: string;
  customerEmail: string;
  subject: string;
  htmlBody: string;
  templateId?: string;
  source: "manual" | "auto";
  sentAt: string;
  status: "sent" | "failed";
  errorMessage?: string;
}

function guessSlugFromQuantity(q: number): string | undefined {
  if (q <= 2000) return "2k";
  if (q <= 6000) return "6k";
  if (q <= 10000) return "10k";
  if (q <= 20000) return "20k";
  if (q <= 40000) return "40k";
  if (q <= 100000) return "100k";
  if (q <= 200000) return "200k";
  return "400k";
}

async function importOrders(): Promise<number> {
  const filePath = join(process.cwd(), "data", "orders.json");
  if (!existsSync(filePath)) {
    console.log("[orders] no legacy file at", filePath, "— skipping");
    return 0;
  }
  const raw = readFileSync(filePath, "utf-8");
  const parsed = JSON.parse(raw);
  const list: LegacyOrder[] = Array.isArray(parsed) ? parsed : [];
  if (list.length === 0) {
    console.log("[orders] file empty — skipping");
    return 0;
  }
  console.log(`[orders] importing ${list.length} rows...`);

  let imported = 0;
  for (const o of list) {
    const row: NewOrderRow = {
      id: o.id,
      customerName: o.customerName ?? null,
      customerEmail: o.customerEmail,
      instagramUsername: o.instagramUsername,
      planName: o.planName,
      planSlug: o.planSlug ?? guessSlugFromQuantity(o.quantity) ?? null,
      quantity: o.quantity,
      price: o.price !== undefined ? o.price.toString() : null,
      niche: o.niche ?? null,
      notes: o.notes ?? null,
      status: o.status,
      utm: o.utm ?? null,
      createdAt: new Date(o.createdAt),
      paidAt: o.paidAt ? new Date(o.paidAt) : null,
      // Use createdAt as updatedAt for legacy rows so we don't backfill `now()`.
      updatedAt: new Date(o.createdAt),
    };
    const result = await db
      .insert(ordersTable)
      .values(row)
      .onConflictDoNothing()
      .returning({ id: ordersTable.id });
    if (result.length > 0) imported++;
  }
  console.log(`[orders] imported ${imported}/${list.length} (rest already existed)`);
  return imported;
}

async function importEmails(): Promise<number> {
  const filePath = join(process.cwd(), "data", "emails-log.json");
  if (!existsSync(filePath)) {
    console.log("[emails] no legacy file at", filePath, "— skipping");
    return 0;
  }
  const raw = readFileSync(filePath, "utf-8");
  const parsed = JSON.parse(raw);
  const list: LegacyEmail[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.emails)
    ? parsed.emails
    : [];
  if (list.length === 0) {
    console.log("[emails] file empty — skipping");
    return 0;
  }
  console.log(`[emails] importing ${list.length} rows...`);

  let imported = 0;
  let skipped = 0;
  for (const e of list) {
    const row: NewEmailLogRow = {
      id: e.id,
      orderId: e.orderId,
      customerEmail: e.customerEmail,
      subject: e.subject,
      htmlBody: e.htmlBody,
      templateId: e.templateId ?? null,
      source: e.source,
      status: e.status,
      errorMessage: e.errorMessage ?? null,
      sentAt: new Date(e.sentAt),
    };
    try {
      const result = await db
        .insert(emailsLogTable)
        .values(row)
        .onConflictDoNothing()
        .returning({ id: emailsLogTable.id });
      if (result.length > 0) imported++;
    } catch (err) {
      // Foreign key violation: legacy email references a deleted order.
      // Don't fail the whole import — log and continue.
      skipped++;
      console.warn(
        `[emails] skipping ${e.id} (order ${e.orderId} missing):`,
        (err as Error).message,
      );
    }
  }
  console.log(
    `[emails] imported ${imported}/${list.length} (${skipped} skipped due to missing parent order)`,
  );
  return imported;
}

async function main(): Promise<void> {
  console.log("Starting legacy data import...");
  const ordersCount = await importOrders();
  const emailsCount = await importEmails();
  console.log(
    `\nDone. Imported ${ordersCount} orders + ${emailsCount} emails.`,
  );
  process.exit(0);
}

main().catch((err) => {
  console.error("Import failed:", err);
  process.exit(1);
});
