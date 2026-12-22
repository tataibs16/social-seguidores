import app from "./app";
import { logger } from "./lib/logger";
import {
  dispatchPendingOrders,
  syncPeakerrStatuses,
  checkBalance,
  recoverStuckOrders,
  maybeRunAutoSync,
  runStartupBackfill,
} from "./lib/peakerr-dispatch";
import { runCartRecoveryEmails, runLeadSequenceEmails } from "./lib/cart-recovery";
import { runUpsellSequences, runUpsellBackfill } from "./lib/upsell-sequences";
import { startInboxPoller } from "./lib/gmail-inbox";
import { ensureSchemaInvariants } from "./lib/db-bootstrap";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  // One-time schema invariants (idempotent). Ensures the unique index
  // guarding against duplicate perfectpay_order_id exists in prod, even
  // when drizzle push hasn't been run against the production DB.
  void ensureSchemaInvariants();

  // Backfill peakerr_chunks for orders dispatched before chunk tracking was added.
  // Runs silently; only logs when it actually creates rows.
  setTimeout(() => void runStartupBackfill(), 30_000);

  // Peakerr background jobs
  // Dispatch pending orders every 60 seconds
  setInterval(() => {
    void dispatchPendingOrders();
  }, 60_000);

  // Sync in-flight Peakerr order statuses every 10 minutes
  setInterval(() => {
    void syncPeakerrStatuses();
  }, 10 * 60_000);

  // Check balance every 30 minutes and alert if below threshold
  setInterval(() => {
    void checkBalance();
  }, 30 * 60_000);

  // Cart recovery — send one-time Gmail to leads that haven't paid after 15 min
  // Runs every 5 minutes so orders are caught within 15–20 min of abandonment
  setInterval(() => {
    void runCartRecoveryEmails();
  }, 5 * 60_000);

  // 30-day follow-up sequence — advances each unconverted lead one step per day
  // Runs every 5 minutes; only sends when ≥24h have passed since the last step
  setInterval(() => {
    void runLeadSequenceEmails();
  }, 5 * 60_000);

  // Upsell follow-up sequences (up5 = likes, up6 = views)
  // Runs every 5 minutes; up5 starts 20min after main plan paid, then daily
  setInterval(() => {
    void runUpsellSequences();
  }, 5 * 60_000);

  // Recovery sweep: catch paid orders that slipped through the regular
  // dispatch loop (webhook crash, dead claims, atomicity zombies). Runs
  // every 15 minutes as a safety net.
  setInterval(() => {
    void recoverStuckOrders();
  }, 15 * 60_000);

  // Run an initial balance check and dispatch pass shortly after boot
  setTimeout(() => void checkBalance(), 10_000);
  setTimeout(() => void dispatchPendingOrders(), 15_000);
  // First cart recovery pass 2 min after boot (catches any pending from before restart)
  setTimeout(() => void runCartRecoveryEmails(), 2 * 60_000);
  // Retroactive upsell backfill: create upsell leads for 30 days of buyers who haven't
  // received a sequence yet. Runs once on startup, 5 min after boot to avoid startup rush.
  setTimeout(() => void runUpsellBackfill(30), 5 * 60_000);
  // First recovery pass 3 min after boot (after dispatch had a chance to run)
  setTimeout(() => void recoverStuckOrders(), 3 * 60_000);

  // Bulk sync schedule — check every hour if auto-sync is due
  setInterval(() => {
    void maybeRunAutoSync();
  }, 60 * 60_000);

  // Gmail inbox poller — reads customer replies every 5 min
  startInboxPoller();
});
