import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import AdminOffers from "./AdminOffers";
import { usePageTracking } from "../hooks/use-page-tracking";
import { appendUtmsToPath } from "../lib/utm-storage";
import EmailComposeModal, { type ModalOrder, type BulkJobStatus } from "../components/EmailComposeModal";
import {
  clearAdminSession,
  getStoredAdminPassword,
  saveAdminSession,
  validateAdminPassword,
} from "../lib/admin-auth";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

type OrderStatus =
  | "awaiting_payment"
  | "pending"
  | "submitted"
  | "in_progress"
  | "completed"
  | "partial"
  | "cancelled";

interface Order {
  id: string;
  createdAt: string;
  /** Optional — pre-orders from the homepage modal don't capture name. */
  customerName?: string;
  customerEmail: string;
  instagramUsername: string;
  planName: string;
  /** Plan slug ("2k", "10k"…). Optional for legacy orders. */
  planSlug?: string;
  quantity: number;
  /** USD price. Optional for legacy orders. */
  price?: number;
  niche?: string;
  status: OrderStatus;
  notes?: string;
  /** Set when an awaiting_payment order is marked paid by the admin. */
  paidAt?: string;
  utm?: Record<string, string>;
  /** ISO timestamp of the last update (contact refresh, status change). */
  updatedAt: string;
  /** How many times the checkout form was submitted for this pre-order. */
  checkoutAttempts: number;
  // Peakerr fulfilment fields — may be comma-separated list for plans > 100k
  peakerrOrderId?: string;
  peakerrServiceId?: number;
  peakerrStatus?: string;
  peakerrCharge?: number;
  peakerrDispatchAt?: string;
  peakerrRetries?: number;
  /** Followers already queued to Peakerr across completed chunks. */
  peakerrDispatchedQty?: number;
  /** ISO timestamp of when the next chunk will fire (set during inter-chunk sleep). */
  peakerrNextChunkAt?: string;
  /** Individual Peakerr sub-order records (one per chunk). Present for orders dispatched after chunk tracking was added. */
  peakerrChunks?: PeakerrChunk[];
  // Perfect Pay / CenterPag webhook data
  perfectpayOrderId?: string;
  perfectpayProductName?: string;
  /** Instagram post URL for likes/views upsell orders. */
  postLink?: string;
}

interface PeakerrChunk {
  id: string;
  peakerrOrderId: number;
  serviceId: number;
  quantity: number;
  status: string;
  charge?: number;
  attempt: number;
  createdAt: string;
  updatedAt: string;
}

type FilterTab = "all" | "needs_handle" | "needs_post_link" | "awaiting_payment" | "pending" | "submitted" | "in_progress" | "completed" | "partial" | "cancelled";

const NEEDS_HANDLE_PREFIX = "__needs_handle__";
function isNeedsHandle(o: { instagramUsername: string }): boolean {
  return o.instagramUsername.toLowerCase().startsWith(NEEDS_HANDLE_PREFIX);
}

interface ReplyRow {
  id: string;
  messageId: string;
  fromEmail: string;
  fromName: string | null;
  subject: string;
  textBody: string | null;
  receivedAt: string;
  orderId: string | null;
  isRead: boolean;
}

const ABANDONED_THRESHOLD_MS = 48 * 60 * 60 * 1000; // 48 hours

// Bonus followers sent to Peakerr on top of the plan's sold quantity.
// 2k and 6k have no bonus — they are not included.
const PLAN_BONUS_MAP: Record<string, number> = {
  "10k": 500, "20k": 1000,
  "40k": 2500, "100k": 5000, "200k": 15000, "400k": 25000, "1M": 50000,
};

// Canonical nichado prices (1.5× base) — used to override stored prices for
// existing orders that were incorrectly saved with the old 3× formula.
const PLAN_BASE_PRICE: Record<string, number> = {
  "2k": 14.90, "6k": 29.90, "10k": 39.90, "20k": 69.90,
  "40k": 119.90, "100k": 199.90, "200k": 299.90, "400k": 499.90,
};
function nichadoDisplayPrice(planSlug: string): number {
  const base = PLAN_BASE_PRICE[planSlug];
  return base ? Math.round(base * 1.5 * 100) / 100 : 0;
}

interface EmailLogEntry {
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

const TEMPLATE_ICONS: Record<string, string> = {
  auto_received: "📧",
  auto_processing: "🚀",
  auto_delivered: "✅",
  auto_needs_post_link: "🔗",
  improve_content: "📈",
  instagram_drop_policy: "⚠️",
  order_processing: "🚀",
  delay_notice: "⏳",
  order_delivered: "✅",
  need_username: "❓",
  cart_recovery: "🔁",
  custom: "📝",
};

function ResendEmailButton({
  logId,
  adminPassword,
  onSuccess,
}: {
  logId: string;
  adminPassword: string;
  onSuccess: () => void;
}) {
  const [state, setState] = useState<"idle" | "loading" | "ok" | "err">("idle");
  async function handleResend() {
    setState("loading");
    try {
      const res = await fetch(`/api/admin/email/log/${encodeURIComponent(logId)}/resend`, {
        method: "POST",
        headers: { "x-admin-password": adminPassword },
      });
      if (res.ok) {
        setState("ok");
        setTimeout(onSuccess, 800);
      } else {
        const d = await res.json().catch(() => ({}));
        alert(`Resend failed: ${(d as { error?: string }).error ?? `HTTP ${res.status}`}`);
        setState("err");
      }
    } catch {
      alert("Erro de rede ao reenviar email.");
      setState("err");
    }
  }
  return (
    <button
      onClick={handleResend}
      disabled={state === "loading" || state === "ok"}
      style={{
        background: "transparent",
        border: "1px solid #7F1D1D",
        color: state === "ok" ? "#4ade80" : "#FCA5A5",
        fontSize: 11,
        padding: "3px 10px",
        borderRadius: 4,
        cursor: state === "loading" || state === "ok" ? "default" : "pointer",
        opacity: state === "loading" ? 0.6 : 1,
      }}
    >
      {state === "loading" ? "A enviar…" : state === "ok" ? "Enviado ✓" : "Reenviar"}
    </button>
  );
}

// Sanitize Instagram username for use in a profile URL.
// Instagram only allows alphanumeric, underscore, and dot.
function sanitizeIgUsername(raw: string): string {
  return String(raw).trim().replace(/^@+/, "").replace(/[^a-zA-Z0-9._]/g, "");
}

/** Returns true when the stored handle looks like an email address.
 * Instagram usernames never contain '@', so this is a reliable signal
 * that the customer typed their email in the wrong field. */
function isEmailHandle(raw: string): boolean {
  const stripped = String(raw).replace(/^@+/, "").trim();
  return !stripped.startsWith("http") && stripped.includes("@");
}

export default function Admin() {
  usePageTracking();
  const [authed, setAuthed] = useState<boolean>(() => {
    return Boolean(getStoredAdminPassword());
  });
  const [pwd, setPwd] = useState("");
  const [loginError, setLoginError] = useState("");

  const [orders, setOrders] = useState<Order[]>([]);

  const planChartData = useMemo(() => {
    const PAID = new Set(["paid", "submitted", "in_progress", "completed", "partial"]);
    const map: Record<string, { name: string; orders: number; revenue: number }> = {};
    for (const o of orders) {
      if (!PAID.has(o.status)) continue;
      const key = o.planName || "Unknown";
      if (!map[key]) map[key] = { name: key, orders: 0, revenue: 0 };
      map[key].orders++;
      map[key].revenue += o.price ?? 0;
    }
    return Object.values(map).sort((a, b) => b.orders - a.orders);
  }, [orders]);
  const [filter, setFilter] = useState<FilterTab>("awaiting_payment");
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [hideAbandoned, setHideAbandoned] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [modalOrders, setModalOrders] = useState<ModalOrder[] | null>(null);
  const [modalInitial, setModalInitial] = useState<{ templateId?: string; subject?: string; bodyHtml?: string } | null>(null);
  const [deselectingRecovered, setDeselectingRecovered] = useState(false);
  // The password is validated by the server and retained only for this browser session.
  const [adminPassword, setAdminPassword] = useState(() => getStoredAdminPassword());

  useEffect(() => {
    if (!authed || !adminPassword) return;
    let active = true;

    const verifySession = async () => {
      const result = await validateAdminPassword(adminPassword);
      if (!active || result.ok || result.status === 0) return;
      clearAdminSession();
      setAdminPassword("");
      setAuthed(false);
      setLoginError(
        result.status === 401
          ? "Your admin session expired. Please log in again."
          : "Admin password is not configured on the server.",
      );
    };

    void verifySession();
    const interval = window.setInterval(() => void verifySession(), 60_000);
    window.addEventListener("focus", verifySession);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", verifySession);
    };
  }, [authed, adminPassword]);

  // Email history per order: undefined = not loaded, null = loading.
  const [historyByOrder, setHistoryByOrder] = useState<Record<string, EmailLogEntry[] | null>>({});
  const [expandedOrders, setExpandedOrders] = useState<Set<string>>(new Set());
  const [leadStatusByEmail, setLeadStatusByEmail] = useState<Record<string, { sequenceStep: number; unsubscribedAt: string | null } | null>>({});
  const [liveDeliveryFilter, setLiveDeliveryFilter] = useState<"all" | "delivering" | "queued" | "stuck">("all");
  const [viewingEmail, setViewingEmail] = useState<EmailLogEntry | null>(null);

  // Inbox (customer replies)
  const [viewMode, setViewMode] = useState<"orders" | "inbox" | "health" | "plans" | "offers" | "leads">("orders");
  const [spToast, setSpToast] = useState<boolean | null>(null);
  const [spToastSaving, setSpToastSaving] = useState(false);
  const [replies, setReplies] = useState<ReplyRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [inboxLoading, setInboxLoading] = useState(false);
  const [expandedReplies, setExpandedReplies] = useState<Set<string>>(new Set());
  const [inboxPolling, setInboxPolling] = useState(false);

  const [testEmailOpen, setTestEmailOpen] = useState(false);
  const [testEmailTo, setTestEmailTo] = useState("");
  const [testEmailStatus, setTestEmailStatus] = useState<"idle" | "sending" | "ok" | "error">("idle");
  const [testEmailError, setTestEmailError] = useState("");

  // Follow-up sequence test modal
  const [seqTestOpen, setSeqTestOpen] = useState(false);
  const [seqTestEmail, setSeqTestEmail] = useState("");
  const [seqTestHandle, setSeqTestHandle] = useState("");
  const [seqTestDay, setSeqTestDay] = useState<number>(1); // 0 = all
  const [seqTestStatus, setSeqTestStatus] = useState<"idle" | "sending" | "ok" | "background" | "error">("idle");
  const [seqTestResult, setSeqTestResult] = useState("");
  const [seqTestError, setSeqTestError] = useState("");

  // Bulk email job progress
  const [bulkJob, setBulkJob] = useState<BulkJobStatus | null>(null);

  // Peakerr balance widget
  const [peakerrBalance, setPeakerrBalance] = useState<{ balance: string; currency: string } | null>(null);
  const [peakerrBalanceLoading, setPeakerrBalanceLoading] = useState(false);

  // Leads (did not convert)
  interface LeadRow { id: string; email: string; instagramUsername: string; planSlug?: string; planName?: string; recoveryEmailSentAt?: string; createdAt: string; sequenceStep?: number; unsubscribedAt?: string; }
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [leadsLoading, setLeadsLoading] = useState(false);
  const fetchLeads = async () => {
    setLeadsLoading(true);
    try {
      const r = await fetch("/api/admin/leads", { headers: { "x-admin-password": adminPassword } });
      if (!r.ok) throw new Error(await r.text());
      const data = (await r.json()) as { leads: LeadRow[] };
      setLeads(data.leads);
    } catch { /* ignore */ } finally { setLeadsLoading(false); }
  };
  const [peakerrBalanceError, setPeakerrBalanceError] = useState("");

