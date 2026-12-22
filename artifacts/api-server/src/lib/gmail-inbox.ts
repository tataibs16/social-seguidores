/**
 * Gmail IMAP inbox poller (batched).
 *
 * Connects to instapopsoftware@gmail.com via IMAP, finds new messages from
 * known customer addresses in batches of BATCH_SIZE, stores each in the
 * email_replies table, and moves the original Gmail message to Trash.
 *
 * Uses a cursor (kv_store key 'gmail_inbox_last_poll_at') so each poll only
 * processes mail newer than the previous run. First run after deploy uses
 * LOOKBACK_DAYS.
 *
 * Uses GMAIL_APP_PASSWORD env var (same as the SMTP sender).
 */
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { db } from "@workspace/db";
import { ordersTable } from "@workspace/db";
import { inArray, desc } from "drizzle-orm";
import { saveReply, replyExists } from "./email-replies-store.js";
import { kvGet, kvSet, tryAcquireLock, releaseLock } from "./kv-store.js";
import { logger } from "./logger.js";

const GMAIL_USER = "instapopsoftware@gmail.com";
const LOOKBACK_DAYS = 7;
const CURSOR_OVERLAP_MS = 5 * 60 * 1000;
const CURSOR_KEY = "gmail_inbox_last_poll_at";
const LOCK_KEY = "gmail_inbox_poll_lock";
const LOCK_TTL_SECONDS = 4 * 60; // 4 min — longer than worst-case poll, shorter than 5-min scheduler
const IMAP_CONNECT_TIMEOUT_MS = 15_000;
const IMAP_SOCKET_TIMEOUT_MS = 60_000;
const TRASH_FOLDER = "[Gmail]/Trash";
const BATCH_SIZE = 50;
const PAUSE_BETWEEN_BATCHES_MS = 250;

function getGmailPassword(): string | null {
  return process.env.GMAIL_APP_PASSWORD ?? null;
}

async function getKnownCustomerEmails(): Promise<Set<string>> {
  const rows = await db
    .select({ email: ordersTable.customerEmail })
    .from(ordersTable);
  return new Set(rows.map((r) => r.email.toLowerCase()));
}

async function findOrderIdForEmail(email: string): Promise<string | null> {
  const rows = await db
    .select({ id: ordersTable.id, createdAt: ordersTable.createdAt })
    .from(ordersTable)
    .where(inArray(ordersTable.customerEmail, [email.toLowerCase()]))
    .orderBy(desc(ordersTable.createdAt))
    .limit(1);
  return rows[0]?.id ?? null;
}

/**
 * Parse an order ID out of a reply subject/body. Our outbound auto-emails
 * include the order ID as `(<orderId>)` in the subject (and `Referência do
 * pedido: <orderId>` in the body) precisely so we can route replies back to
 * the right order even when the customer has multiple. Order IDs look like
 * `1778046921658_fv5392` — timestamp + 6 alnum chars after an underscore.
 */
const ORDER_ID_RE = /\b(\d{10,16}_[a-z0-9]{4,12})\b/i;
async function findOrderIdFromText(...texts: (string | null | undefined)[]): Promise<string | null> {
  for (const t of texts) {
    if (!t) continue;
    const m = t.match(ORDER_ID_RE);
    if (!m) continue;
    const candidate = m[1];
    const rows = await db
      .select({ id: ordersTable.id })
      .from(ordersTable)
      .where(inArray(ordersTable.id, [candidate]))
      .limit(1);
    if (rows[0]) return rows[0].id;
  }
  return null;
}

interface ParsedAddress {
  name?: string;
  address?: string;
}

function extractFirstAddress(raw: unknown): ParsedAddress {
  if (!raw) return {};
  if (Array.isArray(raw) && raw.length > 0) {
    const first = raw[0] as Record<string, unknown>;
    return {
      name: typeof first.name === "string" ? first.name : undefined,
      address: typeof first.address === "string" ? first.address : undefined,
    };
  }
  if (typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.value) && obj.value.length > 0) {
      const first = obj.value[0] as Record<string, unknown>;
      return {
        name: typeof first.name === "string" ? first.name : undefined,
        address: typeof first.address === "string" ? first.address : undefined,
      };
    }
  }
  return {};
}

