/**
 * Server-side bulk email queue.
 *
 * Sends emails in batches of BATCH_SIZE with BATCH_INTERVAL_MS between batches
 * to avoid Gmail rate-limit blocks. The queue runs entirely on the server, so
 * the browser can be closed after submitting.
 *
 * Only one bulk job runs at a time. A new submission replaces any pending job
 * (but finishes the currently-sending batch first).
 */
import { getOrderById } from "./orders-store.js";
import { sendCustomEmail, sendCustomEmailViaGmail } from "./email.js";
import { appendEmailLog } from "./email-store.js";
import { logger } from "./logger.js";
import { randomUUID } from "crypto";

const BATCH_SIZE = 5;
const BATCH_INTERVAL_MS = 30_000;

export interface BulkEmailItem {
  orderId: string;
  subject: string;
  htmlBody: string;
  templateId: string;
  sender: "resend" | "gmail";
}

export interface BulkJobStatus {
  id: string;
  label: string;
  total: number;
  sent: number;
  failed: number;
  done: boolean;
  startedAt: string;
  /** Approximate seconds until next batch fires (null if done). */
  nextBatchIn: number | null;
}

interface ActiveJob {
  id: string;
  label: string;
  items: BulkEmailItem[];
  cursor: number;
  sent: number;
  failed: number;
  done: boolean;
  startedAt: Date;
  nextBatchAt: Date | null;
  timer: ReturnType<typeof setTimeout> | null;
}

let activeJob: ActiveJob | null = null;

export function getActiveJobStatus(): BulkJobStatus | null {
  if (!activeJob) return null;
  const now = Date.now();
  const nextBatchIn =
    activeJob.nextBatchAt && !activeJob.done
      ? Math.max(0, Math.round((activeJob.nextBatchAt.getTime() - now) / 1000))
      : null;
  return {
    id: activeJob.id,
    label: activeJob.label,
    total: activeJob.items.length,
    sent: activeJob.sent,
    failed: activeJob.failed,
    done: activeJob.done,
    startedAt: activeJob.startedAt.toISOString(),
    nextBatchIn,
  };
}

/**
 * Enqueue a new bulk job. Cancels any pending (not yet started) timer from
 * a previous job, then begins draining immediately.
 */
export function enqueueJob(items: BulkEmailItem[], label: string): BulkJobStatus {
  if (activeJob?.timer) {
    clearTimeout(activeJob.timer);
    activeJob.timer = null;
  }

  activeJob = {
    id: randomUUID(),
    label,
    items,
    cursor: 0,
    sent: 0,
    failed: 0,
    done: false,
    startedAt: new Date(),
    nextBatchAt: null,
    timer: null,
  };

  void drainNext();
  return getActiveJobStatus()!;
}

async function drainNext(): Promise<void> {
  if (!activeJob || activeJob.done) return;

  const job = activeJob;
  const batch = job.items.slice(job.cursor, job.cursor + BATCH_SIZE);

  if (batch.length === 0) {
    job.done = true;
    job.timer = null;
    job.nextBatchAt = null;
    logger.info(
      { jobId: job.id, sent: job.sent, failed: job.failed },
      "Bulk email job complete",
    );
    return;
  }

  job.cursor += batch.length;
  logger.info(
    { jobId: job.id, batchSize: batch.length, cursor: job.cursor, total: job.items.length },
    "Bulk email: sending batch",
  );

  for (const item of batch) {
    try {
      const order = await getOrderById(item.orderId);
      if (!order) {
        job.failed++;
        logger.warn({ orderId: item.orderId }, "Bulk email: order not found");
        continue;
      }

      const sendFn =
        item.sender === "gmail" ? sendCustomEmailViaGmail : sendCustomEmail;
      const result = await sendFn(order.customerEmail, item.subject, item.htmlBody, {
        orderId: order.id,
      });

      await appendEmailLog({
        orderId: order.id,
        customerEmail: order.customerEmail,
        subject: item.subject,
        htmlBody: item.htmlBody,
        templateId: item.templateId,
        source: "manual",
        status: result.success ? "sent" : "failed",
        errorMessage: result.error,
      }).catch((err: unknown) =>
        logger.error({ err, orderId: order.id }, "Bulk email: failed to persist log"),
      );

      if (result.success) {
        job.sent++;
      } else {
        job.failed++;
        logger.warn({ orderId: order.id, error: result.error }, "Bulk email: send failed");
      }
    } catch (err) {
      job.failed++;
      logger.error({ err, orderId: item.orderId }, "Bulk email: unexpected error");
    }
  }

  // Schedule next batch or mark done
  if (job.cursor < job.items.length) {
    const nextAt = new Date(Date.now() + BATCH_INTERVAL_MS);
    job.nextBatchAt = nextAt;
    job.timer = setTimeout(() => void drainNext(), BATCH_INTERVAL_MS);
    logger.info(
      { jobId: job.id, cursor: job.cursor, total: job.items.length, nextBatchIn: "30s" },
      "Bulk email: batch done, next in 30s",
    );
  } else {
    job.done = true;
    job.timer = null;
    job.nextBatchAt = null;
    logger.info(
      { jobId: job.id, sent: job.sent, failed: job.failed },
      "Bulk email job complete",
    );
  }
}
