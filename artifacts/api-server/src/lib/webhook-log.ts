// In-memory ring buffer of recent Perfect Pay webhook payloads.
// Survives only until the API server restarts — that's fine, this exists
// purely as a debug aid so the admin can verify the integration is working
// (e.g. confirm that external_reference is being preserved by Perfect Pay).

export interface WebhookLogEntry {
  receivedAt: string;
  externalReference: string | null;
  email: string | null;
  saleAmount: number | null;
  productName: string | null;
  saleStatusEnum: number | string | null;
  checkoutType: string | null;
  matchedBy: "signed_src" | "external_reference" | "plan+email" | "plan_fallback" | "upsell02" | "likes_upsell" | "views_upsell" | "stub_no_preorder" | "skipped" | "unknown" | null;
  matchedOrderId: string | null;
  skipReason: string | null;
  rawPayload: Record<string, unknown>;
}

const MAX_ENTRIES = 50;
const buffer: WebhookLogEntry[] = [];

export function recordWebhook(entry: WebhookLogEntry): void {
  buffer.unshift(entry);
  if (buffer.length > MAX_ENTRIES) buffer.length = MAX_ENTRIES;
}

export function getRecentWebhooks(limit = MAX_ENTRIES): WebhookLogEntry[] {
  return buffer.slice(0, Math.max(1, Math.min(limit, MAX_ENTRIES)));
}