async function getCursorSince(): Promise<Date> {
  const raw = await kvGet(CURSOR_KEY);
  if (raw) {
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) {
      return new Date(parsed - CURSOR_OVERLAP_MS);
    }
  }
  const fallback = new Date();
  fallback.setDate(fallback.getDate() - LOOKBACK_DAYS);
  return fallback;
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

interface BatchStats {
  saved: number;
  skippedSelf: number;
  skippedNoFrom: number;
  skippedUnknownSender: number;
  skippedAlreadyStored: number;
  trashed: number;
  trashFailed: number;
  unknownSenders: Set<string>;
}

async function processBatch(
  client: ImapFlow,
  uids: number[],
  knownEmails: Set<string>,
  stats: BatchStats,
): Promise<void> {
  const uidsToTrash: number[] = [];

  // Single streaming fetch: envelope + full RFC822 source. We then parse the
  // source with mailparser to extract a clean text body. This avoids the
  // per-message `client.fetchOne` round-trip that previously made each batch
  // take 10-15s on Gmail.
  const messages = client.fetch(
    uids,
    { uid: true, envelope: true, source: true },
    { uid: true },
  );

  for await (const msg of messages) {
    const envelope = msg.envelope;
    if (!envelope) { stats.skippedNoFrom++; continue; }

    const messageId: string = envelope.messageId ?? `no-id-${msg.uid}`;
    const from = extractFirstAddress(envelope.from);
    const fromEmail = from.address?.toLowerCase() ?? "";

    if (!fromEmail) { stats.skippedNoFrom++; continue; }
    if (fromEmail === GMAIL_USER) { stats.skippedSelf++; continue; }
    if (!knownEmails.has(fromEmail)) {
      stats.skippedUnknownSender++;
      if (stats.unknownSenders.size < 15) stats.unknownSenders.add(fromEmail);
      continue;
    }

    if (await replyExists(messageId)) {
      stats.skippedAlreadyStored++;
      if (typeof msg.uid === "number") uidsToTrash.push(msg.uid);
      continue;
    }

    const subject = envelope.subject ?? "(no subject)";
    const receivedAt = envelope.date ?? new Date();

    let textBody: string | undefined;
    if (msg.source) {
      try {
        const parsed = await simpleParser(msg.source);
        // Prefer plain text; fall back to stripping the HTML body to text.
        const raw = parsed.text
          ?? (typeof parsed.html === "string"
            ? parsed.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
            : undefined);
        if (raw) textBody = raw.slice(0, 4000);
      } catch (err) {
        const m = err instanceof Error ? err.message : String(err);
        logger.warn({ err: m, uid: msg.uid }, "Inbox: mailparser failed — saving without body");
      }
    }

    // Prefer order ID parsed from the reply (subject/body) — our outbound
    // auto-emails embed it. Falls back to the most recent order for the
    // sender's email if no ID can be parsed.
    const orderId =
      (await findOrderIdFromText(subject, textBody)) ??
      (await findOrderIdForEmail(fromEmail));

    await saveReply({
      messageId,
      fromEmail,
      fromName: from.name,
      subject,
      textBody,
      receivedAt,
      orderId: orderId ?? undefined,
    });

    stats.saved++;
    logger.info({ fromEmail, subject, orderId, uid: msg.uid, hasBody: !!textBody }, "Inbox: stored customer reply");

    if (typeof msg.uid === "number") uidsToTrash.push(msg.uid);
  }

  if (uidsToTrash.length > 0) {
    try {
      await client.messageMove(uidsToTrash, TRASH_FOLDER, { uid: true });
      stats.trashed += uidsToTrash.length;
    } catch (err) {
      stats.trashFailed += uidsToTrash.length;
      const m = err instanceof Error ? err.message : String(err);
      logger.error({ err: m, count: uidsToTrash.length }, "Inbox: batch trash move failed");
    }
  }
}