  // Responsive: single-column layout on screens narrower than 700px
  const [isMobile, setIsMobile] = useState(() => typeof window !== "undefined" && window.innerWidth < 700);
  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 700);
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);

  // Per-order Peakerr action state: orderId → "idle"|"loading"|"ok"|"error"
  const [peakerrActions, setPeakerrActions] = useState<Record<string, "idle" | "loading" | "ok" | "error">>({});

  // Peakerr service chain — followers
  const [serviceChain, setServiceChain] = useState<number[]>([0, 0, 0]);
  const [serviceChainInputs, setServiceChainInputs] = useState<string[]>(["", "", ""]);
  const [serviceChainSaving, setServiceChainSaving] = useState(false);

  // Peakerr service chain — likes
  const [likesChain, setLikesChain] = useState<number[]>([0, 0, 0]);
  const [likesChainInputs, setLikesChainInputs] = useState<string[]>(["", "", ""]);
  const [likesChainSaving, setLikesChainSaving] = useState(false);

  // Peakerr service chain — views
  const [viewsChain, setViewsChain] = useState<number[]>([0, 0, 0]);
  const [viewsChainInputs, setViewsChainInputs] = useState<string[]>(["", "", ""]);
  const [viewsChainSaving, setViewsChainSaving] = useState(false);

  // Bulk sync
  type BulkSyncSchedule = "never" | "1h" | "6h" | "12h" | "24h";
  type BulkSyncResult = {
    checked: number;
    retried: string[];
    skipped: string[];
    errors: string[];
    ranAt: string;
  };
  const [bulkSyncIncludeCompleted, setBulkSyncIncludeCompleted] = useState(false);
  const [bulkSyncLoading, setBulkSyncLoading] = useState(false);
  const [bulkSyncResult, setBulkSyncResult] = useState<BulkSyncResult | null>(null);
  const [bulkSyncError, setBulkSyncError] = useState("");
  const [bulkSyncSchedule, setBulkSyncScheduleState] = useState<BulkSyncSchedule>("never");
  const [bulkSyncLastRun, setBulkSyncLastRun] = useState<string | null>(null);
  const [bulkSyncScheduleSaving, setBulkSyncScheduleSaving] = useState(false);

  const fetchBulkSyncSchedule = async () => {
    if (!adminPassword) return;
    try {
      const res = await fetch("/api/admin/peakerr/bulk-sync-schedule", {
        headers: { "x-admin-password": adminPassword },
      });
      if (res.ok) {
        const data = await res.json() as { schedule: BulkSyncSchedule; lastRun: string | null };
        setBulkSyncScheduleState(data.schedule);
        setBulkSyncLastRun(data.lastRun ?? null);
      }
    } catch { /* ignore */ }
  };

  const saveBulkSyncSchedule = async (schedule: BulkSyncSchedule) => {
    if (!adminPassword) return;
    setBulkSyncScheduleSaving(true);
    try {
      const res = await fetch("/api/admin/peakerr/bulk-sync-schedule", {
        method: "POST",
        headers: { "x-admin-password": adminPassword, "Content-Type": "application/json" },
        body: JSON.stringify({ schedule }),
      });
      if (res.ok) setBulkSyncScheduleState(schedule);
    } finally {
      setBulkSyncScheduleSaving(false);
    }
  };

  const runBulkSync = async () => {
    if (!adminPassword || bulkSyncLoading) return;
    setBulkSyncLoading(true);
    setBulkSyncResult(null);
    setBulkSyncError("");
    try {
      const res = await fetch("/api/admin/peakerr/bulk-sync", {
        method: "POST",
        headers: { "x-admin-password": adminPassword, "Content-Type": "application/json" },
        body: JSON.stringify({ includeCompleted: bulkSyncIncludeCompleted }),
      });
      const data = await res.json() as BulkSyncResult & { error?: string };
      if (!res.ok) { setBulkSyncError(data.error ?? "Unknown error"); return; }
      setBulkSyncResult(data);
      setBulkSyncLastRun(data.ranAt);
    } catch (err) {
      setBulkSyncError(String(err));
    } finally {
      setBulkSyncLoading(false);
    }
  };

  const cancelBulkSync = async () => {
    if (!adminPassword) return;
    try {
      await fetch("/api/admin/peakerr/bulk-sync/cancel", {
        method: "POST",
        headers: { "x-admin-password": adminPassword },
      });
    } catch { /* ignore */ }
  };

  // Backfill
  type BackfillResult = { total: number; backfilled: number; alreadyHadChunks: number; errors: string[] };
  const [backfillLoading, setBackfillLoading] = useState(false);
  const [backfillResult, setBackfillResult] = useState<BackfillResult | null>(null);
  const [backfillError, setBackfillError] = useState("");

  const runBackfill = async () => {
    if (!adminPassword || backfillLoading) return;
    setBackfillLoading(true);
    setBackfillResult(null);
    setBackfillError("");
    try {
      const res = await fetch("/api/admin/peakerr/backfill-chunks", {
        method: "POST",
        headers: { "x-admin-password": adminPassword, "Content-Type": "application/json" },
      });
      const data = await res.json() as BackfillResult & { error?: string };
      if (!res.ok) { setBackfillError(data.error ?? "Unknown error"); return; }
      setBackfillResult(data);
    } catch (err) {
      setBackfillError(String(err));
    } finally {
      setBackfillLoading(false);
    }
  };

  // Webhook debug log (last received Perfect Pay webhooks — in-memory on server)
  type WebhookLogEntry = {
    receivedAt: string;
    externalReference: string | null;
    email: string | null;
    saleAmount: number | null;
    productName: string | null;
    saleStatusEnum: number | string | null;
    checkoutType: string | null;
    matchedBy: string | null;
    matchedOrderId: string | null;
    skipReason: string | null;
  };
  const [webhookLog, setWebhookLog] = useState<WebhookLogEntry[]>([]);
  const [webhookLogLoading, setWebhookLogLoading] = useState(false);
  const [webhookLogOpen, setWebhookLogOpen] = useState(false);

  // Health check
  type HealthOrder = {
    id: string; customerEmail: string; customerName: string | null;
    instagramUsername: string; planName: string | null; planSlug: string | null; quantity: number | null;
    perfectpayOrderId: string | null; peakerrOrderId: string | null;
    peakerrStatus: string | null; status: string; createdAt: string | null;
  };
  type HealthResult = {
    stubs: HealthOrder[];
    paidNoDispatch: HealthOrder[];
    stuckPendingDispatch: HealthOrder[];
    peakerrFailed: HealthOrder[];
    longInProgressNoId: HealthOrder[];
  };
  const [health, setHealth] = useState<HealthResult | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [healthError, setHealthError] = useState("");

  const fetchHealth = async () => {
    if (!adminPassword) return;
    setHealthLoading(true);
    setHealthError("");
    try {
      const res = await fetch("/api/admin/health-check", {
        headers: { "x-admin-password": adminPassword },
      });
      if (!res.ok) { setHealthError(`HTTP ${res.status}`); return; }
      const data = await res.json() as HealthResult;
      setHealth(data);
    } catch {
      setHealthError("Erro de rede");
    } finally {
      setHealthLoading(false);
    }
  };

  const fetchWebhookLog = async () => {
    if (!adminPassword) return;
    setWebhookLogLoading(true);
    try {
      const res = await fetch("/api/admin/webhook-log?limit=10", {
        headers: { "x-admin-password": adminPassword },
      });
      if (!res.ok) return;
      const data = await res.json() as { entries: WebhookLogEntry[] };
      setWebhookLog(data.entries ?? []);
    } catch {
      // silent
    } finally {
      setWebhookLogLoading(false);
    }
  };

  const fetchInbox = async () => {
    if (!adminPassword) return;
    setInboxLoading(true);
    try {
      const res = await fetch("/api/admin/inbox?limit=100", {
        headers: { "x-admin-password": adminPassword },
      });
      if (!res.ok) return;
      const data = await res.json() as { replies: ReplyRow[]; unread: number };
      setReplies(data.replies);
      setUnreadCount(data.unread);
    } catch { /* ignore */ } finally {
      setInboxLoading(false);
    }
  };

  const fetchUnreadCount = async () => {
    if (!adminPassword) return;
    try {
      const res = await fetch("/api/admin/inbox/unread", {
        headers: { "x-admin-password": adminPassword },
      });
      if (!res.ok) return;
      const data = await res.json() as { unread: number };
      setUnreadCount(data.unread);
    } catch { /* ignore */ }
  };

  const markReplyRead = async (id: string) => {
    if (!adminPassword) return;
    setReplies((prev) => prev.map((r) => r.id === id ? { ...r, isRead: true } : r));
    setUnreadCount((c) => Math.max(0, c - 1));
    await fetch(`/api/admin/inbox/${id}/read`, {
      method: "POST",
      headers: { "x-admin-password": adminPassword },
    }).catch(() => {});
  };

  const markAllRead = async () => {
    if (!adminPassword) return;
    setReplies((prev) => prev.map((r) => ({ ...r, isRead: true })));
    setUnreadCount(0);
    await fetch("/api/admin/inbox/read-all", {
      method: "POST",
      headers: { "x-admin-password": adminPassword },
    }).catch(() => {});
  };

  const triggerInboxPoll = async () => {
    if (!adminPassword || inboxPolling) return;
    setInboxPolling(true);
    try {
      await fetch("/api/admin/inbox/poll", {
        method: "POST",
        headers: { "x-admin-password": adminPassword },
      });
      // Wait a moment then refresh
      await new Promise((r) => setTimeout(r, 4000));
      await fetchInbox();
    } catch { /* ignore */ } finally {
      setInboxPolling(false);
    }
  };

  const sendSeqTest = async () => {
    if (!seqTestEmail.trim()) return;
    setSeqTestStatus("sending");
    setSeqTestError("");
    setSeqTestResult("");
    try {
      const res = await fetch("/api/admin/email-sequence/test", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-admin-password": adminPassword },
        body: JSON.stringify({ email: seqTestEmail.trim(), handle: seqTestHandle.trim(), step: seqTestDay }),
      });
      const data = await res.json() as { ok?: boolean; background?: boolean; total?: number; subject?: string; error?: string };
      if (!res.ok || !data.ok) {
        setSeqTestStatus("error");
        setSeqTestError(data.error ?? `HTTP ${res.status}`);
      } else if (data.background) {
        setSeqTestStatus("background");
        setSeqTestResult(`30 emails sendo enviados em background com 5s de intervalo (~2.5 min no total)`);
      } else {
        setSeqTestStatus("ok");
        setSeqTestResult(data.subject ?? "Email enviado");
      }
    } catch {
      setSeqTestStatus("error");
      setSeqTestError("Erro de rede");
    }
  };

  const sendTestEmail = async () => {
    if (!testEmailTo.trim()) return;
    setTestEmailStatus("sending");
    setTestEmailError("");
    try {
      const res = await fetch("/api/admin/email/test", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-admin-password": adminPassword },
        body: JSON.stringify({ to: testEmailTo.trim() }),
      });
      if (res.ok) {
        setTestEmailStatus("ok");
      } else {
        const data = await res.json().catch(() => ({})) as { error?: string };
        setTestEmailStatus("error");
        setTestEmailError(data.error ?? `HTTP ${res.status}`);
      }
    } catch {
      setTestEmailStatus("error");
      setTestEmailError("Network error");
    }
  };

  const fetchServiceChain = async () => {
    if (!adminPassword) return;
    try {
      const res = await fetch("/api/admin/peakerr/services", {
        headers: { "x-admin-password": adminPassword },
      });
      if (!res.ok) return;
      const data = await res.json() as { services: number[] };
      setServiceChain(data.services);
      setServiceChainInputs(data.services.map((s) => (s > 0 ? String(s) : "")));
    } catch { /* ignore */ }
  };

  const saveServiceChain = async () => {
    if (!adminPassword) return;
    setServiceChainSaving(true);
    try {
      const parsed = serviceChainInputs.map((v) => { const n = parseInt(v.trim(), 10); return isNaN(n) ? 0 : n; });
      const res = await fetch("/api/admin/peakerr/services", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-admin-password": adminPassword },
        body: JSON.stringify({ services: parsed }),
      });
      const data = await res.json() as { ok?: boolean; services?: number[]; error?: string };
      if (!res.ok) { alert(data.error ?? "Erro ao guardar"); return; }
      setServiceChain(data.services ?? parsed);
      setServiceChainInputs((data.services ?? parsed).map((s: number) => (s > 0 ? String(s) : "")));
      alert("Cadeia de seguidores guardada!");
    } catch { alert("Erro de rede ao guardar"); } finally { setServiceChainSaving(false); }
  };

  const fetchLikesChain = async () => {
    if (!adminPassword) return;
    try {
      const res = await fetch("/api/admin/peakerr/services/likes", { headers: { "x-admin-password": adminPassword } });
      if (!res.ok) return;
      const data = await res.json() as { services: number[] };
      setLikesChain(data.services);
      setLikesChainInputs(data.services.map((s) => (s > 0 ? String(s) : "")));
    } catch { /* ignore */ }
  };

  const saveLikesChain = async () => {
    if (!adminPassword) return;
    setLikesChainSaving(true);
    try {
      const parsed = likesChainInputs.map((v) => { const n = parseInt(v.trim(), 10); return isNaN(n) ? 0 : n; });
      const res = await fetch("/api/admin/peakerr/services/likes", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-admin-password": adminPassword },
        body: JSON.stringify({ services: parsed }),
      });
      const data = await res.json() as { ok?: boolean; services?: number[]; error?: string };
      if (!res.ok) { alert(data.error ?? "Erro ao guardar"); return; }
      setLikesChain(data.services ?? parsed);
      setLikesChainInputs((data.services ?? parsed).map((s: number) => (s > 0 ? String(s) : "")));
      alert("Cadeia de Likes guardada!");
    } catch { alert("Erro de rede ao guardar"); } finally { setLikesChainSaving(false); }
  };

  const fetchViewsChain = async () => {
    if (!adminPassword) return;
    try {
      const res = await fetch("/api/admin/peakerr/services/views", { headers: { "x-admin-password": adminPassword } });
      if (!res.ok) return;
      const data = await res.json() as { services: number[] };
      setViewsChain(data.services);
      setViewsChainInputs(data.services.map((s) => (s > 0 ? String(s) : "")));
    } catch { /* ignore */ }
  };

  const saveViewsChain = async () => {
    if (!adminPassword) return;
    setViewsChainSaving(true);
    try {
      const parsed = viewsChainInputs.map((v) => { const n = parseInt(v.trim(), 10); return isNaN(n) ? 0 : n; });
      const res = await fetch("/api/admin/peakerr/services/views", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-admin-password": adminPassword },
        body: JSON.stringify({ services: parsed }),
      });
      const data = await res.json() as { ok?: boolean; services?: number[]; error?: string };
      if (!res.ok) { alert(data.error ?? "Erro ao guardar"); return; }
      setViewsChain(data.services ?? parsed);
      setViewsChainInputs((data.services ?? parsed).map((s: number) => (s > 0 ? String(s) : "")));
      alert("Cadeia de Views guardada!");
    } catch { alert("Erro de rede ao guardar"); } finally { setViewsChainSaving(false); }
  };

  const fetchPeakerrBalance = async () => {
    if (!adminPassword) return;
    setPeakerrBalanceLoading(true);
    setPeakerrBalanceError("");
    try {
      const res = await fetch("/api/admin/peakerr/balance", {
        headers: { "x-admin-password": adminPassword },
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({})) as { error?: string };
        setPeakerrBalanceError(d.error ?? `HTTP ${res.status}`);
        return;
      }
      const data = await res.json() as { balance: string; currency: string };
      setPeakerrBalance(data);
    } catch {
      setPeakerrBalanceError("Erro de rede");
    } finally {
      setPeakerrBalanceLoading(false);
    }
  };

  const updateHandle = async (orderId: string, currentHandle: string) => {
    if (!adminPassword) return;
    const input = window.prompt(
      "Novo @ do Instagram (sem o @):",
      currentHandle.replace(/^@+/, ""),
    );
    if (input === null) return;
    const cleaned = input.trim().replace(/^@+/, "");
    if (!cleaned) {
      alert("Handle inválido");
      return;
    }
    if (cleaned.toLowerCase() === currentHandle.replace(/^@+/, "").toLowerCase()) {
      return;
    }
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/update-handle`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-admin-password": adminPassword },
        body: JSON.stringify({ instagramUsername: cleaned }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({})) as { error?: string };
        alert(`Falha ao atualizar @: ${d.error ?? `HTTP ${res.status}`}`);
        return;
      }
      await load();
    } catch {
      alert("Erro de rede ao atualizar @");
    }
  };

  const peakerrRetry = async (orderId: string, serviceIdOverride?: number) => {
    if (!adminPassword) return;
    const svcLabel = serviceIdOverride ? ` (serviço ${serviceIdOverride})` : " (próximo na cadeia)";
    if (!confirm(`Retry este pedido${svcLabel}?`)) return;
    setPeakerrActions((p) => ({ ...p, [orderId]: "loading" }));
    try {
      const body: Record<string, unknown> = {};
      if (serviceIdOverride) body.serviceId = serviceIdOverride;
      const res = await fetch(`/api/admin/peakerr/orders/${orderId}/retry`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-admin-password": adminPassword },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({})) as { error?: string };
        alert(`Falha no retry: ${d.error ?? `HTTP ${res.status}`}`);
        setPeakerrActions((p) => ({ ...p, [orderId]: "error" }));
        return;
      }
      setPeakerrActions((p) => ({ ...p, [orderId]: "ok" }));
      await load();
    } catch {
      alert("Erro de rede durante retry");
      setPeakerrActions((p) => ({ ...p, [orderId]: "error" }));
    }
  };

  const peakerrSchedule = async (orderId: string) => {
    if (!adminPassword) return;
    setPeakerrActions((p) => ({ ...p, [orderId]: "loading" }));
    try {
      const res = await fetch(`/api/admin/peakerr/orders/${orderId}/schedule`, {
        method: "POST",
        headers: { "x-admin-password": adminPassword },
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({})) as { error?: string };
        alert(`Falha ao agendar: ${d.error ?? `HTTP ${res.status}`}`);
        setPeakerrActions((p) => ({ ...p, [orderId]: "error" }));
        return;
      }
      const d = await res.json() as { message?: string };
      alert(d.message ?? "Agendado!");
      setPeakerrActions((p) => ({ ...p, [orderId]: "ok" }));
      await load();
    } catch {
      alert("Erro de rede");
      setPeakerrActions((p) => ({ ...p, [orderId]: "error" }));
    }
  };

  const peakerrDispatchNow = async (orderId: string) => {
    if (!adminPassword) return;
    if (!confirm("Enviar agora para o Peakerr? O delay de agendamento será ignorado.")) return;
    setPeakerrActions((p) => ({ ...p, [orderId]: "loading" }));
    try {
      const res = await fetch(`/api/admin/peakerr/orders/${orderId}/dispatch-now`, {
        method: "POST",
        headers: { "x-admin-password": adminPassword },
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({})) as { error?: string };
        alert(`Falha no dispatch: ${d.error ?? `HTTP ${res.status}`}`);
        setPeakerrActions((p) => ({ ...p, [orderId]: "error" }));
        return;
      }
      setPeakerrActions((p) => ({ ...p, [orderId]: "ok" }));
      await load();
    } catch {
      alert("Erro de rede");
      setPeakerrActions((p) => ({ ...p, [orderId]: "error" }));
    }
  };

  const peakerrRestoreFromChunks = async (orderId: string) => {
    if (!adminPassword) return;
    if (!confirm("Restaurar o link do Peakerr a partir dos chunks? Só usar quando o pedido tem chunks mas não tem ID Peakerr.")) return;
    setPeakerrActions((p) => ({ ...p, [orderId]: "loading" }));
    try {
      const res = await fetch(`/api/admin/peakerr/orders/${orderId}/restore-from-chunks`, {
        method: "POST",
        headers: { "x-admin-password": adminPassword },
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({})) as { error?: string };
        alert(`Falha ao restaurar: ${d.error ?? `HTTP ${res.status}`}`);
        setPeakerrActions((p) => ({ ...p, [orderId]: "error" }));
        return;
      }
      setPeakerrActions((p) => ({ ...p, [orderId]: "ok" }));
      await load();
    } catch {
      alert("Erro de rede");
      setPeakerrActions((p) => ({ ...p, [orderId]: "error" }));
    }
  };

  const peakerrCancelDispatch = async (orderId: string) => {
    if (!adminPassword) return;
    if (!confirm("Cancelar o agendamento? O pedido voltará a não estar programado.")) return;
    setPeakerrActions((p) => ({ ...p, [orderId]: "loading" }));
    try {
      const res = await fetch(`/api/admin/peakerr/orders/${orderId}/cancel-dispatch`, {
        method: "POST",
        headers: { "x-admin-password": adminPassword },
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({})) as { error?: string };
        alert(`Falha ao cancelar: ${d.error ?? `HTTP ${res.status}`}`);
        setPeakerrActions((p) => ({ ...p, [orderId]: "error" }));
        return;
      }
      setPeakerrActions((p) => ({ ...p, [orderId]: "idle" }));
      await load();
    } catch {
      alert("Erro de rede");
      setPeakerrActions((p) => ({ ...p, [orderId]: "error" }));
    }
  };

  const peakerrResendPostLinkEmail = async (orderId: string) => {
    if (!adminPassword) return;
    setPeakerrActions((p) => ({ ...p, [orderId]: "loading" }));
    try {
      const res = await fetch(`/api/admin/peakerr/orders/${orderId}/resend-post-link-email`, {
        method: "POST",
        headers: { "x-admin-password": adminPassword },
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({})) as { error?: string };
        alert(`Falha ao enviar email: ${d.error ?? `HTTP ${res.status}`}`);
        setPeakerrActions((p) => ({ ...p, [orderId]: "error" }));
        return;
      }
      setPeakerrActions((p) => ({ ...p, [orderId]: "ok" }));
      await load();
    } catch {
      alert("Erro de rede");
      setPeakerrActions((p) => ({ ...p, [orderId]: "error" }));
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await validateAdminPassword(pwd);
    if (result.ok) {
      saveAdminSession(pwd);
      setAdminPassword(pwd);
      setAuthed(true);
      setLoginError("");
    } else {
      setLoginError(
        result.status === 401
          ? "Wrong password"
          : result.status === 503
            ? "Admin password is not configured on the server."
            : "Unable to reach the server.",
      );
      setPwd("");
    }
  };

  const handleLogout = () => {
    clearAdminSession();
    setAdminPassword("");
    setAuthed(false);
    setPwd("");
  };

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/orders");
      const data = await res.json();
      setOrders(data.orders || []);
    } catch (err) {
      console.error("Failed to load orders", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authed) return;
    load();
    const interval = setInterval(load, 30000);
    return () => clearInterval(interval);
  }, [authed]);

  useEffect(() => {
    if (!authed) return;
    void fetchPeakerrBalance();
    void fetchServiceChain();
    void fetchLikesChain();
    void fetchViewsChain();
    void fetchBulkSyncSchedule();
    const interval = setInterval(() => void fetchPeakerrBalance(), 5 * 60_000);
    return () => clearInterval(interval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed]);

  // Poll unread count every 60s; fetch full inbox when switching to inbox view
  useEffect(() => {
    if (!authed) return;
    void fetchUnreadCount();
    const interval = setInterval(() => void fetchUnreadCount(), 60_000);
    return () => clearInterval(interval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed]);

  // On mount, check if there's already an active bulk job running on the server
  useEffect(() => {
    if (!authed || !adminPassword) return;
    fetch("/api/admin/email/bulk-status", {
      headers: { "x-admin-password": adminPassword },
    })
      .then((r) => r.json())
      .then((d: { job: BulkJobStatus | null }) => {
        if (d.job) setBulkJob(d.job);
      })
      .catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed]);

  // Poll bulk job status every 5s while job is active
  useEffect(() => {
    if (!bulkJob || bulkJob.done || !adminPassword) return;
    const interval = setInterval(() => {
      fetch("/api/admin/email/bulk-status", {
        headers: { "x-admin-password": adminPassword },
      })
        .then((r) => r.json())
        .then((d: { job: BulkJobStatus | null }) => {
          if (d.job) setBulkJob(d.job);
        })
        .catch(() => {});
    }, 5_000);
    return () => clearInterval(interval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bulkJob?.id, bulkJob?.done]);

  useEffect(() => {
    if (!authed || viewMode !== "inbox") return;
    void fetchInbox();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed, viewMode]);

  // Reset shift-click anchor whenever the user switches tabs or search changes
  useEffect(() => {
    lastSelectedIndexRef.current = null;
  }, [filter, searchQuery]);

  const updateStatus = async (id: string, status: Order["status"]) => {
    await fetch(`/api/orders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    // Status change may trigger an auto-email — invalidate history cache so
    // the new entry shows up next time the section is opened.
    setHistoryByOrder((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    await load();
  };

  // Mark an awaiting_payment pre-order as paid. Server transitions to
  // pending + stamps paidAt + fires auto_received in the background.
  const markPaid = async (id: string) => {
    if (!adminPassword) {
      alert("Sessão expirada. Por favor faz login novamente.");
      return;
    }
    if (!confirm("Marcar este pré-pedido como pago? O cliente receberá um email de confirmação.")) {
      return;
    }
    try {
      const res = await fetch(`/api/admin/orders/${id}/mark-paid`, {
        method: "POST",
        headers: { "x-admin-password": adminPassword },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        alert(`Não foi possível marcar como pago: ${data?.error ?? `HTTP ${res.status}`}`);
        return;
      }
      // Invalidate history so the new auto_received entry appears.
      setHistoryByOrder((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      await load();
    } catch (err) {
      console.error("mark-paid failed", err);
      alert("Não foi possível contactar o servidor. Tenta novamente.");
    }
  };

  // Delete an order from the JSON store. Used to clean up abandoned
  // pre-orders or bad test data. Confirmation prompt is mandatory — this
  // is destructive and not undoable.
  const deleteOrder = async (id: string) => {
    if (!adminPassword) {
      alert("Sessão expirada. Por favor faz login novamente.");
      return;
    }
    if (!confirm("Apagar este pedido permanentemente? Esta acção não pode ser desfeita.")) {
      return;
    }
    try {
      const res = await fetch(`/api/admin/orders/${id}`, {
        method: "DELETE",
        headers: { "x-admin-password": adminPassword },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        alert(`Não foi possível apagar: ${data?.error ?? `HTTP ${res.status}`}`);
        return;
      }
      // Drop any UI state for this order so nothing references a stale id.
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      setExpandedOrders((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      setHistoryByOrder((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      await load();
    } catch (err) {
      console.error("delete order failed", err);
      alert("Couldn't reach the server. Try again.");
    }
  };

  const fetchHistory = useCallback(
    async (orderId: string, opts?: { silent?: boolean }) => {
      if (!adminPassword) return;
      setHistoryByOrder((prev) => ({ ...prev, [orderId]: prev[orderId] ?? null }));
      try {
        const res = await fetch(
          `/api/admin/email/history?orderId=${encodeURIComponent(orderId)}`,
          { headers: { "x-admin-password": adminPassword } },
        );
        if (!res.ok) {
          console.error(`Email history fetch failed for ${orderId}: HTTP ${res.status}`);
          if (!opts?.silent) {
            alert(
              res.status === 401
                ? "Sessão expirada. Por favor faz login novamente."
                : `Não foi possível carregar o histórico (servidor devolveu ${res.status}).`,
            );
          }
          setHistoryByOrder((prev) => {
            const next = { ...prev };
            delete next[orderId];
            return next;
          });
          return;
        }
        const data = await res.json();
        setHistoryByOrder((prev) => ({
          ...prev,
          [orderId]: Array.isArray(data?.emails) ? data.emails : [],
        }));
      } catch (err) {
        console.error("Failed to load email history", err);
        if (!opts?.silent) {
          alert("Não foi possível contactar o servidor. Verifica a tua ligação.");
        }
        setHistoryByOrder((prev) => {
          const next = { ...prev };
          delete next[orderId];
          return next;
        });
      }
    },
    [adminPassword],
  );

  const fetchLeadStatus = useCallback(async (email: string) => {
    if (!adminPassword || !email) return;
    try {
      const res = await fetch(`/api/admin/leads/status-by-email?email=${encodeURIComponent(email)}`, {
        headers: { "x-admin-password": adminPassword },
      });
      if (!res.ok) return;
      const data = await res.json() as { sequenceStep: number; unsubscribedAt: string | null };
      setLeadStatusByEmail((prev) => ({ ...prev, [email.toLowerCase()]: data }));
    } catch { /* silent */ }
  }, [adminPassword]);

  const toggleHistory = (orderId: string, email?: string) => {
    setExpandedOrders((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) {
        next.delete(orderId);
      } else {
        next.add(orderId);
        if (historyByOrder[orderId] === undefined) {
          void fetchHistory(orderId);
        }
        if (email && leadStatusByEmail[email.toLowerCase()] === undefined) {
          void fetchLeadStatus(email);
        }
      }
      return next;
    });
  };

  const expandAllHistory = (orderIds: string[]) => {
    // Mark all as expanded immediately so the UI opens the rows
    setExpandedOrders((prev) => {
      const next = new Set(prev);
      for (const id of orderIds) next.add(id);
      return next;
    });

    // Fetch missing histories with limited concurrency (3 at a time) to avoid
    // hitting the server rate limit (HTTP 429) when expanding many rows at once.
    const toFetch = orderIds.filter((id) => historyByOrder[id] === undefined);
    if (toFetch.length === 0) return;

    const CONCURRENCY = 3;
    let cursor = 0;
    const runNext = async () => {
      const id = toFetch[cursor++];
      if (!id) return;
      await fetchHistory(id, { silent: true });
      if (cursor < toFetch.length) await runNext();
    };
    // Launch up to CONCURRENCY parallel chains
    const workers = Math.min(CONCURRENCY, toFetch.length);
    for (let i = 0; i < workers; i++) void runNext();
  };

  const collapseAllHistory = (orderIds: string[]) => {
    setExpandedOrders((prev) => {
      const next = new Set(prev);
      for (const id of orderIds) next.delete(id);
      return next;
    });
  };

  const lastSelectedIndexRef = useRef<number | null>(null);

  const handleCheckboxClick = (
    e: React.MouseEvent<HTMLInputElement>,
    orderId: string,
    index: number,
    filteredIds: string[],
  ) => {
    if (e.shiftKey && lastSelectedIndexRef.current !== null) {
      const from = Math.min(lastSelectedIndexRef.current, index);
      const to   = Math.max(lastSelectedIndexRef.current, index);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        const shouldSelect = !prev.has(orderId);
        for (let i = from; i <= to; i++) {
          if (shouldSelect) next.add(filteredIds[i]);
          else next.delete(filteredIds[i]);
        }
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (next.has(orderId)) next.delete(orderId);
        else next.add(orderId);
        return next;
      });
    }
    lastSelectedIndexRef.current = index;
  };

  const clearSelection = () => setSelectedIds(new Set());

  // Bulk delete all currently selected orders. Confirmation is mandatory —
  // this is destructive and not undoable. Runs deletes with limited
  // concurrency to avoid hammering the API.
  const [deletingSelected, setDeletingSelected] = useState(false);
  const deleteSelected = async () => {
    if (!adminPassword || deletingSelected) return;
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    if (!confirm(`Apagar ${ids.length} pedido${ids.length > 1 ? "s" : ""} permanentemente? Esta acção não pode ser desfeita.`)) {
      return;
    }
    setDeletingSelected(true);
    try {
      const CONCURRENCY = 4;
      let cursor = 0;
      let failed = 0;
      const runNext = async () => {
        const id = ids[cursor++];
        if (!id) return;
        try {
          const res = await fetch(`/api/admin/orders/${id}`, {
            method: "DELETE",
            headers: { "x-admin-password": adminPassword },
          });
          if (!res.ok) failed++;
        } catch {
          failed++;
        }
        if (cursor < ids.length) await runNext();
      };
      const workers = Math.min(CONCURRENCY, ids.length);
      await Promise.all(Array.from({ length: workers }, () => runNext()));
      setSelectedIds(new Set());
      setExpandedOrders((prev) => {
        const next = new Set(prev);
        for (const id of ids) next.delete(id);
        return next;
      });
      setHistoryByOrder((prev) => {
        const next = { ...prev };
        for (const id of ids) delete next[id];
        return next;
      });
      if (failed > 0) {
        alert(`${failed} de ${ids.length} pedidos não puderam ser apagados.`);
      }
      await load();
    } finally {
      setDeletingSelected(false);
    }
  };

  const openModalForOrder = (order: Order) => {
    setModalInitial(null);
    setModalOrders([toModalOrder(order)]);
  };

  const openModalForReply = (reply: { messageId: string; fromEmail: string; fromName: string | null; subject: string; orderId: string | null }) => {
    // Try to find the linked order; fall back to a minimal stub.
    const linked = reply.orderId ? orders.find((o) => o.id === reply.orderId) : undefined;
    const modalOrder: ModalOrder = linked
      ? toModalOrder(linked)
      : {
          id: reply.messageId,
          customerName: reply.fromName ?? "",
          customerEmail: reply.fromEmail,
          instagramUsername: "",
          quantity: 0,
          planName: "",
        };
    setModalInitial({
      templateId: "custom",
      subject: reply.subject.startsWith("Re:") ? reply.subject : `Re: ${reply.subject}`,
      bodyHtml: "<p></p>",
    });
    setModalOrders([modalOrder]);
  };

  const openModalForSelection = () => {
    const list = orders
      .filter((o) => selectedIds.has(o.id))
      .map(toModalOrder);
    if (list.length > 0) setModalOrders(list);
  };

  const deselectRecovered = async () => {
    if (!adminPassword || deselectingRecovered) return;
    setDeselectingRecovered(true);
    try {
      const selectedArr = Array.from(selectedIds);
      const results = await Promise.all(
        selectedArr.map(async (id) => {
          if (historyByOrder[id] !== undefined) {
            return { id, history: historyByOrder[id] ?? [] };
          }
          try {
            const res = await fetch(
              `/api/admin/email/history?orderId=${encodeURIComponent(id)}`,
              { headers: { "x-admin-password": adminPassword } },
            );
            if (!res.ok) return { id, history: [] as EmailLogEntry[] };
            const data = await res.json();
            return { id, history: (Array.isArray(data?.emails) ? data.emails : []) as EmailLogEntry[] };
          } catch {
            return { id, history: [] as EmailLogEntry[] };
          }
        }),
      );
      setHistoryByOrder((prev) => {
        const next = { ...prev };
        for (const { id, history } of results) next[id] = history;
        return next;
      });
      const recoveredIds = new Set(
        results
          .filter(({ history }) =>
            history.some((e) => e.templateId === "cart_recovery" && e.status === "sent"),
          )
          .map(({ id }) => id),
      );
      if (recoveredIds.size === 0) {
        alert("Nenhum dos seleccionados recebeu email de recuperação ainda.");
        return;
      }
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const id of recoveredIds) next.delete(id);
        return next;
      });
    } finally {
      setDeselectingRecovered(false);
    }
  };

  const handleSent = (sentOrderIds: string[]) => {
    // Clear cached history for affected orders so the new entry appears.
    // Collect which ones need a refetch (currently expanded) and then
    // rate-limit the fetches (3 at a time) to avoid HTTP 429.
    const toRefetch: string[] = [];
    setHistoryByOrder((prev) => {
      const next = { ...prev };
      for (const id of sentOrderIds) {
        delete next[id];
        if (expandedOrders.has(id)) toRefetch.push(id);
      }
      return next;
    });
    clearSelection();

    if (toRefetch.length === 0) return;
    const CONCURRENCY = 3;
    let cursor = 0;
    const runNext = async () => {
      const id = toRefetch[cursor++];
      if (!id) return;
      await fetchHistory(id, { silent: true });
      if (cursor < toRefetch.length) await runNext();
    };
    const workers = Math.min(CONCURRENCY, toRefetch.length);
    for (let i = 0; i < workers; i++) void runNext();
  };

  if (!authed) {
    return (
      <div style={loginStyles.page}>
        <form onSubmit={handleLogin} style={loginStyles.card}>
          <h1 style={loginStyles.title}>🔒 Acesso Admin</h1>
          <p style={loginStyles.subtitle}>Área restrita</p>
          <input
            type="password"
            value={pwd}
            onChange={(e) => setPwd(e.target.value)}
            placeholder="Inserir password"
            style={loginStyles.input}
            autoFocus
          />
          {loginError && <div style={loginStyles.error}>{loginError}</div>}
          <button type="submit" style={loginStyles.button}>
            Entrar →
          </button>
        </form>
      </div>
    );
  }

  // Search applies across ALL tabs (email/handle/id contains). Empty query
  // means "no search" so the result set equals the full list.
  const trimmedQuery = searchQuery.trim().toLowerCase();
  const matchesSearch = (o: Order): boolean => {
    if (!trimmedQuery) return true;
    const handle = o.instagramUsername.toLowerCase();
    const email = o.customerEmail.toLowerCase();
    const id = o.id.toLowerCase();
    const q = trimmedQuery.replace(/^@+/, "");
    return handle.includes(q) || email.includes(q) || id.includes(q);
  };

  const baseFiltered = orders.filter(matchesSearch);

  const now = Date.now();
  const isAbandoned = (o: Order) =>
    o.status === "awaiting_payment" &&
    now - new Date(o.createdAt).getTime() > ABANDONED_THRESHOLD_MS;

  // Covers __needs_handle__ stubs AND email-as-handle orders — both need the
  // operator to fix the @ before dispatch can succeed.
  const needsHandleFix = (o: Order) => isNeedsHandle(o) || isEmailHandle(o.instagramUsername);
  const needsPostLink = (o: Order) => (o.peakerrStatus ?? "").toLowerCase().includes("post link required");

  let filtered: Order[];
  if (filter === "all") {
    filtered = baseFiltered;
  } else if (filter === "needs_handle") {
    filtered = baseFiltered.filter(needsHandleFix);
  } else if (filter === "needs_post_link") {
    filtered = baseFiltered.filter(needsPostLink);
  } else {
    filtered = baseFiltered.filter((o) => o.status === filter && !needsHandleFix(o));
  }
  if (filter === "awaiting_payment" && hideAbandoned) {
    filtered = filtered.filter((o) => !isAbandoned(o));
  }

  // Counts reflect the search-filtered set so a search narrows the badges
  // too — easier to spot "all 3 of Bob's orders are completed" at a glance.
  // Status-bucket counts EXCLUDE needs_handle/email stubs so they only appear
  // in the dedicated "Falta @" tab and don't double-count.
  const counts = {
    needs_handle: baseFiltered.filter(needsHandleFix).length,
    needs_post_link: baseFiltered.filter(needsPostLink).length,
    awaiting_payment: baseFiltered.filter((o) => o.status === "awaiting_payment" && !needsHandleFix(o)).length,
    pending: baseFiltered.filter((o) => o.status === "pending" && !needsHandleFix(o)).length,
    submitted: baseFiltered.filter((o) => o.status === "submitted" && !needsHandleFix(o)).length,
    in_progress: baseFiltered.filter((o) => o.status === "in_progress" && !needsHandleFix(o)).length,
    completed: baseFiltered.filter((o) => o.status === "completed" && !needsHandleFix(o)).length,
    partial: baseFiltered.filter((o) => o.status === "partial" && !needsHandleFix(o)).length,
    cancelled: baseFiltered.filter((o) => o.status === "cancelled" && !needsHandleFix(o)).length,
  };

  return (
    <div style={s.page}>
      {selectedIds.size > 0 && (
        <div style={s.selectionBar}>
          <span style={s.selectionCount}>
            {selectedIds.size} pedido{selectedIds.size > 1 ? "s" : ""} seleccionado{selectedIds.size > 1 ? "s" : ""}
          </span>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button onClick={openModalForSelection} style={s.bulkSendBtn}>
              ✉️ Enviar Email
            </button>
            {filter === "awaiting_payment" && (
              <button
                onClick={() => void deselectRecovered()}
                disabled={deselectingRecovered}
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  padding: "5px 14px",
                  borderRadius: 6,
                  cursor: deselectingRecovered ? "wait" : "pointer",
                  background: "rgba(251,146,60,0.1)",
                  border: "1px solid rgba(251,146,60,0.35)",
                  color: "#fb923c",
                  opacity: deselectingRecovered ? 0.6 : 1,
                }}
                title="Remover da selecção todos os leads que já receberam email de recuperação"
              >
                {deselectingRecovered ? "⏳ Verificando..." : "🔁 Desmarcar recuperados"}
              </button>
            )}
            {selectedIds.size > 1 && (
              <button
                onClick={() => void deleteSelected()}
                disabled={deletingSelected}
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  padding: "5px 14px",
                  borderRadius: 6,
                  cursor: deletingSelected ? "wait" : "pointer",
                  background: "rgba(239,68,68,0.12)",
                  border: "1px solid rgba(239,68,68,0.4)",
                  color: "#ef4444",
                  opacity: deletingSelected ? 0.6 : 1,
                }}
                title="Apagar permanentemente todos os pedidos seleccionados"
              >
                {deletingSelected ? "⏳ A apagar..." : `🗑️ Apagar ${selectedIds.size}`}
              </button>
            )}
            <button onClick={clearSelection} style={s.bulkClearBtn}>
              Limpar selecção
            </button>
          </div>
        </div>
      )}

      <div style={{ position: "sticky", top: 0, zIndex: 100, background: "#12111a", borderBottom: "1px solid rgba(255,255,255,0.08)", display: "flex", alignItems: "stretch", padding: "0 20px", gap: 0, overflowX: "auto", scrollbarWidth: "none" }}>
        <span style={{ fontWeight: 900, color: "#ec4899", fontSize: 13, alignSelf: "center", marginRight: 20, letterSpacing: "-0.3px" }}>InstaPop</span>
        <button onClick={() => setViewMode("orders")} style={{ padding: "13px 18px", color: viewMode === "orders" ? "#fff" : "rgba(255,255,255,0.55)", fontWeight: viewMode === "orders" ? 700 : 600, fontSize: 13, textDecoration: "none", borderBottom: viewMode === "orders" ? "2px solid #ec4899" : "2px solid transparent", background: viewMode === "orders" ? "rgba(236,72,153,0.07)" : "none", display: "flex", alignItems: "center", gap: 6, border: "none", cursor: "pointer", fontFamily: "inherit" }}>📋 Pedidos</button>
        <button onClick={() => setViewMode("inbox")} style={{ padding: "13px 18px", color: viewMode === "inbox" ? "#fff" : "rgba(255,255,255,0.55)", fontWeight: viewMode === "inbox" ? 700 : 600, fontSize: 13, textDecoration: "none", borderBottom: viewMode === "inbox" ? "2px solid #ec4899" : "2px solid transparent", background: viewMode === "inbox" ? "rgba(236,72,153,0.07)" : "none", display: "flex", alignItems: "center", gap: 6, border: "none", cursor: "pointer", fontFamily: "inherit", position: "relative" }}>
          📬 Caixa de Entrada
          {unreadCount > 0 && (
            <span style={{ background: "#ec4899", color: "#fff", fontSize: 10, fontWeight: 800, borderRadius: 999, padding: "1px 6px", minWidth: 16, textAlign: "center", lineHeight: "16px" }}>
              {unreadCount}
            </span>
          )}
        </button>
        <button onClick={() => { setViewMode("health"); if (!health) void fetchHealth(); }} style={{ padding: "13px 18px", color: viewMode === "health" ? "#fff" : "rgba(255,255,255,0.55)", fontWeight: viewMode === "health" ? 700 : 600, fontSize: 13, borderBottom: viewMode === "health" ? "2px solid #ec4899" : "2px solid transparent", background: viewMode === "health" ? "rgba(236,72,153,0.07)" : "none", display: "flex", alignItems: "center", gap: 6, border: "none", cursor: "pointer", fontFamily: "inherit" }}>🔍 Saúde</button>
        <button onClick={() => setViewMode("plans")} style={{ padding: "13px 18px", color: viewMode === "plans" ? "#fff" : "rgba(255,255,255,0.55)", fontWeight: viewMode === "plans" ? 700 : 600, fontSize: 13, borderBottom: viewMode === "plans" ? "2px solid #ec4899" : "2px solid transparent", background: viewMode === "plans" ? "rgba(236,72,153,0.07)" : "none", display: "flex", alignItems: "center", gap: 6, border: "none", cursor: "pointer", fontFamily: "inherit" }}>📊 Planos</button>
        <button onClick={() => { setViewMode("offers"); if (spToast === null) { fetch("/api/features").then(r => r.json() as Promise<{ quizSocialProofToast?: boolean }>).then(d => setSpToast(d.quizSocialProofToast !== false)).catch(() => setSpToast(true)); } }} style={{ padding: "13px 18px", color: viewMode === "offers" ? "#fff" : "rgba(255,255,255,0.55)", fontWeight: viewMode === "offers" ? 700 : 600, fontSize: 13, borderBottom: viewMode === "offers" ? "2px solid #ec4899" : "2px solid transparent", background: viewMode === "offers" ? "rgba(236,72,153,0.07)" : "none", display: "flex", alignItems: "center", gap: 6, border: "none", cursor: "pointer", fontFamily: "inherit" }}>🎯 Ofertas</button>
        <button onClick={() => { setViewMode("leads"); void fetchLeads(); }} style={{ padding: "13px 18px", color: viewMode === "leads" ? "#fff" : "rgba(255,255,255,0.55)", fontWeight: viewMode === "leads" ? 700 : 600, fontSize: 13, borderBottom: viewMode === "leads" ? "2px solid #ec4899" : "2px solid transparent", background: viewMode === "leads" ? "rgba(236,72,153,0.07)" : "none", display: "flex", alignItems: "center", gap: 6, border: "none", cursor: "pointer", fontFamily: "inherit" }}>🔔 Não convertidos</button>
        <div style={{ flex: 1 }} />
        <button onClick={load} style={{ background: "none", border: "none", color: "rgba(255,255,255,0.5)", cursor: "pointer", fontSize: 16, padding: "0 10px", alignSelf: "center" }} title="Actualizar">↻</button>
        <button
          onClick={() => { setTestEmailOpen(true); setTestEmailStatus("idle"); setTestEmailError(""); setTestEmailTo(""); }}
          style={{ background: "rgba(139,92,246,0.12)", border: "1px solid rgba(139,92,246,0.3)", color: "rgba(139,92,246,0.9)", borderRadius: 8, padding: "6px 14px", cursor: "pointer", fontSize: 12, fontWeight: 600, alignSelf: "center", marginLeft: 8 }}
          title="Enviar um email de teste para verificar a configuração"
        >🧪 Email Teste</button>
        <button
          onClick={() => { setSeqTestOpen(true); setSeqTestStatus("idle"); setSeqTestError(""); setSeqTestResult(""); }}
          style={{ background: "rgba(236,72,153,0.12)", border: "1px solid rgba(236,72,153,0.3)", color: "rgba(236,72,153,0.9)", borderRadius: 8, padding: "6px 14px", cursor: "pointer", fontSize: 12, fontWeight: 600, alignSelf: "center", marginLeft: 8 }}
          title="Testar os emails de follow-up da sequência de 30 dias"
        >📨 Testar Follow-up</button>
        <button onClick={handleLogout} style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.6)", borderRadius: 8, padding: "6px 14px", cursor: "pointer", fontSize: 12, fontWeight: 600, alignSelf: "center", marginLeft: 8 }}>Sair</button>
      </div>

      {/* ── BULK EMAIL PROGRESS BAR ─────────────────────────────────────── */}
      {bulkJob && (
        <div style={{
          position: "sticky", top: 42, zIndex: 99,
          background: bulkJob.done
            ? (bulkJob.failed === bulkJob.total ? "#3b0000" : "#0a2a0a")
            : "#1a1030",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          padding: "10px 20px",
          display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap",
        }}>
          {bulkJob.done ? (
            <>
              <span style={{ fontSize: 13, fontWeight: 700, color: bulkJob.failed === bulkJob.total ? "#f87171" : "#4ade80" }}>
                {bulkJob.failed === bulkJob.total
                  ? `✗ Envio falhou (${bulkJob.failed} erros)`
                  : `✓ ${bulkJob.sent} email${bulkJob.sent !== 1 ? "s" : ""} enviados${bulkJob.failed > 0 ? ` · ${bulkJob.failed} falharam` : ""}`}
              </span>
              <span style={{ fontSize: 12, color: "rgba(255,255,255,0.35)" }}>
                {bulkJob.label}
              </span>
            </>
          ) : (
            <>
              <span style={{ fontSize: 13, fontWeight: 700, color: "#c084fc" }}>
                📧 A enviar emails…
              </span>
              <div style={{ flex: 1, minWidth: 160, height: 6, background: "rgba(255,255,255,0.08)", borderRadius: 3, overflow: "hidden" }}>
                <div style={{
                  height: "100%",
                  width: `${bulkJob.total > 0 ? Math.round((bulkJob.sent / bulkJob.total) * 100) : 0}%`,
                  background: "linear-gradient(90deg, #8b5cf6, #ec4899)",
                  borderRadius: 3,
                  transition: "width 0.4s ease",
                }} />
              </div>
              <span style={{ fontSize: 12, color: "rgba(255,255,255,0.6)", whiteSpace: "nowrap" }}>
                {bulkJob.sent}/{bulkJob.total}
                {bulkJob.nextBatchIn !== null && bulkJob.nextBatchIn > 0
                  ? ` · próximo lote em ${bulkJob.nextBatchIn}s`
                  : ""}
              </span>
              <span style={{ fontSize: 11, color: "rgba(255,255,255,0.3)" }}>{bulkJob.label}</span>
            </>
          )}
          <div style={{ marginLeft: "auto" }}>
            <button
              onClick={() => setBulkJob(null)}
              style={{ background: "none", border: "none", color: "rgba(255,255,255,0.35)", cursor: "pointer", fontSize: 16, lineHeight: 1, padding: "0 4px" }}
              title="Fechar barra de progresso"
            >✕</button>
          </div>
        </div>
      )}

      {/* ── HEALTH VIEW ─────────────────────────────────────────────────── */}
      {viewMode === "health" && (
        <div style={{ padding: "24px 20px", maxWidth: 900 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 24, flexWrap: "wrap" }}>
            <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>🔍 Health Check</h1>
            <span style={{ fontSize: 13, color: "rgba(255,255,255,0.4)" }}>Pedidos que precisam de atenção</span>
            <div style={{ flex: 1 }} />
            <button
              onClick={() => void fetchHealth()}
              disabled={healthLoading}
              style={{ background: "rgba(139,92,246,0.15)", border: "1px solid rgba(139,92,246,0.3)", color: "#a78bfa", borderRadius: 7, padding: "6px 16px", cursor: healthLoading ? "wait" : "pointer", fontSize: 12, fontWeight: 700, opacity: healthLoading ? 0.6 : 1 }}
            >
              {healthLoading ? "A verificar…" : "↻ Actualizar"}
            </button>
          </div>

          {healthError && (
            <div style={{ color: "#f87171", background: "rgba(248,113,113,0.1)", border: "1px solid rgba(248,113,113,0.3)", borderRadius: 8, padding: "12px 16px", marginBottom: 16 }}>
              ⚠️ {healthError}
            </div>
          )}

          {healthLoading && !health && (
            <div style={{ color: "rgba(255,255,255,0.4)", fontSize: 14, padding: "40px 0", textAlign: "center" }}>A carregar…</div>
          )}

          {health && (() => {
            const isFollower = (o: { planSlug: string | null }) =>
              !o.planSlug?.startsWith("likes-") && !o.planSlug?.startsWith("views-");
            const isLikes   = (o: { planSlug: string | null }) => o.planSlug?.startsWith("likes-") ?? false;
            const isViews   = (o: { planSlug: string | null }) => o.planSlug?.startsWith("views-") ?? false;

            const filterHealth = (pred: (o: { planSlug: string | null }) => boolean) => ({
              stubs:                health.stubs.filter(pred),
              paidNoDispatch:       health.paidNoDispatch.filter(pred),
              stuckPendingDispatch: health.stuckPendingDispatch.filter(pred),
              peakerrFailed:        health.peakerrFailed.filter(pred),
              longInProgressNoId:   health.longInProgressNoId.filter(pred),
            });

            const serviceGroups: { label: string; icon: string; accentColor: string; data: ReturnType<typeof filterHealth> }[] = [
              { label: "Seguidores", icon: "👥", accentColor: "#a78bfa", data: filterHealth(isFollower) },
              { label: "Likes",     icon: "❤️",  accentColor: "#f87171", data: filterHealth(isLikes) },
              { label: "Views",     icon: "🎬",  accentColor: "#60a5fa", data: filterHealth(isViews) },
            ];

            const subsections: { key: keyof ReturnType<typeof filterHealth>; label: string; icon: string; color: string; borderColor: string; suggestion: string }[] = [
              { key: "stubs",                label: "Pago — sem @ ainda",              icon: "⚠️", color: "rgba(251,191,36,0.08)",  borderColor: "rgba(251,191,36,0.35)",  suggestion: "Email enviado ao cliente. Aguarda resposta, edita o @ e usa Dispatch Now." },
              { key: "paidNoDispatch",       label: "Pago — sem despacho",             icon: "🚨", color: "rgba(248,113,113,0.08)", borderColor: "rgba(248,113,113,0.4)",  suggestion: "Verifica se o @ e o post link estão correctos e clica Dispatch Now." },
              { key: "stuckPendingDispatch", label: "Bloqueado em pending dispatch (>30 min)", icon: "⏳", color: "rgba(251,146,60,0.08)",  borderColor: "rgba(251,146,60,0.35)",  suggestion: "Clica Dispatch Now manualmente no pedido." },
              { key: "peakerrFailed",        label: "Falha Peakerr",                   icon: "❌", color: "rgba(248,113,113,0.08)", borderColor: "rgba(248,113,113,0.4)",  suggestion: "Verifica o saldo Peakerr e usa Retry no pedido." },
              { key: "longInProgressNoId",   label: "Em andamento — sem ID Peakerr (>48h)", icon: "🔴", color: "rgba(239,68,68,0.08)",   borderColor: "rgba(239,68,68,0.35)",   suggestion: "Nunca foi despachado ao Peakerr. Verifica o pagamento e clica Dispatch Now." },
            ];

            const totalIssues = serviceGroups.reduce(
              (sum, g) => sum + Object.values(g.data).reduce((s, arr) => s + arr.length, 0),
              0,
            );

            const renderOrderRow = (o: typeof health.stubs[0]) => (
              <div key={o.id} style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", background: "rgba(0,0,0,0.2)", borderRadius: 8, padding: "10px 14px" }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: "#e2e8f0", minWidth: 130 }}>{o.customerEmail}</span>
                <span style={{ fontSize: 12, color: "#a78bfa", fontWeight: 600 }}>
                  {o.planSlug?.startsWith("likes-") || o.planSlug?.startsWith("views-")
                    ? "📎 post link upsell"
                    : "@" + o.instagramUsername.replace(/^__needs_handle__/i, "?").replace(/^@+/, "")}
                </span>
                <span style={{ fontSize: 11, color: "rgba(255,255,255,0.5)" }}>{o.planName} · {(o.quantity ?? 0).toLocaleString("en-US")}</span>
                {o.perfectpayOrderId && (
                  <span style={{ fontSize: 10, color: "rgba(255,255,255,0.35)", fontFamily: "monospace" }}>{o.perfectpayOrderId}</span>
                )}
                {o.peakerrStatus && (
                  <span style={{ fontSize: 10, color: "rgba(255,255,255,0.35)" }}>[{o.peakerrStatus}]</span>
                )}
                <span style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", marginLeft: "auto" }}>
                  {o.createdAt ? new Date(o.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}
                </span>
                <button
                  onClick={() => { setViewMode("orders"); setSearchQuery(o.id); setFilter("all"); }}
                  style={{ background: "rgba(139,92,246,0.2)", border: "1px solid rgba(139,92,246,0.4)", color: "#c4b5fd", fontSize: 11, fontWeight: 600, padding: "3px 10px", borderRadius: 5, cursor: "pointer", whiteSpace: "nowrap" }}
                >
                  Ver pedido →
                </button>
              </div>
            );

            return (
              <>
                {totalIssues === 0 && (
                  <div style={{ textAlign: "center", padding: "60px 0", color: "#4ade80", fontSize: 16, fontWeight: 700 }}>
                    ✅ Tudo limpo — sem problemas a resolver
                  </div>
                )}

                {serviceGroups.map(({ label, icon, accentColor, data }) => {
                  const groupTotal = Object.values(data).reduce((s, arr) => s + arr.length, 0);
                  return (
                    <div key={label} style={{ marginBottom: 28 }}>
                      {/* Service group header */}
                      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12, paddingBottom: 8, borderBottom: `1px solid ${accentColor}33` }}>
                        <span style={{ fontSize: 18 }}>{icon}</span>
                        <span style={{ fontWeight: 800, fontSize: 15, color: accentColor }}>{label}</span>
                        {groupTotal > 0
                          ? <span style={{ background: accentColor + "22", color: accentColor, fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "1px 9px", border: `1px solid ${accentColor}44` }}>{groupTotal} problema{groupTotal !== 1 ? "s" : ""}</span>
                          : <span style={{ fontSize: 12, color: "#4ade80", fontWeight: 600 }}>✅ Tudo limpo</span>
                        }
                      </div>

                      {groupTotal === 0 && (
                        <div style={{ color: "rgba(255,255,255,0.3)", fontSize: 13, paddingLeft: 4, paddingBottom: 4 }}>Sem problemas neste serviço.</div>
                      )}

                      {subsections.map(({ key, label: subLabel, icon: subIcon, color, borderColor, suggestion }) => {
                        const items = data[key];
                        if (items.length === 0) return null;
                        return (
                          <div key={key} style={{ background: color, border: `1px solid ${borderColor}`, borderRadius: 12, padding: "16px 20px", marginBottom: 10 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
                              <span style={{ fontSize: 15 }}>{subIcon}</span>
                              <span style={{ fontWeight: 700, fontSize: 13, color: "#fff" }}>{subLabel}</span>
                              <span style={{ background: "rgba(255,255,255,0.1)", color: "#fff", fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "1px 8px" }}>{items.length}</span>
                              <span style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", marginLeft: 4 }}>→ {suggestion}</span>
                            </div>
                            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                              {items.map(renderOrderRow)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </>
            );
          })()}
        </div>
      )}

      {/* ── INBOX VIEW ──────────────────────────────────────────────────── */}
      {viewMode === "inbox" && (
        <div style={{ padding: "24px 20px", maxWidth: 820 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 20, flexWrap: "wrap" }}>
            <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>📬 Inbox</h1>
            <span style={{ fontSize: 13, color: "rgba(255,255,255,0.4)" }}>
              Respostas de clientes aos emails enviados
            </span>
            <div style={{ flex: 1 }} />
            {unreadCount > 0 && (
              <button
                onClick={() => void markAllRead()}
                style={{ background: "rgba(236,72,153,0.12)", border: "1px solid rgba(236,72,153,0.35)", color: "#ec4899", borderRadius: 7, padding: "6px 14px", cursor: "pointer", fontSize: 12, fontWeight: 600 }}
              >
                ✓ Marcar todas como lidas
              </button>
            )}
            <button
              onClick={() => void triggerInboxPoll()}
              disabled={inboxPolling}
              style={{ background: "rgba(99,102,241,0.12)", border: "1px solid rgba(99,102,241,0.35)", color: "#818cf8", borderRadius: 7, padding: "6px 14px", cursor: inboxPolling ? "wait" : "pointer", fontSize: 12, fontWeight: 600, opacity: inboxPolling ? 0.6 : 1 }}
            >
              {inboxPolling ? "⏳ A verificar…" : "🔄 Verificar agora"}
            </button>
            {replies.length > 0 && (() => {
              const allOpen = replies.every((r) => expandedReplies.has(r.id));
              return (
                <button
                  onClick={() => {
                    if (allOpen) {
                      setExpandedReplies(new Set());
                    } else {
                      setExpandedReplies(new Set(replies.map((r) => r.id)));
                      const toMark = replies.filter((r) => !r.isRead).map((r) => r.id);
                      toMark.forEach((id) => void markReplyRead(id));
                    }
                  }}
                  style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.12)", color: "rgba(255,255,255,0.7)", borderRadius: 7, padding: "6px 14px", cursor: "pointer", fontSize: 12, fontWeight: 600 }}
                >
                  {allOpen ? "▴ Recolher tudo" : "▾ Expandir tudo"}
                </button>
              );
            })()}
            <button
              onClick={() => void fetchInbox()}
              style={{ background: "none", border: "none", color: "rgba(255,255,255,0.5)", cursor: "pointer", fontSize: 18, padding: "0 4px" }}
              title="Actualizar"
            >↻</button>
          </div>

          {inboxLoading && replies.length === 0 && (
            <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 14 }}>A carregar…</p>
          )}
          {!inboxLoading && replies.length === 0 && (
            <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 12, padding: "48px 24px", textAlign: "center" }}>
              <div style={{ fontSize: 40, marginBottom: 12 }}>📭</div>
              <p style={{ color: "rgba(255,255,255,0.45)", margin: 0 }}>Nenhuma resposta de clientes encontrada.</p>
              <p style={{ color: "rgba(255,255,255,0.25)", fontSize: 13, margin: "8px 0 0" }}>
                Clica em "Verificar agora" para forçar uma leitura do Gmail.
              </p>
            </div>
          )}

          {replies.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {replies.map((reply) => {
                const isExpanded = expandedReplies.has(reply.id);
                const preview = reply.textBody?.slice(0, 120).replace(/\n+/g, " ").trim();
                return (
                  <div
                    key={reply.id}
                    style={{
                      background: reply.isRead ? "rgba(255,255,255,0.02)" : "rgba(139,92,246,0.07)",
                      border: reply.isRead ? "1px solid rgba(255,255,255,0.07)" : "1px solid rgba(139,92,246,0.3)",
                      borderRadius: 10,
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{ padding: "12px 16px", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", cursor: "pointer" }}
                      onClick={() => {
                        setExpandedReplies((prev) => {
                          const next = new Set(prev);
                          if (next.has(reply.id)) next.delete(reply.id);
                          else next.add(reply.id);
                          return next;
                        });
                        if (!reply.isRead && !isExpanded) void markReplyRead(reply.id);
                      }}
                    >
                      {!reply.isRead && (
                        <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#ec4899", flexShrink: 0 }} />
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
                          <span style={{ fontWeight: reply.isRead ? 600 : 800, fontSize: 14, color: "#fff" }}>
                            {reply.fromName ? `${reply.fromName} <${reply.fromEmail}>` : reply.fromEmail}
                          </span>
                          <span style={{ fontSize: 12, color: "rgba(255,255,255,0.35)" }}>
                            {new Date(reply.receivedAt).toLocaleString()}
                          </span>
                          {reply.orderId && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setViewMode("orders");
                                setSearchQuery(reply.fromEmail);
                                setFilter("all");
                              }}
                              style={{ fontSize: 11, fontWeight: 600, color: "#a78bfa", background: "rgba(139,92,246,0.12)", border: "1px solid rgba(139,92,246,0.3)", borderRadius: 5, padding: "1px 8px", cursor: "pointer" }}
                            >
                              Ver pedido →
                            </button>
                          )}
                        </div>
                        <div style={{ fontSize: 13, color: "rgba(255,255,255,0.7)", marginTop: 2 }}>
                          <strong>{reply.subject}</strong>
                          {!isExpanded && preview && (
                            <span style={{ color: "rgba(255,255,255,0.4)", marginLeft: 8 }}>— {preview}…</span>
                          )}
                        </div>
                      </div>
                      <span style={{ color: "rgba(255,255,255,0.3)", fontSize: 12 }}>{isExpanded ? "▴" : "▾"}</span>
                    </div>

                    {isExpanded && reply.textBody && (
                      <div style={{ padding: "0 16px 16px" }}>
                        <pre style={{
                          background: "#0d0d1a",
                          border: "1px solid rgba(255,255,255,0.08)",
                          borderRadius: 8,
                          padding: "12px 14px",
                          margin: 0,
                          whiteSpace: "pre-wrap",
                          wordBreak: "break-word",
                          fontSize: 13,
                          color: "#d1d5db",
                          lineHeight: 1.6,
                          maxHeight: 400,
                          overflowY: "auto",
                        }}>
                          {reply.textBody}
                        </pre>
                        <div style={{ marginTop: 10 }}>
                          <button
                            onClick={() => openModalForReply(reply)}
                            style={{ background: "rgba(236,72,153,0.12)", border: "1px solid rgba(236,72,153,0.35)", color: "#ec4899", borderRadius: 7, padding: "6px 14px", cursor: "pointer", fontSize: 12, fontWeight: 700 }}
                          >
                            ✉️ Reply
                          </button>
                        </div>
                      </div>
                    )}
                    {isExpanded && !reply.textBody && (
                      <div style={{ padding: "0 16px 16px" }}>
                        <div style={{ color: "rgba(255,255,255,0.35)", fontSize: 13, marginBottom: 10 }}>(sem corpo de texto)</div>
                        <button
                          onClick={() => openModalForReply(reply)}
                          style={{ background: "rgba(236,72,153,0.12)", border: "1px solid rgba(236,72,153,0.35)", color: "#ec4899", borderRadius: 7, padding: "6px 14px", cursor: "pointer", fontSize: 12, fontWeight: 700 }}
                        >
                          ✉️ Reply
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── PLANS CHART VIEW ─────────────────────────────────────────── */}
      {viewMode === "plans" && (
        <div style={{ padding: "24px 20px", maxWidth: 900, margin: "0 auto" }}>
          <h2 style={{ color: "#fff", fontSize: 18, fontWeight: 800, marginBottom: 20 }}>📊 Best-Selling Plans</h2>
          {planChartData.length === 0 ? (
            <div style={{ color: "rgba(255,255,255,0.4)", textAlign: "center", padding: "80px 0", fontSize: 14 }}>
              No paid orders yet.
            </div>
          ) : (
            <>
              {/* KPI row */}
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 24 }}>
                {(() => {
                  const totalOrders  = planChartData.reduce((s, p) => s + p.orders, 0);
                  const totalRevenue = planChartData.reduce((s, p) => s + p.revenue, 0);
                  const avgTicket    = totalOrders > 0 ? totalRevenue / totalOrders : 0;
                  return [
                    { label: "Plans sold (paid)", value: totalOrders.toString(), color: "139,92,246" },
                    { label: "Total revenue", value: `$${totalRevenue.toFixed(0)}`, color: "16,185,129" },
                    { label: "Avg. ticket", value: avgTicket > 0 ? `$${avgTicket.toFixed(2)}` : "—", color: "251,191,36" },
                    { label: "Best-seller", value: planChartData[0]?.name ?? "-", color: "236,72,153" },
                  ];
                })().map(({ label, value, color }) => (
                  <div key={label} style={{ background: `rgba(${color},0.1)`, border: `1px solid rgba(${color},0.25)`, borderRadius: 12, padding: "14px 20px", flex: 1, minWidth: 140 }}>
                    <div style={{ fontSize: 11, color: "rgba(255,255,255,0.5)", marginBottom: 4 }}>{label}</div>
                    <div style={{ fontSize: 20, fontWeight: 800, color: `rgb(${color})`, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{value}</div>
                  </div>
                ))}
              </div>

              {/* Orders per plan */}
              <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, padding: "20px 16px", marginBottom: 16 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "rgba(255,255,255,0.7)", marginBottom: 16 }}>Orders per plan (paid only)</div>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={planChartData} margin={{ top: 0, right: 8, left: -16, bottom: 64 }}>
                    <XAxis dataKey="name" stroke="rgba(255,255,255,0.25)" tick={{ fontSize: 11, fill: "rgba(255,255,255,0.5)" }} angle={-35} textAnchor="end" interval={0} />
                    <YAxis stroke="rgba(255,255,255,0.25)" tick={{ fontSize: 11, fill: "rgba(255,255,255,0.5)" }} allowDecimals={false} />
                    <Tooltip contentStyle={{ background: "#1a1530", border: "1px solid rgba(139,92,246,0.4)", borderRadius: 8, color: "#fff", fontSize: 12 }} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                    <Bar dataKey="orders" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Revenue per plan */}
              <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, padding: "20px 16px" }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "rgba(255,255,255,0.7)", marginBottom: 16 }}>Revenue per plan (USD)</div>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={planChartData} margin={{ top: 0, right: 8, left: 8, bottom: 64 }}>
                    <XAxis dataKey="name" stroke="rgba(255,255,255,0.25)" tick={{ fontSize: 11, fill: "rgba(255,255,255,0.5)" }} angle={-35} textAnchor="end" interval={0} />
                    <YAxis stroke="rgba(255,255,255,0.25)" tick={{ fontSize: 11, fill: "rgba(255,255,255,0.5)" }} />
                    <Tooltip contentStyle={{ background: "#1a1530", border: "1px solid rgba(16,185,129,0.4)", borderRadius: 8, color: "#fff", fontSize: 12 }} formatter={(v: number) => [`$${v.toFixed(2)}`, "Revenue"]} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                    <Bar dataKey="revenue" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Table */}
              <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, padding: "16px", marginTop: 16 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "rgba(255,255,255,0.7)", marginBottom: 12 }}>Breakdown</div>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
                      {["Plan", "Orders", "Revenue", "Avg. price"].map(h => (
                        <th key={h} style={{ textAlign: "left", padding: "6px 10px", color: "rgba(255,255,255,0.4)", fontWeight: 600 }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {planChartData.map((row, i) => (
                      <tr key={row.name} style={{ borderBottom: "1px solid rgba(255,255,255,0.05)", background: i % 2 === 0 ? "transparent" : "rgba(255,255,255,0.02)" }}>
                        <td style={{ padding: "7px 10px", color: "#e2e8f0", fontWeight: 600 }}>{row.name}</td>
                        <td style={{ padding: "7px 10px", color: "#a78bfa", fontWeight: 700 }}>{row.orders}</td>
                        <td style={{ padding: "7px 10px", color: "#34d399" }}>${row.revenue.toFixed(2)}</td>
                        <td style={{ padding: "7px 10px", color: "rgba(255,255,255,0.5)" }}>${row.orders > 0 ? (row.revenue / row.orders).toFixed(2) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* ── OFFERS VIEW ─────────────────────────────────────────────────── */}
      {viewMode === "offers" && (
        <div style={{ padding: "24px 24px 0" }}>
          {/* Quiz V3 Social Proof Toast toggle */}
          <div style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 12, padding: "16px 20px", marginBottom: 20, display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ color: "#fff", fontWeight: 700, fontSize: 14, marginBottom: 2 }}>🔔 Quiz V3 — Social Proof Notifications</div>
              <div style={{ color: "rgba(255,255,255,0.45)", fontSize: 12 }}>Purchase notifications shown on the quiz result screen (followers, likes, views)</div>
            </div>
            {spToast === null ? (
              <span style={{ color: "rgba(255,255,255,0.35)", fontSize: 12 }}>Loading…</span>
            ) : (
              <button
                disabled={spToastSaving}
                onClick={() => {
                  const next = !spToast;
                  setSpToastSaving(true);
                  fetch("/api/admin/features", {
                    method: "PUT",
                    headers: { "Content-Type": "application/json", "x-admin-password": adminPassword },
                    body: JSON.stringify({ quizSocialProofToast: next }),
                  }).then(() => { setSpToast(next); }).catch(() => {}).finally(() => setSpToastSaving(false));
                }}
                style={{ background: spToast ? "rgba(22,201,106,0.15)" : "rgba(255,255,255,0.06)", border: `1px solid ${spToast ? "#16c96a" : "rgba(255,255,255,0.15)"}`, color: spToast ? "#16c96a" : "rgba(255,255,255,0.5)", borderRadius: 8, padding: "8px 18px", cursor: spToastSaving ? "wait" : "pointer", fontSize: 13, fontWeight: 700, transition: "all 0.2s" }}
              >
                {spToastSaving ? "Saving…" : spToast ? "✓ Active" : "Disabled"}
              </button>
            )}
          </div>
          <AdminOffers adminPassword={adminPassword} />
        </div>
      )}

      {/* ── LEADS (did not convert) VIEW ─────────────────────────────── */}
      {viewMode === "leads" && (
        <div style={{ padding: "24px 20px", maxWidth: 900 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 20, flexWrap: "wrap" }}>
            <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>🔔 Não convertidos</h1>
            <span style={{ fontSize: 13, color: "rgba(255,255,255,0.4)" }}>
              Emails capturados que não chegaram ao checkout (últimas 72h)
            </span>
            <div style={{ flex: 1 }} />
            <button onClick={() => void fetchLeads()} style={{ background: "none", border: "1px solid #3A2860", color: "#A78BFA", borderRadius: 6, padding: "6px 14px", cursor: "pointer", fontSize: 13 }}>↻ Actualizar</button>
          </div>
          {leadsLoading ? (
            <p style={{ color: "rgba(255,255,255,0.5)", fontSize: 14 }}>A carregar…</p>
          ) : leads.length === 0 ? (
            <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 14 }}>Nenhum lead não convertido nas últimas 72h.</p>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid #2A1B4A" }}>
                    {["Email", "Instagram", "Plano", "Recuperação", "Seq.", "Criado em", ""].map(h => (
                      <th key={h} style={{ textAlign: "left", padding: "8px 12px", color: "rgba(255,255,255,0.5)", fontWeight: 600, whiteSpace: "nowrap" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {leads.map(lead => {
                    const isUnsub = Boolean(lead.unsubscribedAt);
                    return (
                    <tr key={lead.id} style={{ borderBottom: "1px solid #1a1330", opacity: isUnsub ? 0.55 : 1 }}>
                      <td style={{ padding: "10px 12px", color: "#e2e8f0" }}>{lead.email}</td>
                      <td style={{ padding: "10px 12px", color: "#A78BFA" }}>@{lead.instagramUsername}</td>
                      <td style={{ padding: "10px 12px", color: "rgba(255,255,255,0.6)" }}>{lead.planName ?? lead.planSlug ?? "—"}</td>
                      <td style={{ padding: "10px 12px" }}>
                        {lead.recoveryEmailSentAt
                          ? <span style={{ color: "#6ee7b7", fontSize: 12 }}>✓ {new Date(lead.recoveryEmailSentAt).toLocaleString("pt-PT")}</span>
                          : <span style={{ color: "rgba(255,255,255,0.3)", fontSize: 12 }}>Aguarda 15 min</span>}
                      </td>
                      <td style={{ padding: "10px 12px", whiteSpace: "nowrap" }}>
                        {isUnsub
                          ? <span style={{ color: "#f87171", fontSize: 12 }}>✕ Cancelado</span>
                          : <span style={{ color: "rgba(255,255,255,0.45)", fontSize: 12 }}>
                              {(lead.sequenceStep ?? 0) > 0 ? `Dia ${lead.sequenceStep}/30` : "Aguarda"}
                            </span>}
                      </td>
                      <td style={{ padding: "10px 12px", color: "rgba(255,255,255,0.4)", whiteSpace: "nowrap", fontSize: 12 }}>
                        {new Date(lead.createdAt).toLocaleString("pt-PT")}
                      </td>
                      <td style={{ padding: "10px 12px", whiteSpace: "nowrap" }}>
                        {isUnsub ? (
                          <button
                            onClick={() => {
                              fetch(`/api/admin/leads/${lead.id}/resubscribe`, { method: "POST", headers: { "x-admin-password": adminPassword } })
                                .then(() => void fetchLeads())
                                .catch(() => null);
                            }}
                            style={{ background: "rgba(110,231,183,0.12)", border: "1px solid rgba(110,231,183,0.3)", color: "#6ee7b7", borderRadius: 6, padding: "4px 10px", cursor: "pointer", fontSize: 12 }}
                          >↺ Reativar</button>
                        ) : (
                          <button
                            onClick={() => {
                              if (!confirm(`Cancelar sequência para ${lead.email}?`)) return;
                              fetch(`/api/admin/leads/${lead.id}/unsubscribe`, { method: "POST", headers: { "x-admin-password": adminPassword } })
                                .then(() => void fetchLeads())
                                .catch(() => null);
                            }}
                            style={{ background: "rgba(248,113,113,0.1)", border: "1px solid rgba(248,113,113,0.3)", color: "#f87171", borderRadius: 6, padding: "4px 10px", cursor: "pointer", fontSize: 12 }}
                          >✕ Cancelar seq.</button>
                        )}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── ORDERS VIEW ─────────────────────────────────────────────────── */}
      {viewMode === "orders" && (
      <div style={{ display: "contents" }}>
      <div style={s.header}>
        <h1 style={s.title}>Orders</h1>
      </div>

      {/* ── Two-column top layout: controls (left) + Live Deliveries (right) ── */}
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 360px", alignItems: "start" }}>
      <div> {/* LEFT COLUMN */}

      {/* Peakerr balance widget */}
      <div style={{ margin: "0 20px 16px", padding: "12px 18px", background: "rgba(139,92,246,0.07)", border: "1px solid rgba(139,92,246,0.2)", borderRadius: 12, display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        <span style={{ color: "rgba(255,255,255,0.6)", fontSize: 13, fontWeight: 600 }}>Peakerr</span>
        {peakerrBalanceLoading && <span style={{ color: "rgba(255,255,255,0.4)", fontSize: 13 }}>Loading…</span>}
        {!peakerrBalanceLoading && peakerrBalance && (
          <span style={{ fontSize: 15, fontWeight: 700, color: parseFloat(peakerrBalance.balance) < 10 ? "#f87171" : "#22c55e" }}>
            {peakerrBalance.currency} {parseFloat(peakerrBalance.balance).toFixed(2)}
          </span>
        )}
        {peakerrBalanceError && (
          <span style={{ color: "#f87171", fontSize: 12 }}>⚠️ {peakerrBalanceError}</span>
        )}
        <button
          onClick={() => void fetchPeakerrBalance()}
          disabled={peakerrBalanceLoading}
          style={{ background: "rgba(139,92,246,0.15)", border: "1px solid rgba(139,92,246,0.3)", color: "rgba(139,92,246,0.9)", borderRadius: 7, padding: "4px 12px", cursor: "pointer", fontSize: 12, fontWeight: 600, opacity: peakerrBalanceLoading ? 0.5 : 1 }}
        >
          ↻ Actualizar
        </button>
        <span style={{ color: "rgba(255,255,255,0.3)", fontSize: 12 }}>· alerta saldo baixo &lt; $10</span>
      </div>

      {/* Service chain — Followers */}
      <div style={{ padding: "10px 18px", background: "rgba(139,92,246,0.05)", border: "1px solid rgba(139,92,246,0.15)", borderRadius: 12, margin: "0 20px 8px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ color: "rgba(255,255,255,0.55)", fontSize: 12, fontWeight: 600, minWidth: 110 }}>👥 Cadeia Seguidores</span>
          {[0, 1, 2].map((i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ color: "rgba(255,255,255,0.3)", fontSize: 11 }}>{i + 1}º</span>
              <input type="text" inputMode="numeric" placeholder="ID" value={serviceChainInputs[i] ?? ""}
                onChange={(e) => { const v = e.target.value; setServiceChainInputs((prev) => { const next = [...prev]; next[i] = v; return next; }); }}
                style={{ width: 76, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(139,92,246,0.25)", borderRadius: 6, color: "#e2e8f0", fontSize: 12, padding: "3px 7px", outline: "none" }}
              />
            </div>
          ))}
          <button onClick={() => void saveServiceChain()} disabled={serviceChainSaving}
            style={{ background: "rgba(139,92,246,0.18)", border: "1px solid rgba(139,92,246,0.35)", color: "rgba(139,92,246,0.95)", borderRadius: 7, padding: "4px 12px", cursor: serviceChainSaving ? "not-allowed" : "pointer", fontSize: 12, fontWeight: 600 }}>
            {serviceChainSaving ? "…" : "Guardar"}
          </button>
          <button onClick={() => void fetchServiceChain()}
            style={{ background: "transparent", border: "1px solid rgba(139,92,246,0.2)", color: "rgba(139,92,246,0.7)", borderRadius: 7, padding: "4px 10px", cursor: "pointer", fontSize: 12 }}>
            ↻
          </button>
          <span style={{ color: "rgba(255,255,255,0.25)", fontSize: 11 }}>activo: {serviceChain.filter((s) => s > 0).join(" → ") || "nenhum"}</span>
        </div>
      </div>

      {/* Service chain — Likes */}
      <div style={{ padding: "10px 18px", background: "rgba(239,68,68,0.05)", border: "1px solid rgba(239,68,68,0.15)", borderRadius: 12, margin: "0 20px 8px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ color: "rgba(255,255,255,0.55)", fontSize: 12, fontWeight: 600, minWidth: 110 }}>❤️ Cadeia Likes</span>
          {[0, 1, 2].map((i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ color: "rgba(255,255,255,0.3)", fontSize: 11 }}>{i + 1}º</span>
              <input type="text" inputMode="numeric" placeholder="ID" value={likesChainInputs[i] ?? ""}
                onChange={(e) => { const v = e.target.value; setLikesChainInputs((prev) => { const next = [...prev]; next[i] = v; return next; }); }}
                style={{ width: 76, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(239,68,68,0.25)", borderRadius: 6, color: "#e2e8f0", fontSize: 12, padding: "3px 7px", outline: "none" }}
              />
            </div>
          ))}
          <button onClick={() => void saveLikesChain()} disabled={likesChainSaving}
            style={{ background: "rgba(239,68,68,0.18)", border: "1px solid rgba(239,68,68,0.35)", color: "rgba(248,113,113,0.95)", borderRadius: 7, padding: "4px 12px", cursor: likesChainSaving ? "not-allowed" : "pointer", fontSize: 12, fontWeight: 600 }}>
            {likesChainSaving ? "…" : "Guardar"}
          </button>
          <button onClick={() => void fetchLikesChain()}
            style={{ background: "transparent", border: "1px solid rgba(239,68,68,0.2)", color: "rgba(239,68,68,0.7)", borderRadius: 7, padding: "4px 10px", cursor: "pointer", fontSize: 12 }}>
            ↻
          </button>
          <span style={{ color: "rgba(255,255,255,0.25)", fontSize: 11 }}>activo: {likesChain.filter((s) => s > 0).join(" → ") || "nenhum"}</span>
        </div>
      </div>

      {/* Service chain — Views */}
      <div style={{ padding: "10px 18px", background: "rgba(99,102,241,0.05)", border: "1px solid rgba(99,102,241,0.15)", borderRadius: 12, margin: "0 20px 10px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ color: "rgba(255,255,255,0.55)", fontSize: 12, fontWeight: 600, minWidth: 110 }}>🎬 Cadeia Views</span>
          {[0, 1, 2].map((i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ color: "rgba(255,255,255,0.3)", fontSize: 11 }}>{i + 1}º</span>
              <input type="text" inputMode="numeric" placeholder="ID" value={viewsChainInputs[i] ?? ""}
                onChange={(e) => { const v = e.target.value; setViewsChainInputs((prev) => { const next = [...prev]; next[i] = v; return next; }); }}
                style={{ width: 76, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(99,102,241,0.25)", borderRadius: 6, color: "#e2e8f0", fontSize: 12, padding: "3px 7px", outline: "none" }}
              />
            </div>
          ))}
          <button onClick={() => void saveViewsChain()} disabled={viewsChainSaving}
            style={{ background: "rgba(99,102,241,0.18)", border: "1px solid rgba(99,102,241,0.35)", color: "rgba(165,180,252,0.95)", borderRadius: 7, padding: "4px 12px", cursor: viewsChainSaving ? "not-allowed" : "pointer", fontSize: 12, fontWeight: 600 }}>
            {viewsChainSaving ? "…" : "Guardar"}
          </button>
          <button onClick={() => void fetchViewsChain()}
            style={{ background: "transparent", border: "1px solid rgba(99,102,241,0.2)", color: "rgba(99,102,241,0.7)", borderRadius: 7, padding: "4px 10px", cursor: "pointer", fontSize: 12 }}>
            ↻
          </button>
          <span style={{ color: "rgba(255,255,255,0.25)", fontSize: 11 }}>activo: {viewsChain.filter((s) => s > 0).join(" → ") || "nenhum"}</span>
        </div>
      </div>

      {/* Bulk Sync panel */}
      <div style={{ margin: "0 20px 10px", padding: "12px 18px", background: "rgba(16,185,129,0.06)", border: "1px solid rgba(16,185,129,0.2)", borderRadius: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ color: "rgba(255,255,255,0.55)", fontSize: 12, fontWeight: 600, minWidth: 110 }}>🔄 Bulk Sync</span>

          {/* Run now button */}
          <button
            onClick={() => void runBulkSync()}
            disabled={bulkSyncLoading}
            style={{ background: bulkSyncLoading ? "rgba(16,185,129,0.08)" : "rgba(16,185,129,0.18)", border: "1px solid rgba(16,185,129,0.35)", color: "rgba(52,211,153,0.95)", borderRadius: 7, padding: "4px 14px", cursor: bulkSyncLoading ? "not-allowed" : "pointer", fontSize: 12, fontWeight: 600, opacity: bulkSyncLoading ? 0.6 : 1 }}
          >
            {bulkSyncLoading ? "A sincronizar…" : "Sincronizar Tudo"}
          </button>

          {/* Cancel button — only shown while sync is running */}
          {bulkSyncLoading && (
            <button
              onClick={() => void cancelBulkSync()}
              style={{ background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.4)", color: "#f87171", borderRadius: 7, padding: "4px 12px", cursor: "pointer", fontSize: 12, fontWeight: 700 }}
            >
              ✕ Parar
            </button>
          )}

          {/* Include completed checkbox */}
          <label style={{ display: "flex", alignItems: "center", gap: 5, cursor: "pointer", fontSize: 12, color: "rgba(255,255,255,0.5)", userSelect: "none" }}>
            <input
              type="checkbox"
              checked={bulkSyncIncludeCompleted}
              onChange={(e) => setBulkSyncIncludeCompleted(e.target.checked)}
              style={{ accentColor: "#34d399", width: 13, height: 13 }}
            />
            Incluir concluídos
          </label>

          {/* Auto-schedule select */}
          <span style={{ color: "rgba(255,255,255,0.3)", fontSize: 11, marginLeft: 6 }}>Auto:</span>
          {(["never", "1h", "6h", "12h", "24h"] as const).map((opt) => (
            <button
              key={opt}
              onClick={() => { if (!bulkSyncScheduleSaving) void saveBulkSyncSchedule(opt); }}
              style={{
                background: bulkSyncSchedule === opt ? "rgba(16,185,129,0.25)" : "rgba(255,255,255,0.04)",
                border: `1px solid ${bulkSyncSchedule === opt ? "rgba(16,185,129,0.5)" : "rgba(255,255,255,0.1)"}`,
                color: bulkSyncSchedule === opt ? "rgba(52,211,153,0.95)" : "rgba(255,255,255,0.35)",
                borderRadius: 6, padding: "3px 9px", cursor: bulkSyncScheduleSaving ? "not-allowed" : "pointer", fontSize: 11, fontWeight: bulkSyncSchedule === opt ? 700 : 400,
              }}
            >
              {opt === "never" ? "Nunca" : `Cada ${opt}`}
            </button>
          ))}

          {/* Last run */}
          {bulkSyncLastRun && (
            <span style={{ color: "rgba(255,255,255,0.25)", fontSize: 11 }}>
              última: {new Date(bulkSyncLastRun).toLocaleString()}
            </span>
          )}
        </div>

        {/* Result summary */}
        {bulkSyncError && (
          <div style={{ marginTop: 8, color: "#f87171", fontSize: 12 }}>⚠️ {bulkSyncError}</div>
        )}
        {bulkSyncResult && !bulkSyncError && (
          <div style={{ marginTop: 8, display: "flex", gap: 16, flexWrap: "wrap", fontSize: 12 }}>
            <span style={{ color: "rgba(255,255,255,0.5)" }}>Verificados: <b style={{ color: "#e2e8f0" }}>{bulkSyncResult.checked}</b></span>
            <span style={{ color: bulkSyncResult.retried.length > 0 ? "rgba(52,211,153,0.9)" : "rgba(255,255,255,0.35)" }}>
              Retentados: <b>{bulkSyncResult.retried.length}</b>
              {bulkSyncResult.retried.length > 0 && (
                <span style={{ color: "rgba(255,255,255,0.3)", marginLeft: 4 }}>
                  ({bulkSyncResult.retried.map(id => id.slice(0,8)).join(", ")})
                </span>
              )}
            </span>
            {bulkSyncResult.errors.length > 0 && (
              <span style={{ color: "#f87171" }}>Erros: <b>{bulkSyncResult.errors.length}</b></span>
            )}
          </div>
        )}
      </div>

      {/* Backfill panel */}
      <div style={{ margin: "0 20px 10px", padding: "12px 18px", background: "rgba(245,158,11,0.05)", border: "1px solid rgba(245,158,11,0.2)", borderRadius: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ color: "rgba(255,255,255,0.55)", fontSize: 12, fontWeight: 600, minWidth: 110 }}>🗄️ Backfill Chunks</span>
          <span style={{ color: "rgba(255,255,255,0.3)", fontSize: 11 }}>Cria registos de chunks para pedidos despachados antes do tracking de chunks.</span>
          <button
            onClick={() => void runBackfill()}
            disabled={backfillLoading}
            style={{ background: backfillLoading ? "rgba(245,158,11,0.08)" : "rgba(245,158,11,0.18)", border: "1px solid rgba(245,158,11,0.35)", color: "rgba(251,191,36,0.95)", borderRadius: 7, padding: "4px 14px", cursor: backfillLoading ? "not-allowed" : "pointer", fontSize: 12, fontWeight: 600, opacity: backfillLoading ? 0.6 : 1 }}
          >
            {backfillLoading ? "A processar…" : "Executar Backfill"}
          </button>
        </div>
        {backfillError && (
          <div style={{ marginTop: 8, color: "#f87171", fontSize: 12 }}>⚠️ {backfillError}</div>
        )}
        {backfillResult && !backfillError && (
          <div style={{ marginTop: 8, display: "flex", gap: 16, flexWrap: "wrap", fontSize: 12 }}>
            <span style={{ color: "rgba(255,255,255,0.5)" }}>Total de pedidos despachados: <b style={{ color: "#e2e8f0" }}>{backfillResult.total}</b></span>
            <span style={{ color: backfillResult.backfilled > 0 ? "rgba(251,191,36,0.9)" : "rgba(255,255,255,0.35)" }}>
              Processados: <b>{backfillResult.backfilled}</b>
            </span>
            <span style={{ color: "rgba(255,255,255,0.4)" }}>Já tinham chunks: <b>{backfillResult.alreadyHadChunks}</b></span>
            {backfillResult.errors.length > 0 && (
              <span style={{ color: "#f87171" }}>Erros: <b>{backfillResult.errors.length}</b></span>
            )}
          </div>
        )}
      </div>

      {/* Failed Peakerr dispatches banner */}
      {(() => {
        const failedOrders = orders.filter(o =>
          (o.peakerrStatus ?? "").toLowerCase().startsWith("fail")
        );
        if (failedOrders.length === 0) return null;
        return (
          <div style={{ margin: "0 20px 16px", padding: "12px 18px", background: "rgba(248,113,113,0.1)", border: "1px solid rgba(248,113,113,0.4)", borderRadius: 12, display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontSize: 16 }}>❌</span>
              <span style={{ color: "#f87171", fontWeight: 700, fontSize: 13 }}>
                {failedOrders.length} envio{failedOrders.length > 1 ? "s" : ""} Peakerr falhado{failedOrders.length > 1 ? "s" : ""}
              </span>
              <span style={{ color: "rgba(255,255,255,0.35)", fontSize: 12 }}>
                · Verifica o saldo Peakerr e usa "Retry" em cada pedido
              </span>
            </div>
            {failedOrders.map(o => {
              const errorMsg = (o.peakerrStatus ?? "").replace(/^failed:\s*/i, "").trim() || "erro desconhecido";
              return (
                <div key={o.id} style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", paddingLeft: 24 }}>
                  <span style={{ color: "#fca5a5", fontWeight: 600, fontSize: 12 }}>@{o.instagramUsername.replace(/^@+/, "")}</span>
                  <span style={{ color: "rgba(255,255,255,0.4)", fontSize: 11 }}>{o.planName ?? o.planSlug}</span>
                  <span style={{ color: "#f87171", fontSize: 11, fontStyle: "italic" }}>{errorMsg}</span>
                </div>
              );
            })}
          </div>
        );
      })()}

      {/* Webhook debug panel — verify Perfect Pay is sending external_reference */}
      <div style={{ margin: "0 20px 16px", padding: "10px 14px", background: "rgba(99,102,241,0.06)", border: "1px solid rgba(99,102,241,0.25)", borderRadius: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: "#a5b4fc" }}>🪝 Webhooks recebidos</span>
          <button
            onClick={() => { setWebhookLogOpen((v) => !v); if (!webhookLogOpen) void fetchWebhookLog(); }}
            style={{ background: "rgba(99,102,241,0.15)", border: "1px solid rgba(99,102,241,0.35)", color: "#c7d2fe", borderRadius: 6, padding: "3px 10px", cursor: "pointer", fontSize: 11, fontWeight: 600 }}
          >
            {webhookLogOpen ? "Fechar" : "Mostrar últimos 10"}
          </button>
          {webhookLogOpen && (
            <button
              onClick={() => void fetchWebhookLog()}
              disabled={webhookLogLoading}
              style={{ background: "none", border: "1px solid rgba(255,255,255,0.15)", color: "rgba(255,255,255,0.6)", borderRadius: 6, padding: "3px 10px", cursor: webhookLogLoading ? "wait" : "pointer", fontSize: 11, fontWeight: 600 }}
            >
              {webhookLogLoading ? "..." : "↻"}
            </button>
          )}
          <span style={{ color: "rgba(255,255,255,0.35)", fontSize: 11 }}>
            · serve para confirmar que o Perfect Pay devolve <code style={{ background: "rgba(255,255,255,0.06)", padding: "1px 5px", borderRadius: 3 }}>external_reference</code>
          </span>
        </div>
        {webhookLogOpen && (
          <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
            {webhookLog.length === 0 && !webhookLogLoading && (
              <div style={{ color: "rgba(255,255,255,0.4)", fontSize: 12, fontStyle: "italic", padding: "8px 0" }}>
                Nenhum webhook recebido desde o último restart do servidor.
              </div>
            )}
            {webhookLog.map((e, i) => {
              const hasRef = !!e.externalReference;
              return (
                <div key={i} style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap", padding: "6px 10px", background: "rgba(255,255,255,0.02)", borderRadius: 6, fontSize: 11, fontFamily: "ui-monospace, monospace" }}>
                  <span style={{ color: "rgba(255,255,255,0.4)" }}>{new Date(e.receivedAt).toLocaleTimeString("pt-BR")}</span>
                  <span style={{ color: hasRef ? "#4ade80" : "#f87171", fontWeight: 700 }}>
                    {hasRef ? `✓ ext_ref: ${e.externalReference}` : "✗ SEM external_reference"}
                  </span>
                  <span style={{ color: "rgba(255,255,255,0.55)" }}>{e.email ?? "?"}</span>
                  <span style={{ color: "rgba(255,255,255,0.45)" }}>${e.saleAmount?.toFixed(2) ?? "?"}</span>
                  <span style={{ color: "rgba(255,255,255,0.45)" }}>{e.productName ?? "?"}</span>
                  {e.matchedBy && (
                    <span style={{ color: "#a5b4fc", fontWeight: 600 }}>→ {e.matchedBy}{e.matchedOrderId ? ` (${e.matchedOrderId.slice(0, 8)})` : ""}</span>
                  )}
                  {e.checkoutType && <span style={{ color: "rgba(255,255,255,0.3)" }}>[{e.checkoutType}]</span>}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div style={s.searchBox}>
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="🔍 Search by email, @handle, or order id…"
          style={s.searchInput}
          aria-label="Search orders"
        />
        {searchQuery && (
          <button onClick={() => setSearchQuery("")} style={s.searchClear}>
            ✕
          </button>
        )}
      </div>

      <div style={s.filters}>
        {counts.needs_handle > 0 && (
          <button
            style={{
              ...s.filterBtn,
              ...(filter === "needs_handle"
                ? { background: "rgba(251,191,36,0.18)", color: "#fbbf24", borderColor: "rgba(251,191,36,0.5)" }
                : { color: "#fbbf24", borderColor: "rgba(251,191,36,0.4)" }),
            }}
            onClick={() => setFilter("needs_handle")}
            title="Pagamentos recebidos sem @ — cliente recebeu email automático a pedir o handle"
          >
            ⚠️ Falta @ ({counts.needs_handle})
          </button>
        )}
        {counts.needs_post_link > 0 && (
          <button
            style={{
              ...s.filterBtn,
              ...(filter === "needs_post_link"
                ? { background: "rgba(249,115,22,0.18)", color: "#fb923c", borderColor: "rgba(249,115,22,0.5)" }
                : { color: "#fb923c", borderColor: "rgba(249,115,22,0.4)" }),
            }}
            onClick={() => setFilter("needs_post_link")}
            title="Likes/Views sem link do post — admin precisa de definir o post link e fazer retry"
          >
            🔗 Falta link do post ({counts.needs_post_link})
          </button>
        )}
        <button
          style={{
            ...s.filterBtn,
            ...(filter === "awaiting_payment" ? s.filterBtnAwaitingActive : s.filterBtnAwaiting),
          }}
          onClick={() => setFilter("awaiting_payment")}
        >
          ⏳ A Aguardar Pagamento ({counts.awaiting_payment})
        </button>
        <button
          style={{ ...s.filterBtn, ...(filter === "pending" ? s.filterBtnActive : {}) }}
          onClick={() => setFilter("pending")}
        >
          Pendente ({counts.pending})
        </button>
        <button
          style={{ ...s.filterBtn, ...(filter === "submitted" ? s.filterBtnActive : {}) }}
          onClick={() => setFilter("submitted")}
        >
          Submetido ({counts.submitted})
        </button>
        <button
          style={{ ...s.filterBtn, ...(filter === "in_progress" ? { background: "rgba(99,102,241,0.15)", color: "#818cf8", borderColor: "rgba(99,102,241,0.4)" } : { color: "#818cf8" }) }}
          onClick={() => setFilter("in_progress")}
        >
          🔄 Em Andamento ({counts.in_progress})
        </button>
        <button
          style={{ ...s.filterBtn, ...(filter === "completed" ? s.filterBtnActive : {}) }}
          onClick={() => setFilter("completed")}
        >
          Concluído ({counts.completed})
        </button>
        {counts.partial > 0 && (
          <button
            style={{ ...s.filterBtn, ...(filter === "partial" ? { background: "rgba(251,146,60,0.15)", color: "#fb923c", borderColor: "rgba(251,146,60,0.4)" } : { color: "#fb923c" }) }}
            onClick={() => setFilter("partial")}
          >
            ⚠️ Parcial ({counts.partial})
          </button>
        )}
        {counts.cancelled > 0 && (
          <button
            style={{ ...s.filterBtn, ...(filter === "cancelled" ? { background: "rgba(248,113,113,0.15)", color: "#f87171", borderColor: "rgba(248,113,113,0.4)" } : { color: "#f87171" }) }}
            onClick={() => setFilter("cancelled")}
          >
            ✕ Cancelado ({counts.cancelled})
          </button>
        )}
        <button
          style={{ ...s.filterBtn, ...(filter === "all" ? s.filterBtnActive : {}) }}
          onClick={() => setFilter("all")}
        >
          Todos ({baseFiltered.length})
        </button>
      </div>

      {filter === "awaiting_payment" && (
        <div style={{ display: "flex", alignItems: "center", gap: 16, padding: "8px 16px", flexWrap: "wrap" }}>
          <label style={s.abandonedToggle}>
            <input
              type="checkbox"
              checked={hideAbandoned}
              onChange={(e) => setHideAbandoned(e.target.checked)}
            />
            <span>Esconder abandonados (há mais de 48h)</span>
          </label>
          <button
            type="button"
            onClick={() => {
              const leadIds = filtered.map((o) => o.id);
              setSelectedIds((prev) => {
                const next = new Set(prev);
                const allSelected = leadIds.every((id) => next.has(id));
                if (allSelected) {
                  leadIds.forEach((id) => next.delete(id));
                } else {
                  leadIds.forEach((id) => next.add(id));
                }
                return next;
              });
            }}
            style={{ fontSize: 12, fontWeight: 700, padding: "5px 14px", borderRadius: 6, cursor: "pointer", background: "rgba(139,92,246,0.12)", border: "1px solid rgba(139,92,246,0.4)", color: "#a78bfa" }}
          >
            {filtered.every((o) => selectedIds.has(o.id)) && filtered.length > 0
              ? "✕ Desmarcar todos os leads"
              : `✓ Seleccionar todos os leads (${filtered.length})`}
          </button>
        </div>
      )}

      {loading && filtered.length === 0 && <p style={s.empty}>A carregar...</p>}
      {!loading && filtered.length === 0 && <p style={s.empty}>Sem pedidos aqui.</p>}

      {filtered.length > 0 && (() => {
        const filteredIds = filtered.map((o) => o.id);
        const allExpanded = filteredIds.length > 0 && filteredIds.every((id) => expandedOrders.has(id));
        return (
          <div style={{ display: "flex", justifyContent: "flex-end", padding: "6px 16px 0" }}>
            <button
              type="button"
              onClick={() => allExpanded ? collapseAllHistory(filteredIds) : expandAllHistory(filteredIds)}
              style={{ fontSize: 12, fontWeight: 700, padding: "4px 12px", borderRadius: 6, cursor: "pointer", background: "transparent", border: "1px solid rgba(255,255,255,0.12)", color: "rgba(255,255,255,0.45)" }}
            >
              {allExpanded ? "▴ Recolher todos os históricos" : "▾ Expandir todos os históricos"}
            </button>
          </div>
        );
      })()}

      </div> {/* end LEFT COLUMN */}

      {/* RIGHT COLUMN — Live Deliveries */}
      <div style={{ padding: "0 20px 0 0" }}>
        {(() => {
          const liveOrders = orders.filter((o) => o.status === "submitted" || o.status === "in_progress");
          if (liveOrders.length === 0) return null;

          const stuck      = liveOrders.filter((o) => !o.peakerrOrderId);
          const delivering = liveOrders.filter((o) => o.peakerrOrderId && o.status === "in_progress");
          const queued     = liveOrders.filter((o) => o.peakerrOrderId && o.status === "submitted");
          const visibleOrders =
            liveDeliveryFilter === "stuck"      ? stuck :
            liveDeliveryFilter === "delivering" ? delivering :
            liveDeliveryFilter === "queued"     ? queued :
            [...stuck, ...delivering, ...queued];

          return (
            <div style={{ padding: "12px 14px", background: "rgba(124,58,237,0.06)", border: "1px solid rgba(139,92,246,0.2)", borderRadius: 12 }}>
              {/* Header + summary counts */}
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: "rgba(167,139,250,0.8)", letterSpacing: "0.06em", textTransform: "uppercase" }}>
                  🚀 Live Deliveries ({liveOrders.length})
                </span>
                <span style={{ marginLeft: "auto", display: "flex", gap: 10, fontSize: 10, fontWeight: 600 }}>
                  {delivering.length > 0 && <span style={{ color: "#34d399" }}>● {delivering.length} a entregar</span>}
                  {queued.length > 0     && <span style={{ color: "#60a5fa" }}>● {queued.length} na fila</span>}
                  {stuck.length > 0      && <span style={{ color: "#f59e0b" }}>⚠ {stuck.length} bloqueados</span>}
                </span>
              </div>

              {/* Filter chips */}
              <div style={{ display: "flex", gap: 4, marginBottom: 8, flexWrap: "wrap" }}>
                {(["all", "delivering", "queued", "stuck"] as const).map((f) => {
                  const count = f === "all" ? liveOrders.length : f === "delivering" ? delivering.length : f === "queued" ? queued.length : stuck.length;
                  const active = liveDeliveryFilter === f;
                  const color = f === "delivering" ? "#34d399" : f === "queued" ? "#60a5fa" : f === "stuck" ? "#f59e0b" : "rgba(167,139,250,0.9)";
                  return (
                    <button
                      key={f}
                      onClick={() => setLiveDeliveryFilter(f)}
                      style={{
                        fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 20, cursor: "pointer",
                        background: active ? `${color}22` : "rgba(255,255,255,0.04)",
                        border: `1px solid ${active ? color : "rgba(255,255,255,0.1)"}`,
                        color: active ? color : "rgba(255,255,255,0.35)",
                      }}
                    >
                      {f === "all" ? "Todos" : f === "delivering" ? "A entregar" : f === "queued" ? "Na fila" : "Bloqueados"}{count > 0 ? ` (${count})` : ""}
                    </button>
                  );
                })}
              </div>

              {/* Scrollable list */}
              <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 480, overflowY: "auto" }}>
                {visibleOrders.length === 0 && (
                  <div style={{ color: "rgba(255,255,255,0.3)", fontSize: 11, padding: "10px 4px", textAlign: "center" }}>
                    Sem pedidos nesta categoria
                  </div>
                )}
                {visibleOrders.map((o) => {
                  const planTotal    = PLAN_PEAKERR_TOTAL[o.planSlug ?? ""] ?? o.quantity;
                  const dispatched   = o.peakerrDispatchedQty ?? 0;
                  const pct          = planTotal > 0 ? Math.min(100, Math.round((dispatched / planTotal) * 100)) : 0;
                  const cleanHandle  = sanitizeIgUsername(o.instagramUsername);
                  const isInProgress = o.status === "in_progress";
                  const isStuck      = !o.peakerrOrderId;
                  const shortId      = o.id.slice(-8);
                  const peakerrIds   = o.peakerrOrderId
                    ? o.peakerrOrderId.split("+").map((s: string) => s.trim()).filter(Boolean)
                    : [];

                  const dotColor    = isStuck ? "#f59e0b" : isInProgress ? "#34d399" : "#60a5fa";
                  const barColor    = isStuck
                    ? "linear-gradient(90deg,#d97706,#f59e0b)"
                    : isInProgress
                    ? "linear-gradient(90deg,#059669,#34d399)"
                    : "linear-gradient(90deg,#2563eb,#60a5fa)";
                  const statusLabel = isStuck ? "⚠ Bloqueado" : dispatched > 0 ? `${pct}%` : isInProgress ? "A sincronizar…" : "Na fila";
                  const barWidth    = dispatched > 0 ? `${pct}%` : "0%";

                  return (
                    <button
                      key={o.id}
                      onClick={() => {
                        setViewMode("orders");
                        setFilter("all");
                        setSearchQuery(o.id);
                      }}
                      style={{
                        display: "block", width: "100%", textAlign: "left", cursor: "pointer",
                        background: isStuck ? "rgba(245,158,11,0.05)" : "rgba(255,255,255,0.02)",
                        border: `1px solid ${isStuck ? "rgba(245,158,11,0.2)" : "rgba(255,255,255,0.06)"}`,
                        borderRadius: 8, padding: "6px 8px",
                      }}
                      title={`Open order ${o.id}`}
                    >
                      {/* Handle + plan + status */}
                      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2 }}>
                        <span style={{ width: 7, height: 7, borderRadius: "50%", background: dotColor, flexShrink: 0 }} />
                        <span style={{ fontSize: 12, fontWeight: 700, color: "#e2e8f0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: "1 1 0", minWidth: 0 }}>
                          @{cleanHandle || o.instagramUsername}
                        </span>
                        <span style={{ fontSize: 10, color: "rgba(255,255,255,0.4)", background: "rgba(255,255,255,0.07)", borderRadius: 4, padding: "1px 5px", whiteSpace: "nowrap", flexShrink: 0 }}>
                          {o.planSlug ?? "—"}
                        </span>
                        <span style={{ fontSize: 11, fontWeight: 700, color: dotColor, whiteSpace: "nowrap", flexShrink: 0, minWidth: 52, textAlign: "right" }}>
                          {statusLabel}
                        </span>
                      </div>
                      {/* IDs row */}
                      <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 4, paddingLeft: 13 }}>
                        <span style={{ fontSize: 9, color: "rgba(255,255,255,0.28)", fontFamily: "ui-monospace, monospace" }}>
                          #{shortId}
                        </span>
                        {peakerrIds.length > 0 ? (
                          <span style={{ fontSize: 9, color: "rgba(167,139,250,0.45)", fontFamily: "ui-monospace, monospace", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            · pk:{peakerrIds.join(", ")}
                          </span>
                        ) : (
                          <span style={{ fontSize: 9, color: "rgba(245,158,11,0.45)", fontFamily: "ui-monospace, monospace" }}>
                            · sem id peakerr
                          </span>
                        )}
                      </div>
                      {/* Chunk lotes breakdown */}
                      {(() => {
                        const totalChunks = Math.ceil(planTotal / PEAKERR_MAX_CHUNK);
                        if (totalChunks <= 1 || dispatched === 0) return null;
                        const chunksDone = dispatched >= planTotal ? totalChunks : Math.ceil(dispatched / PEAKERR_MAX_CHUNK);
                        const chunksLeft = totalChunks - chunksDone;
                        return (
                          <div style={{ paddingLeft: 13, marginBottom: 3, display: "flex", alignItems: "center", gap: 6 }}>
                            <span style={{ fontSize: 9, color: "rgba(165,180,252,0.7)", fontWeight: 600 }}>
                              📦 {chunksDone}/{totalChunks} lotes
                            </span>
                            {chunksLeft > 0 && (
                              <span style={{ fontSize: 9, color: "rgba(255,255,255,0.25)" }}>({chunksLeft} restantes)</span>
                            )}
                          </div>
                        );
                      })()}
                      {/* Progress bar */}
                      <div style={{ height: 3, background: "rgba(255,255,255,0.07)", borderRadius: 2, overflow: "hidden" }}>
                        <div style={{
                          height: "100%", width: barWidth, background: barColor, borderRadius: 2, transition: "width 0.4s",
                          animation: dispatched === 0 && isInProgress && !isStuck ? "pulse 2s ease-in-out infinite" : undefined,
                        }} />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })()}
      </div>
      </div> {/* end TWO-COLUMN GRID */}

      <div style={s.table}>
        {filtered.map((order, orderIndex) => {
          const cleanUsername = sanitizeIgUsername(order.instagramUsername);
          const isExpanded = expandedOrders.has(order.id);
          const isSelected = selectedIds.has(order.id);
          const history = historyByOrder[order.id];
          const historyCount = history?.length ?? 0;

          const isPreOrder = order.status === "awaiting_payment";
          const abandoned = isPreOrder && isAbandoned(order);
          const isUpsell = /\(Upsell\)/i.test(order.planName ?? "");
          const displayPlanName = (order.planName ?? "").replace(/\s*\(Upsell\)\s*/gi, "").trim();
          const bonusQty = order.planSlug ? PLAN_BONUS_MAP[order.planSlug] : undefined;

          return (
            <div
              key={order.id}
              id={`order-${order.id}`}
              style={{
                ...s.row,
                ...(isSelected ? s.rowSelected : {}),
                ...(isPreOrder ? s.rowPreOrder : {}),
                ...(abandoned ? s.rowAbandoned : {}),
              }}
            >
              <div style={s.checkboxCol}>
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => { /* controlled via onClick */ }}
                  onClick={(e) => handleCheckboxClick(e, order.id, orderIndex, filtered.map((o) => o.id))}
                  style={{ ...s.checkbox, cursor: "pointer" }}
                  aria-label={`Select order ${order.id}`}
                />
              </div>

              <div style={s.rowMain}>
                <div style={s.rowHeader}>
                  <span style={s.plan}>
                    {displayPlanName}
                    {isUpsell && (
                      <span style={{ fontSize: 11, fontWeight: 600, color: "#34d399", background: "rgba(52,211,153,0.12)", border: "1px solid rgba(52,211,153,0.3)", borderRadius: 4, padding: "1px 6px", marginLeft: 5 }}>
                        upsell
                      </span>
                    )}
                    {order.price !== undefined && (
                      <span style={s.priceTag}>· ${(
                        order.niche === "nichado" && order.planSlug
                          ? nichadoDisplayPrice(order.planSlug) || order.price
                          : order.price
                      ).toFixed(2)}</span>
                    )}
                  </span>
                  <span style={{ ...s.statusBadge, ...statusBadgeStyle(order.status) }}>
                    {order.status === "awaiting_payment" ? "awaiting payment" : order.status === "in_progress" ? "in progress" : order.status}
                  </span>
                  {abandoned && (
                    <span style={{ ...s.statusBadge, ...s.badgeAbandoned }}>
                      abandoned
                    </span>
                  )}
                  <span style={s.date}>
                    {new Date(order.createdAt).toLocaleString()}
                  </span>
                </div>

                <div style={s.rowDetails}>
                  <div>
                    <strong>Instagram:</strong>{" "}
                    {order.instagramUsername.toLowerCase().startsWith("__needs_handle__") ? (
                      <button
                        onClick={() => void updateHandle(order.id, "")}
                        style={{ color: "#fbbf24", fontWeight: 700, background: "#422006", padding: "2px 8px", borderRadius: 4, border: "1px solid #b45309", cursor: "pointer", fontSize: "inherit" }}
                        title="Clica para editar o @ agora"
                      >
                        ⚠️ PRECISA EDITAR @ — clica aqui
                      </button>
                    ) : isEmailHandle(order.instagramUsername) ? (
                      <button
                        onClick={() => void updateHandle(order.id, order.instagramUsername)}
                        style={{ color: "#fbbf24", fontWeight: 700, background: "#422006", padding: "2px 8px", borderRadius: 4, border: "1px solid #b45309", cursor: "pointer", fontSize: "inherit" }}
                        title="Clica para corrigir o @ agora"
                      >
                        ⚠️ PARECE UM EMAIL — clica para editar @
                      </button>
                    ) : order.instagramUsername.toLowerCase().startsWith("__pending__") ? (
                      <span style={{ color: "#94a3b8", fontStyle: "italic", fontSize: 12 }}>
                        N/A — post link upsell
                      </span>
                    ) : cleanUsername ? (
                      <a
                        href={`https://instagram.com/${encodeURIComponent(cleanUsername)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={s.igLink}
                      >
                        @{cleanUsername}
                      </a>
                    ) : (
                      <span style={{ color: "#888" }}>@{order.instagramUsername}</span>
                    )}
                    {!order.instagramUsername.toLowerCase().startsWith("__pending__") && (
                      <>
                        <button
                          onClick={() => navigator.clipboard.writeText(`https://www.instagram.com/${cleanUsername || order.instagramUsername}/`)}
                          style={s.copyBtn}
                        >
                          📋 Copiar
                        </button>
                        <button
                          onClick={() => void updateHandle(order.id, order.instagramUsername)}
                          style={s.copyBtn}
                          title="Editar @ do Instagram"
                        >
                          ✏️ Editar
                        </button>
                      </>
                    )}
                  </div>
                  {order.postLink && (
                    <div>
                      <strong>Link do post:</strong>{" "}
                      <a
                        href={order.postLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ ...s.igLink, fontSize: 12, wordBreak: "break-all" }}
                      >
                        {order.postLink}
                      </a>
                      <button
                        onClick={() => navigator.clipboard.writeText(order.postLink!)}
                        style={s.copyBtn}
                      >
                        📋 Copiar
                      </button>
                    </div>
                  )}
                  <div>
                    <strong>Quantidade:</strong>{" "}
                    <span style={s.quantity}>{order.quantity.toLocaleString()}</span>
                    {bonusQty !== undefined && (
                      <span style={{ color: "#a78bfa", fontSize: 12, marginLeft: 5 }}>+ ({bonusQty.toLocaleString()} bonus)</span>
                    )}
                    <button
                      onClick={() => navigator.clipboard.writeText(String(order.quantity))}
                      style={s.copyBtn}
                    >
                      📋 Copiar
                    </button>
                  </div>
                  {(() => {
                    const emailKey = order.customerEmail.toLowerCase();
                    const ls = leadStatusByEmail[emailKey];
                    const isUnsub = ls?.unsubscribedAt != null;
                    const step = ls?.sequenceStep ?? 0;
                    return (
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <strong>Cliente:</strong>{" "}
                        {order.customerName ? `${order.customerName} · ` : ""}
                        {order.customerEmail}
                        <button
                          onClick={() => navigator.clipboard.writeText(order.customerEmail)}
                          style={s.copyBtn}
                        >
                          📋 Copiar
                        </button>
                        {/* Lead seq status badge */}
                        {ls !== undefined && (
                          isUnsub ? (
                            <span style={{ fontSize: 10, fontWeight: 700, color: "#94a3b8", background: "rgba(148,163,184,0.1)", border: "1px solid rgba(148,163,184,0.25)", borderRadius: 4, padding: "1px 6px" }}>
                              ✕ Unsubscribed
                            </span>
                          ) : step === 0 ? (
                            <span style={{ fontSize: 10, fontWeight: 600, color: "#6ee7b7", background: "rgba(110,231,183,0.08)", border: "1px solid rgba(110,231,183,0.25)", borderRadius: 4, padding: "1px 6px" }}>
                              Seq: awaiting
                            </span>
                          ) : (
                            <span style={{ fontSize: 10, fontWeight: 600, color: "#a78bfa", background: "rgba(167,139,250,0.08)", border: "1px solid rgba(167,139,250,0.25)", borderRadius: 4, padding: "1px 6px" }}>
                              Seq: day {step}/30
                            </span>
                          )
                        )}
                        {!isUnsub && (
                          <button
                            onClick={async () => {
                              if (!confirm(`Cancel email sequence for ${order.customerEmail}?`)) return;
                              const r = await fetch("/api/admin/leads/unsubscribe-by-email", {
                                method: "POST",
                                headers: { "content-type": "application/json", "x-admin-password": adminPassword },
                                body: JSON.stringify({ email: order.customerEmail }),
                              });
                              if (r.ok) {
                                setLeadStatusByEmail((prev) => ({
                                  ...prev,
                                  [emailKey]: { sequenceStep: ls?.sequenceStep ?? 0, unsubscribedAt: new Date().toISOString() },
                                }));
                              }
                            }}
                            style={{ fontSize: 11, padding: "2px 8px", borderRadius: 5, border: "1px solid rgba(239,68,68,0.4)", background: "rgba(239,68,68,0.08)", color: "#f87171", cursor: "pointer" }}
                          >
                            ✕ Unsub
                          </button>
                        )}
                      </div>
                    );
                  })()}
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <strong style={{ fontSize: 13 }}>Funil:</strong>
                    {order.niche === "nichado" ? (
                      <span style={{ fontSize: 11, fontWeight: 700, color: "#a78bfa", background: "rgba(139,92,246,0.15)", border: "1px solid rgba(139,92,246,0.4)", borderRadius: 5, padding: "2px 8px", letterSpacing: "0.03em" }}>
                        🎯 Nichado
                      </span>
                    ) : (
                      <span style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8", background: "rgba(148,163,184,0.1)", border: "1px solid rgba(148,163,184,0.2)", borderRadius: 5, padding: "2px 8px" }}>
                        Normal
                      </span>
                    )}
                  </div>
                  {order.utm && Object.keys(order.utm).length > 0 && (
                    <div style={{ marginTop: 4, padding: "6px 10px", background: "rgba(16,185,129,0.07)", border: "1px solid rgba(16,185,129,0.25)", borderRadius: 7, fontSize: 12, display: "flex", flexWrap: "wrap", gap: "4px 16px", alignItems: "center" }}>
                      <span style={{ color: "#34d399", fontWeight: 700, fontSize: 11, letterSpacing: "0.04em" }}>UTM</span>
                      {Object.entries(order.utm).map(([key, val]) => (
                        <span key={key}>
                          <span style={{ color: "#6ee7b7", fontWeight: 600 }}>{key.replace("utm_", "")}:</span>{" "}
                          <span style={{ color: "#e2e8f0" }}>{val}</span>
                        </span>
                      ))}
                    </div>
                  )}
                  {(order.perfectpayOrderId || order.perfectpayProductName) && (
                    <div style={{ marginTop: 4, padding: "6px 10px", background: "rgba(99,60,180,0.18)", border: "1px solid rgba(139,92,246,0.3)", borderRadius: 7, fontSize: 12, display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
                      <span style={{ color: "#a78bfa", fontWeight: 700, fontSize: 11, letterSpacing: "0.04em" }}>PERFECT PAY</span>
                      {order.perfectpayOrderId && (
                        <span>
                          <span style={{ color: "#9ca3af" }}>Transação:</span>{" "}
                          <span style={{ fontFamily: "monospace", color: "#e2e8f0", fontWeight: 600 }}>{order.perfectpayOrderId}</span>
                          <button
                            onClick={() => navigator.clipboard.writeText(order.perfectpayOrderId!)}
                            style={s.copyBtn}
                          >📋 Copy</button>
                        </span>
                      )}
                      {order.planName && (
                        <span>
                          <span style={{ color: "#9ca3af" }}>Plano:</span>{" "}
                          <span style={{ color: "#e2e8f0", fontWeight: 600 }}>{order.planName}</span>
                        </span>
                      )}
                      {order.perfectpayProductName && (
                        <span>
                          <span style={{ color: "#9ca3af" }}>Produto:</span>{" "}
                          <span style={{ color: "#e2e8f0", fontWeight: 600 }}>{order.perfectpayProductName}</span>
                        </span>
                      )}
                    </div>
                  )}
                  {order.status === "awaiting_payment" && order.checkoutAttempts > 1 && (
                    <div style={{ color: "#d97706", fontSize: 13 }}>
                      ⚠️ <strong>{order.checkoutAttempts}×</strong> tentativas de checkout
                      {" · "}última: {new Date(order.updatedAt).toLocaleString()}
                    </div>
                  )}
                </div>

                {/* Peakerr fulfilment info — only shown for paid orders */}
                {order.status !== "awaiting_payment" && (
                  <PeakerrOrderSection
                    order={order}
                    actionState={peakerrActions[order.id] ?? "idle"}
                    onRetry={(sid) => void peakerrRetry(order.id, sid)}
                    onSchedule={() => void peakerrSchedule(order.id)}
                    onCancelDispatch={() => void peakerrCancelDispatch(order.id)}
                    onDispatchNow={() => void peakerrDispatchNow(order.id)}
                    onRestoreFromChunks={() => void peakerrRestoreFromChunks(order.id)}
                    onResendPostLinkEmail={() => void peakerrResendPostLinkEmail(order.id)}
                    serviceChain={serviceChain}
                  />
                )}

                <button
                  onClick={() => toggleHistory(order.id, order.customerEmail)}
                  style={s.historyToggle}
                >
                  Histórico de email{historyCount > 0 ? ` (${historyCount})` : ""}{" "}
                  {isExpanded ? "▴" : "▾"}
                </button>

                {isExpanded && (
                  <div style={s.historyBox}>
                    {history === null && <div style={s.historyEmpty}>A carregar...</div>}
                    {history && history.length === 0 && (
                      <div style={s.historyEmpty}>Sem emails enviados.</div>
                    )}
                    {history && history.length > 0 && (
                      <ul style={s.historyList}>
                        {history.map((entry) => (
                          <li key={entry.id} style={s.historyItem}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                              <span style={{ fontSize: 14 }}>
                                {TEMPLATE_ICONS[entry.templateId ?? "custom"] ?? "📧"}
                              </span>
                              <span style={s.historySubject}>{entry.subject}</span>
                              <span style={{
                                ...s.historyBadge,
                                ...(entry.source === "auto" ? s.badgeAuto : s.badgeManual),
                              }}>
                                {entry.source}
                              </span>
                              {entry.status === "failed" && (
                                <span style={{ ...s.historyBadge, ...s.badgeFailed }}>failed</span>
                              )}
                            </div>
                            <div style={s.historyMeta}>
                              <span>{new Date(entry.sentAt).toLocaleString()}</span>
                              <div style={{ display: "flex", gap: 6 }}>
                                {entry.status === "failed" && (
                                  <ResendEmailButton
                                    logId={entry.id}
                                    adminPassword={adminPassword}
                                    onSuccess={() => {
                                      setHistoryByOrder((prev) => {
                                        const n = { ...prev };
                                        delete n[entry.orderId];
                                        return n;
                                      });
                                    }}
                                  />
                                )}
                                <button
                                  onClick={() => setViewingEmail(entry)}
                                  style={s.viewBtn}
                                >
                                  Ver
                                </button>
                              </div>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <div style={{ ...s.actions, ...(isMobile ? { width: "100%" } : {}) }}>
                <button onClick={() => openModalForOrder(order)} style={s.emailBtn}>
                  ✉️ Enviar Email
                </button>
                <select
                  value={needsHandleFix(order) ? "needs_handle" : order.status}
                  onChange={(e) => {
                    const next = e.target.value;
                    if (next === "needs_handle") {
                      // Move to "Falta @" tab by prefixing the handle
                      const current = order.instagramUsername;
                      const prefixed = current.toLowerCase().startsWith(NEEDS_HANDLE_PREFIX)
                        ? current
                        : NEEDS_HANDLE_PREFIX + current;
                      void fetch(`/api/orders/${order.id}?skipEmail=true`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ instagramUsername: prefixed }),
                      }).then(() => {
                        setHistoryByOrder((prev) => { const n = { ...prev }; delete n[order.id]; return n; });
                        void load();
                      });
                      return;
                    }
                    const nextStatus = next as Order["status"];
                    if (nextStatus === order.status && !needsHandleFix(order)) return;
                    if (nextStatus === "pending" && order.status === "awaiting_payment") {
                      markPaid(order.id);
                    } else {
                      const skip = nextStatus === "awaiting_payment" ? "?skipEmail=true" : "";
                      void fetch(`/api/orders/${order.id}${skip}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ status: nextStatus }),
                      }).then(() => {
                        setHistoryByOrder((prev) => { const n = { ...prev }; delete n[order.id]; return n; });
                        void load();
                      });
                    }
                  }}
                  style={{
                    background: "#1A0E33",
                    border: "1px solid #3A2860",
                    color: "#fff",
                    borderRadius: 6,
                    padding: "5px 10px",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  <option value="needs_handle">⚠️ Falta @</option>
                  <option value="needs_post_link">🔗 Falta link do post</option>
                  <option value="awaiting_payment">⏳ A Aguardar Pagamento</option>
                  <option value="pending">🔄 Pendente</option>
                  <option value="submitted">🚀 Submetido</option>
                  <option value="in_progress">🔄 Em Andamento</option>
                  <option value="completed">✅ Concluído</option>
                  <option value="partial">⚠️ Parcial</option>
                  <option value="cancelled">✕ Cancelado</option>
                </select>
                <button
                  onClick={() => deleteOrder(order.id)}
                  style={isPreOrder ? s.deleteBtn : s.deleteBtnSecondary}
                >
                  🗑 Apagar
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {viewingEmail && (
        <EmailViewerModal email={viewingEmail} onClose={() => setViewingEmail(null)} />
      )}

      {seqTestOpen && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={(e) => { if (e.target === e.currentTarget) setSeqTestOpen(false); }}>
          <div style={{ background: "#1a1625", border: "1px solid rgba(236,72,153,0.3)", borderRadius: 16, padding: 28, width: 420, maxWidth: "92vw" }}>
            <h3 style={{ margin: "0 0 4px", color: "#fff", fontSize: 16, fontWeight: 700 }}>📨 Testar Sequência Follow-up</h3>
            <p style={{ margin: "0 0 20px", color: "rgba(255,255,255,0.45)", fontSize: 13 }}>
              Envia um email de teste (com prefixo [TEST Day N]) sem alterar a base de dados.
            </p>

            {(seqTestStatus === "ok" || seqTestStatus === "background") ? (
              <div style={{ textAlign: "center", padding: "12px 0" }}>
                <div style={{ fontSize: 36, marginBottom: 8 }}>{seqTestStatus === "background" ? "⏳" : "✅"}</div>
                <p style={{ color: seqTestStatus === "background" ? "#fbbf24" : "#22c55e", fontWeight: 700, margin: "0 0 6px" }}>
                  {seqTestStatus === "background" ? "A enviar em background…" : "Enviado com sucesso!"}
                </p>
                <p style={{ color: "rgba(255,255,255,0.45)", fontSize: 13, margin: "0 0 20px", lineHeight: 1.5 }}>{seqTestResult}</p>
                <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                  <button onClick={() => setSeqTestStatus("idle")} style={{ background: "rgba(236,72,153,0.15)", border: "1px solid rgba(236,72,153,0.3)", color: "#ec4899", borderRadius: 8, padding: "8px 18px", cursor: "pointer", fontWeight: 600, fontSize: 13 }}>Enviar outro</button>
                  <button onClick={() => setSeqTestOpen(false)} style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.6)", borderRadius: 8, padding: "8px 18px", cursor: "pointer", fontSize: 13 }}>Fechar</button>
                </div>
              </div>
            ) : (
              <>
                <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
                  <input
                    type="email"
                    placeholder="email de teste (ex: teu@email.com)"
                    value={seqTestEmail}
                    onChange={(e) => setSeqTestEmail(e.target.value)}
                    style={{ width: "100%", boxSizing: "border-box", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 8, padding: "10px 12px", color: "#fff", fontSize: 14, outline: "none" }}
                    autoFocus
                  />
                  <input
                    type="text"
                    placeholder="@handle do Instagram (opcional)"
                    value={seqTestHandle}
                    onChange={(e) => setSeqTestHandle(e.target.value)}
                    style={{ width: "100%", boxSizing: "border-box", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 8, padding: "10px 12px", color: "#fff", fontSize: 14, outline: "none" }}
                  />
                  <select
                    value={seqTestDay}
                    onChange={(e) => setSeqTestDay(Number(e.target.value))}
                    style={{ width: "100%", boxSizing: "border-box", background: "#1a1625", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 8, padding: "10px 12px", color: "#fff", fontSize: 14, outline: "none", cursor: "pointer" }}
                  >
                    {Array.from({ length: 30 }, (_, i) => i + 1).map(d => (
                      <option key={d} value={d}>Dia {d}</option>
                    ))}
                    <option value={0}>📬 Todos os 30 (5s entre cada)</option>
                  </select>
                </div>
                {seqTestStatus === "error" && (
                  <p style={{ color: "#f87171", fontSize: 13, margin: "0 0 12px" }}>❌ {seqTestError}</p>
                )}
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    onClick={sendSeqTest}
                    disabled={seqTestStatus === "sending" || !seqTestEmail.trim()}
                    style={{ flex: 1, background: "linear-gradient(135deg,#ec4899,#8b5cf6)", border: "none", color: "#fff", borderRadius: 8, padding: "10px", cursor: "pointer", fontWeight: 700, fontSize: 13, opacity: (seqTestStatus === "sending" || !seqTestEmail.trim()) ? 0.6 : 1 }}
                  >
                    {seqTestStatus === "sending" ? "A enviar…" : seqTestDay === 0 ? "Enviar todos os 30" : `Enviar Dia ${seqTestDay}`}
                  </button>
                  <button onClick={() => setSeqTestOpen(false)} style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.6)", borderRadius: 8, padding: "10px 16px", cursor: "pointer", fontSize: 13 }}>Cancelar</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {testEmailOpen && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={(e) => { if (e.target === e.currentTarget) setTestEmailOpen(false); }}>
          <div style={{ background: "#1a1625", border: "1px solid rgba(139,92,246,0.25)", borderRadius: 16, padding: 28, width: 360, maxWidth: "90vw" }}>
            <h3 style={{ margin: "0 0 6px", color: "#fff", fontSize: 16, fontWeight: 700 }}>🧪 Email Teste</h3>
            <p style={{ margin: "0 0 18px", color: "rgba(255,255,255,0.5)", fontSize: 13 }}>
              Envia um email de teste para verificar se a configuração está a funcionar.
            </p>
            {testEmailStatus === "ok" ? (
              <div style={{ textAlign: "center", padding: "16px 0" }}>
                <div style={{ fontSize: 36, marginBottom: 8 }}>✅</div>
                <p style={{ color: "#22c55e", fontWeight: 700, margin: "0 0 4px" }}>Email enviado com sucesso!</p>
                <p style={{ color: "rgba(255,255,255,0.45)", fontSize: 13, margin: "0 0 18px" }}>Verifica a caixa de entrada de <strong>{testEmailTo}</strong></p>
                <button onClick={() => setTestEmailOpen(false)} style={{ background: "rgba(255,255,255,0.08)", border: "none", color: "#fff", borderRadius: 8, padding: "8px 20px", cursor: "pointer", fontWeight: 600, fontSize: 13 }}>Fechar</button>
              </div>
            ) : (
              <>
                <input
                  type="email"
                  placeholder="email@exemplo.com"
                  value={testEmailTo}
                  onChange={(e) => setTestEmailTo(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && sendTestEmail()}
                  style={{ width: "100%", boxSizing: "border-box", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 8, padding: "10px 12px", color: "#fff", fontSize: 14, marginBottom: 12, outline: "none" }}
                  autoFocus
                />
                {testEmailStatus === "error" && (
                  <p style={{ color: "#f87171", fontSize: 13, margin: "0 0 10px" }}>❌ {testEmailError}</p>
                )}
                <div style={{ display: "flex", gap: 8 }}>
                  <button onClick={sendTestEmail} disabled={testEmailStatus === "sending" || !testEmailTo.trim()}
                    style={{ flex: 1, background: "linear-gradient(135deg,#8b5cf6,#a855f7)", border: "none", color: "#fff", borderRadius: 8, padding: "10px", cursor: "pointer", fontWeight: 700, fontSize: 13, opacity: (testEmailStatus === "sending" || !testEmailTo.trim()) ? 0.6 : 1 }}>
                    {testEmailStatus === "sending" ? "A enviar…" : "Enviar Teste"}
                  </button>
                  <button onClick={() => setTestEmailOpen(false)} style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.6)", borderRadius: 8, padding: "10px 16px", cursor: "pointer", fontSize: 13 }}>Cancelar</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
      </div>
      )}

      {modalOrders && (
        <EmailComposeModal
          orders={modalOrders}
          adminPassword={adminPassword}
          onClose={() => { setModalOrders(null); setModalInitial(null); }}
          onSent={handleSent}
          onBulkQueued={(job) => setBulkJob(job)}
          initialTemplateId={modalInitial?.templateId}
          initialSubject={modalInitial?.subject}
          initialBodyHtml={modalInitial?.bodyHtml}
        />
      )}
    </div>
  );
}

// ─── Peakerr Order Section ────────────────────────────────────────────────────

function peakerrStatusColor(status?: string): string {
  if (!status) return "rgba(255,255,255,0.35)";
  const s = status.toLowerCase();
  if (s.includes("complete")) return "#22c55e";
  if (s.includes("fail") || s.includes("cancel") || s.includes("error")) return "#f87171";
  if (s.includes("progress") || s.includes("dispatch")) return "#60a5fa";
  if (s.includes("partial")) return "#fb923c";
  if (s.includes("pending")) return "#fbbf24";
  return "rgba(255,255,255,0.55)";
}

function formatDispatchAt(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const now = Date.now();
  const diff = d.getTime() - now;
  if (diff < 0) return `${d.toLocaleTimeString()} (em atraso)`;
  const mins = Math.round(diff / 60_000);
  if (mins < 2) return "em segundos";
  if (mins < 60) return `em ${mins} min`;
  return `em ${Math.round(mins / 60)}h`;
}

// ─── Chunk dispatch progress ──────────────────────────────────────────────────

const PLAN_PEAKERR_TOTAL: Record<string, number> = {
  "2k":   2_000,
  "6k":   6_000,
  "10k":  10_500,
  "20k":  21_000,
  "40k":  42_500,
  "100k": 105_000,
  "200k": 215_000,
  "400k": 425_000,
  "1M":   1_050_000,
};
const PEAKERR_MAX_CHUNK = 100_000;

function ChunkProgressBar({ order }: { order: Order }) {
  const planTotal = PLAN_PEAKERR_TOTAL[order.planSlug ?? ""] ?? order.quantity;
  const totalChunks = Math.ceil(planTotal / PEAKERR_MAX_CHUNK);
  const dispatchedQty = order.peakerrDispatchedQty ?? 0;
  const [countdown, setCountdown] = useState<string | null>(null);

  useEffect(() => {
    if (!order.peakerrNextChunkAt) { setCountdown(null); return; }
    function tick() {
      const diff = new Date(order.peakerrNextChunkAt!).getTime() - Date.now();
      if (diff <= 0) { setCountdown("a despachar..."); return; }
      const m = Math.floor(diff / 60_000);
      const s = Math.floor((diff % 60_000) / 1000);
      setCountdown(`${m}m ${String(s).padStart(2, "0")}s`);
    }
    tick();
    const id = setInterval(tick, 1_000);
    return () => clearInterval(id);
  }, [order.peakerrNextChunkAt]);

  if (totalChunks <= 1 || dispatchedQty === 0) return null;

  const chunksDone = dispatchedQty >= planTotal
    ? totalChunks
    : Math.ceil(dispatchedQty / PEAKERR_MAX_CHUNK);
  const chunksRemaining = totalChunks - chunksDone;
  const pct = Math.round((chunksDone / totalChunks) * 100);
  const isWaiting = Boolean(order.peakerrNextChunkAt) && chunksRemaining > 0;

  return (
    <div style={{ marginTop: 8, marginBottom: 4 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4, fontSize: 11, color: "rgba(255,255,255,0.5)" }}>
        <span>
          📦 Lotes:&nbsp;
          <strong style={{ color: "#a5b4fc" }}>{chunksDone}</strong>/{totalChunks}
          {chunksRemaining > 0 && (
            <span style={{ color: "rgba(255,255,255,0.3)" }}>&nbsp;({chunksRemaining} restantes)</span>
          )}
        </span>
        {isWaiting && countdown && (
          <span style={{ color: "#fbbf24", fontWeight: 600 }}>⏱ próximo em {countdown}</span>
        )}
        {!isWaiting && chunksRemaining > 0 && (
          <span style={{ color: "#60a5fa" }}>a despachar…</span>
        )}
      </div>
      <div style={{ height: 5, background: "rgba(255,255,255,0.07)", borderRadius: 3, overflow: "hidden" }}>
        <div style={{
          height: "100%",
          width: `${pct}%`,
          background: chunksDone >= totalChunks ? "#22c55e" : "linear-gradient(90deg,#7c3aed,#a78bfa)",
          borderRadius: 3,
          transition: "width 0.4s",
        }} />
      </div>
      <div style={{ marginTop: 3, fontSize: 10, color: "rgba(255,255,255,0.25)", textAlign: "right" }}>
        {dispatchedQty.toLocaleString()} / {planTotal.toLocaleString()} seguidores na fila
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────────

function PeakerrOrderSection({
  order,
  actionState,
  onRetry,
  onSchedule,
  onCancelDispatch,
  onDispatchNow,
  onRestoreFromChunks,
  onResendPostLinkEmail,
  serviceChain,
}: {
  order: Order;
  actionState: "idle" | "loading" | "ok" | "error";
  onRetry: (serviceId?: number) => void;
  onSchedule: () => void;
  onCancelDispatch: () => void;
  onDispatchNow: () => void;
  onRestoreFromChunks: () => void;
  onResendPostLinkEmail: () => void;
  serviceChain: number[];
}) {
  const hasDispatch = Boolean(order.peakerrDispatchAt);
  const hasOrder = Boolean(order.peakerrOrderId);
  const isFailed = (order.peakerrStatus ?? "").toLowerCase().startsWith("fail");
  const loading = actionState === "loading";

  // Determine phase label
  let phaseLabel: React.ReactNode;
  let phaseColor: string;
  if (hasOrder) {
    const ids = (order.peakerrOrderId ?? "").split(",").filter(Boolean);
    const idLabel = ids.length > 1
      ? `${ids.length} pedidos Peakerr`
      : `Peakerr #${ids[0]}`;
    phaseLabel = <>✅ Despachado automaticamente → <strong style={{ color: "#fff" }}>{idLabel}</strong></>;
    phaseColor = "#22c55e";
  } else if (hasDispatch && !isFailed) {
    phaseLabel = <>⏳ Agendado — envio {formatDispatchAt(order.peakerrDispatchAt!)}</>;
    phaseColor = "#a5b4fc";
  } else if (isFailed) {
    const failReason = (order.peakerrStatus ?? "").replace(/^failed:\s*/i, "").trim();
    phaseLabel = <>❌ Falha no envio{failReason ? <span style={{ color: "#fca5a5", fontWeight: 400 }}> — {failReason}</span> : null}</>;
    phaseColor = "#f87171";
  } else {
    phaseLabel = <>Sem envio agendado</>;
    phaseColor = "rgba(255,255,255,0.3)";
  }

  return (
    <div style={{ marginTop: 10, padding: "10px 14px", background: "rgba(139,92,246,0.06)", border: "1px solid rgba(139,92,246,0.18)", borderRadius: 10, fontSize: 12 }}>
      {/* Header row */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6, flexWrap: "wrap" }}>
        <span style={{ color: "rgba(139,92,246,0.85)", fontWeight: 700, fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase" }}>Peakerr</span>
        <span style={{ color: phaseColor, fontWeight: 600 }}>{phaseLabel}</span>
        {(order.peakerrRetries ?? 0) > 0 && (
          <span style={{ color: "#fb923c", fontSize: 11 }}>· retries: {order.peakerrRetries}</span>
        )}
      </div>

      <ChunkProgressBar order={order} />

      {/* Per-chunk detail table — shown when chunk tracking data exists */}
      {hasOrder && order.peakerrChunks && order.peakerrChunks.length > 0 && (
        <div style={{ marginBottom: 8 }}>
          <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}><div style={{ display: "grid", gridTemplateColumns: "auto auto auto auto auto auto", gap: "3px 10px", alignItems: "center", fontSize: 11, color: "rgba(255,255,255,0.45)", minWidth: 380 }}>
            <span style={{ fontWeight: 700, color: "rgba(255,255,255,0.25)", fontSize: 10 }}>TENTATIVA</span>
            <span style={{ fontWeight: 700, color: "rgba(255,255,255,0.25)", fontSize: 10 }}>PEAKERR ID</span>
            <span style={{ fontWeight: 700, color: "rgba(255,255,255,0.25)", fontSize: 10 }}>SERVIÇO</span>
            <span style={{ fontWeight: 700, color: "rgba(255,255,255,0.25)", fontSize: 10 }}>QTD</span>
            <span style={{ fontWeight: 700, color: "rgba(255,255,255,0.25)", fontSize: 10 }}>STATUS</span>
            <span style={{ fontWeight: 700, color: "rgba(255,255,255,0.25)", fontSize: 10 }}>CUSTO</span>
            {order.peakerrChunks.map((chunk) => (
              <>
                <span key={`a-${chunk.id}`} style={{ color: "rgba(255,255,255,0.3)" }}>#{chunk.attempt}</span>
                <span key={`id-${chunk.id}`} style={{ color: "#c4b5fd", fontWeight: 600 }}>{chunk.peakerrOrderId}</span>
                <span key={`svc-${chunk.id}`} style={{ color: "rgba(255,255,255,0.5)" }}>{chunk.serviceId}</span>
                <span key={`q-${chunk.id}`} style={{ color: "rgba(255,255,255,0.6)" }}>{chunk.quantity.toLocaleString()}</span>
                <span key={`st-${chunk.id}`} style={{ color: peakerrStatusColor(chunk.status), fontWeight: 600 }}>{chunk.status}</span>
                <span key={`ch-${chunk.id}`} style={{ color: "#fbbf24" }}>{chunk.charge !== undefined ? `$${chunk.charge.toFixed(4)}` : "—"}</span>
              </>
            ))}
          </div></div>
          {order.peakerrCharge !== undefined && (
            <div style={{ marginTop: 4, fontSize: 11, color: "rgba(255,255,255,0.35)" }}>
              Custo total: <strong style={{ color: "#fbbf24" }}>${order.peakerrCharge.toFixed(4)}</strong>
            </div>
          )}
        </div>
      )}

      {/* Legacy detail row — shown for orders without chunk tracking data */}
      {hasOrder && (!order.peakerrChunks || order.peakerrChunks.length === 0) && (
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", color: "rgba(255,255,255,0.45)", marginBottom: 6 }}>
          {order.peakerrServiceId && (
            <span>Serviço: <strong style={{ color: "#c4b5fd" }}>{order.peakerrServiceId}</strong></span>
          )}
          {order.peakerrStatus && (
            <span>Status: <strong style={{ color: peakerrStatusColor(order.peakerrStatus) }}>{order.peakerrStatus}</strong></span>
          )}
          {order.peakerrCharge !== undefined && (
            <span>Custo: <strong style={{ color: "#fbbf24" }}>${order.peakerrCharge.toFixed(4)}</strong></span>
          )}
          {(() => {
            const ids = (order.peakerrOrderId ?? "").split(",").filter(Boolean);
            if (ids.length > 1) {
              return <span>IDs: <strong style={{ color: "rgba(255,255,255,0.7)" }}>{ids.map((id: string) => `#${id}`).join(", ")}</strong></span>;
            }
            return null;
          })()}
        </div>
      )}

      {/* Action buttons */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {/* Not scheduled yet → offer schedule */}
        {!hasDispatch && !hasOrder && !isFailed && (
          <button
            onClick={onSchedule}
            disabled={loading}
            style={{ background: "rgba(139,92,246,0.12)", border: "1px solid rgba(139,92,246,0.3)", color: "rgba(139,92,246,0.9)", borderRadius: 6, padding: "4px 12px", cursor: loading ? "not-allowed" : "pointer", fontSize: 11, fontWeight: 600, opacity: loading ? 0.6 : 1 }}
          >
            {loading ? "…" : "📅 Agendar envio"}
          </button>
        )}
        {/* Has chunks but no order ID → crash mid-dispatch, offer restore */}
        {!hasOrder && order.peakerrChunks && order.peakerrChunks.length > 0 && (
          <button
            onClick={onRestoreFromChunks}
            disabled={loading}
            title="O servidor crashou entre criar o chunk e guardar o ID. Clica para restaurar o link."
            style={{ background: "rgba(251,191,36,0.12)", border: "1px solid rgba(251,191,36,0.35)", color: "#fbbf24", borderRadius: 6, padding: "4px 12px", cursor: loading ? "not-allowed" : "pointer", fontSize: 11, fontWeight: 600, opacity: loading ? 0.6 : 1 }}
          >
            {loading ? "…" : "🔗 Restaurar link Peakerr"}
          </button>
        )}
        {/* Scheduled but not yet dispatched → offer dispatch now + cancel */}
        {hasDispatch && !hasOrder && !isFailed && (
          <>
            <button
              onClick={onDispatchNow}
              disabled={loading}
              style={{ background: "rgba(34,197,94,0.12)", border: "1px solid rgba(34,197,94,0.35)", color: "#4ade80", borderRadius: 6, padding: "4px 12px", cursor: loading ? "not-allowed" : "pointer", fontSize: 11, fontWeight: 600, opacity: loading ? 0.6 : 1 }}
            >
              {loading ? "…" : "⚡ Enviar agora"}
            </button>
            <button
              onClick={onCancelDispatch}
              disabled={loading}
              style={{ background: "rgba(239,68,68,0.10)", border: "1px solid rgba(239,68,68,0.28)", color: "#f87171", borderRadius: 6, padding: "4px 12px", cursor: loading ? "not-allowed" : "pointer", fontSize: 11, fontWeight: 600, opacity: loading ? 0.6 : 1 }}
            >
              {loading ? "…" : "✕ Cancelar agendamento"}
            </button>
          </>
        )}
        {/* Failed → offer re-schedule */}
        {isFailed && !hasOrder && (
          <button
            onClick={onSchedule}
            disabled={loading}
            style={{ background: "rgba(139,92,246,0.12)", border: "1px solid rgba(139,92,246,0.3)", color: "rgba(139,92,246,0.9)", borderRadius: 6, padding: "4px 12px", cursor: loading ? "not-allowed" : "pointer", fontSize: 11, fontWeight: 600, opacity: loading ? 0.6 : 1 }}
          >
            {loading ? "…" : "📅 Reagendar"}
          </button>
        )}
        {/* Failed due to missing post link → resend customer email */}
        {isFailed && (order.peakerrStatus ?? "").toLowerCase().includes("post link required") && (
          <button
            onClick={onResendPostLinkEmail}
            disabled={loading}
            style={{ background: "rgba(249,115,22,0.12)", border: "1px solid rgba(249,115,22,0.35)", color: "#fb923c", borderRadius: 6, padding: "4px 12px", cursor: loading ? "not-allowed" : "pointer", fontSize: 11, fontWeight: 600, opacity: loading ? 0.6 : 1 }}
            title="Reenviar email ao cliente a pedir o link do post"
          >
            {loading ? "…" : "📧 Reenviar email link do post"}
          </button>
        )}
        {/* Dispatched → offer retry with service picker */}
        {(hasOrder || isFailed) && (
          <div style={{ display: "flex", alignItems: "center", gap: 0 }}>
            <button
              onClick={() => onRetry()}
              disabled={loading}
              style={{ background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.3)", borderRight: "none", color: "#f87171", borderRadius: "6px 0 0 6px", padding: "4px 10px", cursor: loading ? "not-allowed" : "pointer", fontSize: 11, fontWeight: 600, opacity: loading ? 0.6 : 1 }}
            >
              {loading ? "…" : "🔄 Retry"}
            </button>
            <select
              disabled={loading}
              defaultValue=""
              onChange={(e) => {
                const val = e.target.value;
                e.target.value = "";
                if (val) onRetry(Number(val));
              }}
              style={{ background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.3)", borderLeft: "1px solid rgba(239,68,68,0.15)", color: "#f87171", borderRadius: "0 6px 6px 0", padding: "4px 4px", cursor: loading ? "not-allowed" : "pointer", fontSize: 11, fontWeight: 600, opacity: loading ? 0.6 : 1, outline: "none" }}
              title="Escolher serviço para retry"
            >
              <option value="" disabled>▾ serviço</option>
              {serviceChain.filter((s) => s > 0).map((s, i) => (
                <option key={s} value={s}>{i + 1}º — {s}</option>
              ))}
            </select>
          </div>
        )}
        {actionState === "ok" && (
          <span style={{ color: "#22c55e", fontSize: 11, alignSelf: "center" }}>✓ Feito</span>
        )}
        {actionState === "error" && (
          <span style={{ color: "#f87171", fontSize: 11, alignSelf: "center" }}>✗ Erro</span>
        )}
      </div>
    </div>
  );
}

function toModalOrder(order: Order): ModalOrder {
  return {
    id: order.id,
    // Compose modal greets the customer — fall back gracefully when the
    // pre-order didn't capture a name.
    customerName: order.customerName ?? "",
    customerEmail: order.customerEmail,
    instagramUsername: order.instagramUsername,
    quantity: order.quantity,
    planName: order.planName,
  };
}

function statusBadgeStyle(status: Order["status"]): React.CSSProperties {
  if (status === "awaiting_payment") return { background: "#F9731622", color: "#F97316" };
  if (status === "pending") return { background: "#F59E0B22", color: "#F59E0B" };
  if (status === "submitted") return { background: "#3B82F622", color: "#3B82F6" };
  if (status === "in_progress") return { background: "#6366f122", color: "#818cf8" };
  if (status === "partial") return { background: "#fb923c22", color: "#fb923c" };
  if (status === "cancelled") return { background: "#f8717122", color: "#f87171" };
  return { background: "#10B98122", color: "#10B981" };
}

function EmailViewerModal({ email, onClose }: { email: EmailLogEntry; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div style={viewer.backdrop} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div style={viewer.modal}>
        <div style={viewer.header}>
          <div>
            <div style={viewer.subject}>{email.subject}</div>
            <div style={viewer.meta}>
              Para {email.customerEmail} · {new Date(email.sentAt).toLocaleString()} · {email.source}
              {email.status === "failed" ? ` · falhou${email.errorMessage ? `: ${email.errorMessage}` : ""}` : ""}
            </div>
          </div>
          <button onClick={onClose} style={viewer.closeBtn}>✕</button>
        </div>
        <div style={viewer.body} dangerouslySetInnerHTML={{ __html: email.htmlBody }} />
      </div>
    </div>
  );
}

const loginStyles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: "#0A0A0A",
    color: "#fff",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontFamily: "-apple-system, sans-serif",
    padding: 24,
  },
  card: {
    background: "#141414",
    border: "1px solid #1F1F1F",
    borderRadius: 12,
    padding: 32,
    width: "100%",
    maxWidth: 360,
    display: "flex",
    flexDirection: "column",
    gap: 16,
  },
  title: { fontSize: 22, fontWeight: 800, margin: 0, textAlign: "center" },
  subtitle: { color: "#666", fontSize: 13, textAlign: "center", margin: 0 },
  input: {
    background: "#0A0A0A",
    border: "2px solid #333",
    color: "#fff",
    padding: "12px 14px",
    borderRadius: 6,
    fontSize: 15,
    outline: "none",
    fontFamily: "inherit",
  },
  error: {
    background: "#7F1D1D33",
    color: "#FCA5A5",
    padding: 10,
    borderRadius: 6,
    fontSize: 13,
    textAlign: "center",
  },
  button: {
    background: "#8B5CF6",
    color: "#fff",
    border: "none",
    padding: "12px 20px",
    borderRadius: 6,
    fontSize: 14,
    fontWeight: 700,
    cursor: "pointer",
  },
};

const s: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: "#0A0A0A",
    color: "#fff",
    fontFamily: "-apple-system, sans-serif",
    padding: 24,
  },
  selectionBar: {
    position: "sticky",
    top: 0,
    zIndex: 50,
    background: "linear-gradient(135deg, #1A0E33, #2D1B4E)",
    border: "1px solid #8B5CF6",
    color: "#fff",
    padding: "12px 18px",
    borderRadius: 10,
    marginBottom: 16,
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    boxShadow: "0 8px 24px rgba(139,92,246,0.3)",
  },
  selectionCount: { fontWeight: 700, fontSize: 14 },
  bulkSendBtn: {
    background: "linear-gradient(135deg, #8B5CF6, #EC4899, #F97316)",
    color: "#fff",
    border: "none",
    padding: "8px 16px",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 13,
    fontWeight: 700,
  },
  bulkClearBtn: {
    background: "transparent",
    color: "#aaa",
    border: "1px solid #3A2860",
    padding: "8px 14px",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 13,
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 24,
  },
  title: { fontSize: 24, fontWeight: 800, margin: 0 },
  refreshBtn: {
    background: "#1F1F1F",
    color: "#fff",
    border: "1px solid #333",
    padding: "8px 14px",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 13,
  },
  searchBox: {
    position: "relative",
    marginBottom: 12,
    maxWidth: 480,
  },
  searchInput: {
    width: "100%",
    background: "#0F0820",
    border: "1px solid #2A1B4A",
    color: "#fff",
    padding: "10px 36px 10px 14px",
    borderRadius: 8,
    fontSize: 14,
    outline: "none",
    fontFamily: "inherit",
    boxSizing: "border-box",
  },
  searchClear: {
    position: "absolute",
    right: 6,
    top: "50%",
    transform: "translateY(-50%)",
    background: "transparent",
    border: "none",
    color: "#888",
    cursor: "pointer",
    fontSize: 14,
    padding: "4px 10px",
  },
  filters: { display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" },
  filterBtn: {
    background: "#1F1F1F",
    color: "#aaa",
    border: "1px solid #333",
    padding: "8px 14px",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 13,
    fontWeight: 600,
  },
  filterBtnActive: {
    background: "#8B5CF6",
    color: "#fff",
    borderColor: "#8B5CF6",
  },
  // Awaiting Payment tab gets its own warm color so it stands out — these
  // are the orders most likely to need admin attention (lost revenue).
  filterBtnAwaiting: {
    background: "#1A0F00",
    color: "#F97316",
    borderColor: "#7A3A0A",
  },
  filterBtnAwaitingActive: {
    background: "linear-gradient(135deg, #F97316, #F59E0B)",
    color: "#fff",
    borderColor: "#F97316",
  },
  abandonedToggle: {
    display: "inline-flex",
    alignItems: "center",
    gap: 8,
    color: "#aaa",
    fontSize: 13,
    marginBottom: 16,
    cursor: "pointer",
    userSelect: "none",
  },
  empty: { color: "#666", fontSize: 14 },
  table: { display: "flex", flexDirection: "column", gap: 12 },
  row: {
    background: "#141414",
    border: "1px solid #1F1F1F",
    borderRadius: 8,
    padding: 16,
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 16,
    flexWrap: "wrap",
  },
  rowSelected: {
    border: "1px solid #8B5CF6",
    background: "#1A0E33",
  },
  rowPreOrder: {
    borderLeft: "3px solid #F97316",
  },
  rowAbandoned: {
    opacity: 0.55,
  },
  priceTag: {
    color: "#A78BFA",
    fontWeight: 600,
    fontSize: 13,
    marginLeft: 6,
  },
  badgeAbandoned: {
    background: "#7F1D1D55",
    color: "#FCA5A5",
  },
  checkboxCol: {
    display: "flex",
    alignItems: "flex-start",
    paddingTop: 4,
  },
  checkbox: {
    width: 18,
    height: 18,
    cursor: "pointer",
    accentColor: "#8B5CF6",
  },
  rowMain: { flex: 1, minWidth: 0 },
  rowHeader: {
    display: "flex",
    gap: 12,
    alignItems: "center",
    marginBottom: 12,
    flexWrap: "wrap",
  },
  plan: { fontWeight: 700, fontSize: 15 },
  statusBadge: {
    fontSize: 11,
    fontWeight: 700,
    padding: "3px 10px",
    borderRadius: 999,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  date: { fontSize: 12, color: "#666" },
  rowDetails: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
    fontSize: 14,
    color: "#ccc",
  },
  igLink: {
    color: "#8B5CF6",
    textDecoration: "none",
  },
  quantity: { fontWeight: 700, color: "#fff", fontFamily: "monospace" },
  copyBtn: {
    background: "transparent",
    border: "1px solid #333",
    color: "#aaa",
    fontSize: 11,
    padding: "2px 8px",
    borderRadius: 4,
    cursor: "pointer",
    marginLeft: 8,
  },
  historyToggle: {
    background: "transparent",
    border: "1px dashed #3A2860",
    color: "#A78BFA",
    padding: "6px 12px",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 12,
    fontWeight: 600,
    marginTop: 12,
    alignSelf: "flex-start",
  },
  historyBox: {
    background: "#0F0820",
    border: "1px solid #2A1B4A",
    borderRadius: 8,
    padding: 10,
    marginTop: 8,
  },
  historyEmpty: { color: "#666", fontSize: 12, padding: 8 },
  historyList: { listStyle: "none", margin: 0, padding: 0 },
  historyItem: {
    padding: "10px 8px",
    borderBottom: "1px solid #1F1330",
    display: "flex",
    flexDirection: "column",
    gap: 4,
  },
  historySubject: { fontSize: 13, color: "#fff", fontWeight: 600 },
  historyBadge: {
    fontSize: 10,
    fontWeight: 700,
    padding: "2px 8px",
    borderRadius: 999,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  badgeAuto: { background: "#33333355", color: "#aaa" },
  badgeManual: { background: "#8B5CF633", color: "#A78BFA" },
  badgeFailed: { background: "#7F1D1D55", color: "#FCA5A5" },
  historyMeta: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    fontSize: 11,
    color: "#888",
  },
  viewBtn: {
    background: "transparent",
    border: "1px solid #3A2860",
    color: "#A78BFA",
    fontSize: 11,
    padding: "3px 10px",
    borderRadius: 4,
    cursor: "pointer",
  },
  actions: {
    display: "flex",
    gap: 8,
    flexDirection: "column",
    alignItems: "stretch",
  },
  emailBtn: {
    background: "linear-gradient(135deg, #8B5CF6, #EC4899)",
    color: "#fff",
    border: "none",
    padding: "10px 16px",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 13,
    fontWeight: 600,
  },
  actionBtn: {
    background: "#3B82F6",
    color: "#fff",
    border: "none",
    padding: "10px 16px",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 13,
    fontWeight: 600,
  },
  actionBtnDone: {
    background: "#10B981",
    color: "#fff",
    border: "none",
    padding: "10px 16px",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 13,
    fontWeight: 600,
  },
  actionBtnUndo: {
    background: "transparent",
    color: "#888",
    border: "1px solid #333",
    padding: "10px 16px",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 13,
  },
  markPaidBtn: {
    background: "linear-gradient(135deg, #F97316, #F59E0B)",
    color: "#fff",
    border: "none",
    padding: "10px 16px",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 13,
    fontWeight: 700,
  },
  deleteBtn: {
    background: "transparent",
    color: "#FCA5A5",
    border: "1px solid #7F1D1D",
    padding: "10px 16px",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 13,
    fontWeight: 600,
  },
  deleteBtnSecondary: {
    background: "transparent",
    color: "#666",
    border: "1px solid #333",
    padding: "8px 14px",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 12,
    marginTop: 4,
  },
};

const viewer: Record<string, React.CSSProperties> = {
  backdrop: {
    position: "fixed",
    inset: 0,
    background: "rgba(0,0,0,0.85)",
    zIndex: 1100,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  modal: {
    background: "#0F0820",
    border: "1px solid #3A2860",
    borderRadius: 12,
    width: "100%",
    maxWidth: 720,
    maxHeight: "85vh",
    display: "flex",
    flexDirection: "column",
    color: "#fff",
  },
  header: {
    padding: "14px 20px",
    borderBottom: "1px solid #2A1B4A",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  subject: { fontSize: 16, fontWeight: 700 },
  meta: { fontSize: 12, color: "#A78BFA", marginTop: 4 },
  closeBtn: {
    background: "transparent",
    border: "1px solid #3A2860",
    color: "#aaa",
    width: 30,
    height: 30,
    borderRadius: 6,
    cursor: "pointer",
  },
  body: {
    padding: 20,
    background: "#fff",
    color: "#1F1B2E",
    overflowY: "auto",
    margin: 16,
    borderRadius: 8,
    fontSize: 14,
    lineHeight: 1.6,
  },
};