export async function pollGmailInbox(): Promise<void> {
  const password = getGmailPassword();
  if (!password) {
    logger.warn("GMAIL_APP_PASSWORD not set — skipping inbox poll");
    return;
  }

  let lockToken: string | null;
  try {
    lockToken = await tryAcquireLock(LOCK_KEY, LOCK_TTL_SECONDS);
  } catch (err) {
    const m = err instanceof Error ? err.message : String(err);
    logger.error({ err: m }, "Inbox poll: failed to acquire DB lock");
    return;
  }
  if (!lockToken) {
    logger.info("Inbox poll: another worker holds the lock — skipping this run");
    return;
  }
  const startTime = Date.now();
  const pollStartedAt = new Date();

  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user: GMAIL_USER, pass: password },
    logger: false,
    connectionTimeout: IMAP_CONNECT_TIMEOUT_MS,
    greetingTimeout: IMAP_CONNECT_TIMEOUT_MS,
    socketTimeout: IMAP_SOCKET_TIMEOUT_MS,
  });

  // Capture async TLS / socket errors that don't propagate through try/catch.
  client.on("error", (err: unknown) => {
    const m = err instanceof Error ? err.message : String(err);
    logger.error({ err: m }, "Inbox: ImapFlow async error event");
  });

  const stats: BatchStats = {
    saved: 0,
    skippedSelf: 0,
    skippedNoFrom: 0,
    skippedUnknownSender: 0,
    skippedAlreadyStored: 0,
    trashed: 0,
    trashFailed: 0,
    unknownSenders: new Set(),
  };
  let cursorSafeToAdvance = false;

  try {
    logger.info("Inbox poll: connecting to Gmail IMAP");
    await client.connect();
    logger.info({ elapsedMs: Date.now() - startTime }, "Inbox poll: connected");

    const lock = await client.getMailboxLock("INBOX");
    try {
      const since = await getCursorSince();
      const knownEmails = await getKnownCustomerEmails();

      logger.info(
        { knownEmailCount: knownEmails.size, since: since.toISOString() },
        "Inbox poll: searching UIDs",
      );

      // Step 1: cheap UID search by date
      const uidsRaw = await client.search({ since }, { uid: true });
      const uids: number[] = Array.isArray(uidsRaw)
        ? (uidsRaw as unknown[]).map((n) => Number(n)).filter((n) => Number.isFinite(n))
        : [];
      uids.sort((a, b) => a - b);

      logger.info({ totalUids: uids.length, batchSize: BATCH_SIZE }, "Inbox poll: starting batched fetch");

      const batches = chunk(uids, BATCH_SIZE);
      for (let i = 0; i < batches.length; i++) {
        const batch = batches[i]!;
        const t0 = Date.now();
        await processBatch(client, batch, knownEmails, stats);
        logger.info(
          {
            batch: i + 1,
            of: batches.length,
            uids: batch.length,
            elapsedMs: Date.now() - t0,
            cumulativeSaved: stats.saved,
          },
          "Inbox poll: batch done",
        );
        if (i < batches.length - 1) {
          await new Promise((r) => setTimeout(r, PAUSE_BETWEEN_BATCHES_MS));
        }
      }

      cursorSafeToAdvance = true;
      logger.info(
        {
          totalUids: uids.length,
          saved: stats.saved,
          trashed: stats.trashed,
          trashFailed: stats.trashFailed,
          skippedSelf: stats.skippedSelf,
          skippedNoFrom: stats.skippedNoFrom,
          skippedUnknownSender: stats.skippedUnknownSender,
          skippedAlreadyStored: stats.skippedAlreadyStored,
          sampleUnknownSenders: Array.from(stats.unknownSenders),
        },
        "Inbox poll complete",
      );
    } finally {
      lock.release();
    }

    if (cursorSafeToAdvance) {
      await kvSet(CURSOR_KEY, pollStartedAt.toISOString());
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const stack = err instanceof Error ? err.stack : undefined;
    logger.error(
      { err: msg, stack, savedBeforeError: stats.saved, elapsedMs: Date.now() - startTime },
      "Gmail inbox poll failed",
    );
  } finally {
    await client.logout().catch(() => {});
    await releaseLock(LOCK_KEY, lockToken).catch((err) => {
      const m = err instanceof Error ? err.message : String(err);
      logger.warn({ err: m }, "Inbox poll: failed to release lock (will expire via TTL)");
    });
    logger.info({ totalElapsedMs: Date.now() - startTime, saved: stats.saved }, "Inbox poll: finished");
  }
}

let pollTimer: ReturnType<typeof setTimeout> | null = null;
const POLL_INTERVAL_MS = 5 * 60 * 1000;

export function startInboxPoller(): void {
  const run = () => {
    void pollGmailInbox().finally(() => {
      pollTimer = setTimeout(run, POLL_INTERVAL_MS);
    });
  };
  pollTimer = setTimeout(run, 30_000);
  logger.info("Gmail inbox poller scheduled (every 5 min, first run in 30s)");
}

export function stopInboxPoller(): void {
  if (pollTimer) clearTimeout(pollTimer);
}
