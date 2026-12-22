import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { usePageTracking } from "../hooks/use-page-tracking";
import {
  clearAdminSession,
  getStoredAdminPassword,
  saveAdminSession,
  validateAdminPassword,
} from "../lib/admin-auth";
import { appendUtmsToPath } from "../lib/utm-storage";
import EmailComposeModal, { type ModalOrder } from "../components/EmailComposeModal";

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
  // Perfect Pay / CenterPag webhook data
  perfectpayOrderId?: string;
  perfectpayProductName?: string;
}

type FilterTab = "all" | "needs_post_link" | "awaiting_payment" | "pending" | "submitted" | "in_progress" | "completed" | "partial" | "cancelled";

const ABANDONED_THRESHOLD_MS = 48 * 60 * 60 * 1000; // 48 hours

// Bonus followers sent to Peakerr on top of the plan's sold quantity.
// 2k and 6k have no bonus — they are not included.
const PLAN_BONUS_MAP: Record<string, number> = {
  "10k": 500, "20k": 1000,
  "40k": 2500, "100k": 5000, "200k": 15000, "400k": 25000, "1M": 50000,
};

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
  custom: "📝",
};

// Sanitize Instagram username for use in a profile URL.
// Instagram only allows alphanumeric, underscore, and dot.
function sanitizeIgUsername(raw: string): string {
  return String(raw).trim().replace(/^@+/, "").replace(/[^a-zA-Z0-9._]/g, "");
}

export default function Admin() {
  usePageTracking();
  const [authed, setAuthed] = useState<boolean>(() => {
    return Boolean(getStoredAdminPassword());
  });
  const [pwd, setPwd] = useState("");
  const [loginError, setLoginError] = useState("");

  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState<FilterTab>("awaiting_payment");
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [hideAbandoned, setHideAbandoned] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [modalOrders, setModalOrders] = useState<ModalOrder[] | null>(null);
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
  const [viewingEmail, setViewingEmail] = useState<EmailLogEntry | null>(null);

  const [testEmailOpen, setTestEmailOpen] = useState(false);
  const [testEmailTo, setTestEmailTo] = useState("");
  const [testEmailStatus, setTestEmailStatus] = useState<"idle" | "sending" | "ok" | "error">("idle");
  const [testEmailError, setTestEmailError] = useState("");

  // Peakerr balance widget
  const [peakerrBalance, setPeakerrBalance] = useState<{ balance: string; currency: string } | null>(null);
  const [peakerrBalanceLoading, setPeakerrBalanceLoading] = useState(false);
  const [peakerrBalanceError, setPeakerrBalanceError] = useState("");

  // Peakerr service chain config
  const [followersChain, setFollowersChain] = useState<number[]>([]);
  const [followersChainInput, setFollowersChainInput] = useState("");
  const [followersChainStatus, setFollowersChainStatus] = useState<"idle"|"loading"|"saving"|"ok"|"error">("idle");
  const [followersChainError, setFollowersChainError] = useState("");

  const [likesChain, setLikesChain] = useState<number[]>([]);
  const [likesChainInput, setLikesChainInput] = useState("");
  const [likesChainStatus, setLikesChainStatus] = useState<"idle"|"loading"|"saving"|"ok"|"error">("idle");
  const [likesChainError, setLikesChainError] = useState("");

  const [viewsChain, setViewsChain] = useState<number[]>([]);
  const [viewsChainInput, setViewsChainInput] = useState("");
  const [viewsChainStatus, setViewsChainStatus] = useState<"idle"|"loading"|"saving"|"ok"|"error">("idle");
  const [viewsChainError, setViewsChainError] = useState("");

  // Per-order Peakerr action state: orderId → "idle"|"loading"|"ok"|"error"
  const [peakerrActions, setPeakerrActions] = useState<Record<string, "idle" | "loading" | "ok" | "error">>({});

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
      setPeakerrBalanceError("Network error");
    } finally {
      setPeakerrBalanceLoading(false);
    }
  };

  const fetchServiceChain = async (kind: "followers"|"likes"|"views") => {
    if (!adminPassword) return;
    const setStatus = kind === "followers" ? setFollowersChainStatus : kind === "likes" ? setLikesChainStatus : setViewsChainStatus;
    const setChain = kind === "followers" ? setFollowersChain : kind === "likes" ? setLikesChain : setViewsChain;
    const setInput = kind === "followers" ? setFollowersChainInput : kind === "likes" ? setLikesChainInput : setViewsChainInput;
    const url = kind === "followers" ? "/api/admin/peakerr/services" : `/api/admin/peakerr/services/${kind}`;
    setStatus("loading");
    try {
      const res = await fetch(url, { headers: { "x-admin-password": adminPassword } });
      if (!res.ok) { setStatus("error"); return; }
      const data = await res.json() as { services: number[] };
      setChain(data.services);
      setInput(data.services.join(", "));
      setStatus("idle");
    } catch { setStatus("error"); }
  };

  const saveServiceChain = async (kind: "followers"|"likes"|"views") => {
    if (!adminPassword) return;
    const input = kind === "followers" ? followersChainInput : kind === "likes" ? likesChainInput : viewsChainInput;
    const setStatus = kind === "followers" ? setFollowersChainStatus : kind === "likes" ? setLikesChainStatus : setViewsChainStatus;
    const setError = kind === "followers" ? setFollowersChainError : kind === "likes" ? setLikesChainError : setViewsChainError;
    const setChain = kind === "followers" ? setFollowersChain : kind === "likes" ? setLikesChain : setViewsChain;
    const url = kind === "followers" ? "/api/admin/peakerr/services" : `/api/admin/peakerr/services/${kind}`;
    const parsed = input.split(",").map((s) => parseInt(s.trim(), 10)).filter((n) => !isNaN(n) && n > 0);
    if (parsed.length === 0) { setError("Enter at least one valid service ID"); return; }
    setStatus("saving");
    setError("");
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-admin-password": adminPassword },
        body: JSON.stringify({ services: parsed }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({})) as { error?: string };
        setError(d.error ?? `HTTP ${res.status}`);
        setStatus("error");
        return;
      }
      const data = await res.json() as { services: number[] };
      setChain(data.services);
      setStatus("ok");
      setTimeout(() => setStatus("idle"), 2000);
    } catch { setError("Network error"); setStatus("error"); }
  };

  const peakerrRetry = async (orderId: string) => {
    if (!adminPassword) return;
    if (!confirm("Retry this order with the fallback service?")) return;
    setPeakerrActions((p) => ({ ...p, [orderId]: "loading" }));
    try {
      const res = await fetch(`/api/admin/peakerr/orders/${orderId}/retry`, {
        method: "POST",
        headers: { "x-admin-password": adminPassword },
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({})) as { error?: string };
        alert(`Retry failed: ${d.error ?? `HTTP ${res.status}`}`);
        setPeakerrActions((p) => ({ ...p, [orderId]: "error" }));
        return;
      }
      setPeakerrActions((p) => ({ ...p, [orderId]: "ok" }));
      await load();
    } catch {
      alert("Network error during retry");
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
        alert(`Schedule failed: ${d.error ?? `HTTP ${res.status}`}`);
        setPeakerrActions((p) => ({ ...p, [orderId]: "error" }));
        return;
      }
      const d = await res.json() as { message?: string };
      alert(d.message ?? "Scheduled!");
      setPeakerrActions((p) => ({ ...p, [orderId]: "ok" }));
      await load();
    } catch {
      alert("Network error");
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
        alert(`Dispatch failed: ${d.error ?? `HTTP ${res.status}`}`);
        setPeakerrActions((p) => ({ ...p, [orderId]: "error" }));
        return;
      }
      setPeakerrActions((p) => ({ ...p, [orderId]: "ok" }));
      await load();
    } catch {
      alert("Network error");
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
        alert(`Cancel failed: ${d.error ?? `HTTP ${res.status}`}`);
        setPeakerrActions((p) => ({ ...p, [orderId]: "error" }));
        return;
      }
      setPeakerrActions((p) => ({ ...p, [orderId]: "idle" }));
      await load();
    } catch {
      alert("Network error");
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
        alert(`Failed to send email: ${d.error ?? `HTTP ${res.status}`}`);
        setPeakerrActions((p) => ({ ...p, [orderId]: "error" }));
        return;
      }
      setPeakerrActions((p) => ({ ...p, [orderId]: "ok" }));
      await load();
    } catch {
      alert("Network error");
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
    const interval = setInterval(() => void fetchPeakerrBalance(), 5 * 60_000);
    return () => clearInterval(interval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed]);

  useEffect(() => {
    if (!authed) return;
    void fetchServiceChain("followers");
    void fetchServiceChain("likes");
    void fetchServiceChain("views");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed]);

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
      alert("Admin session missing. Please log in again.");
      return;
    }
    if (!confirm("Mark this pre-order as paid? The customer will get a confirmation email.")) {
      return;
    }
    try {
      const res = await fetch(`/api/admin/orders/${id}/mark-paid`, {
        method: "POST",
        headers: { "x-admin-password": adminPassword },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        alert(`Couldn't mark as paid: ${data?.error ?? `HTTP ${res.status}`}`);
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
      alert("Couldn't reach the server. Try again.");
    }
  };

  // Delete an order from the JSON store. Used to clean up abandoned
  // pre-orders or bad test data. Confirmation prompt is mandatory — this
  // is destructive and not undoable.
  const deleteOrder = async (id: string) => {
    if (!adminPassword) {
      alert("Admin session missing. Please log in again.");
      return;
    }
    if (!confirm("Delete this order permanently? This cannot be undone.")) {
      return;
    }
    try {
      const res = await fetch(`/api/admin/orders/${id}`, {
        method: "DELETE",
        headers: { "x-admin-password": adminPassword },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        alert(`Couldn't delete: ${data?.error ?? `HTTP ${res.status}`}`);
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
    async (orderId: string) => {
      if (!adminPassword) return;
      setHistoryByOrder((prev) => ({ ...prev, [orderId]: prev[orderId] ?? null }));
      try {
        const res = await fetch(
          `/api/admin/email/history?orderId=${encodeURIComponent(orderId)}`,
          { headers: { "x-admin-password": adminPassword } },
        );
        if (!res.ok) {
          // Surface auth/server errors instead of silently showing "no emails"
          console.error(
            `Email history fetch failed for ${orderId}: HTTP ${res.status}`,
          );
          alert(
            res.status === 401
              ? "Admin session expired. Please log in again."
              : `Couldn't load email history (server returned ${res.status}).`,
          );
          // Clear the loading sentinel so the UI doesn't get stuck on "Loading…"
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
        alert("Couldn't reach the server. Check your connection and try again.");
        setHistoryByOrder((prev) => {
          const next = { ...prev };
          delete next[orderId];
          return next;
        });
      }
    },
    [adminPassword],
  );

  const toggleHistory = (orderId: string) => {
    setExpandedOrders((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) {
        next.delete(orderId);
      } else {
        next.add(orderId);
        if (historyByOrder[orderId] === undefined) {
          void fetchHistory(orderId);
        }
      }
      return next;
    });
  };

  const toggleSelect = (orderId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) next.delete(orderId);
      else next.add(orderId);
      return next;
    });
  };

  const clearSelection = () => setSelectedIds(new Set());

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
    setModalOrders([toModalOrder(order)]);
  };

  const openModalForSelection = () => {
    const list = orders
      .filter((o) => selectedIds.has(o.id))
      .map(toModalOrder);
    if (list.length > 0) setModalOrders(list);
  };

  const handleSent = (sentOrderIds: string[]) => {
    // Clear cached history for affected orders so the new entry appears.
    setHistoryByOrder((prev) => {
      const next = { ...prev };
      for (const id of sentOrderIds) {
        delete next[id];
        if (expandedOrders.has(id)) {
          // Trigger refetch immediately for currently-open histories.
          void fetchHistory(id);
        }
      }
      return next;
    });
    clearSelection();
  };

  if (!authed) {
    return (
      <div style={loginStyles.page}>
        <form onSubmit={handleLogin} style={loginStyles.card}>
          <h1 style={loginStyles.title}>🔒 Admin Access</h1>
          <p style={loginStyles.subtitle}>Restricted area</p>
          <input
            type="password"
            value={pwd}
            onChange={(e) => setPwd(e.target.value)}
            placeholder="Enter password"
            style={loginStyles.input}
            autoFocus
          />
          {loginError && <div style={loginStyles.error}>{loginError}</div>}
          <button type="submit" style={loginStyles.button}>
            Enter →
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

  const needsPostLink = (o: Order) => (o.peakerrStatus ?? "").toLowerCase().includes("post link required");

  let filtered: Order[];
  if (filter === "all") {
    filtered = baseFiltered;
  } else if (filter === "needs_post_link") {
    filtered = baseFiltered.filter(needsPostLink);
  } else {
    filtered = baseFiltered.filter((o) => o.status === filter);
  }
  if (filter === "awaiting_payment" && hideAbandoned) {
    filtered = filtered.filter((o) => !isAbandoned(o));
  }

  // Counts reflect the search-filtered set so a search narrows the badges
  // too — easier to spot "all 3 of Bob's orders are completed" at a glance.
  const counts = {
    needs_post_link: baseFiltered.filter(needsPostLink).length,
    awaiting_payment: baseFiltered.filter((o) => o.status === "awaiting_payment").length,
    pending: baseFiltered.filter((o) => o.status === "pending").length,
    submitted: baseFiltered.filter((o) => o.status === "submitted").length,
    in_progress: baseFiltered.filter((o) => o.status === "in_progress").length,
    completed: baseFiltered.filter((o) => o.status === "completed").length,
    partial: baseFiltered.filter((o) => o.status === "partial").length,
    cancelled: baseFiltered.filter((o) => o.status === "cancelled").length,
  };

  return (
    <div style={s.page}>
      {selectedIds.size > 0 && (
        <div style={s.selectionBar}>
          <span style={s.selectionCount}>
            {selectedIds.size} order{selectedIds.size > 1 ? "s" : ""} selected
          </span>
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={openModalForSelection} style={s.bulkSendBtn}>
              ✉️ Send Email
            </button>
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
              Clear selection
            </button>
          </div>
        </div>
      )}

      <div style={{ position: "sticky", top: 0, zIndex: 100, background: "#12111a", borderBottom: "1px solid rgba(255,255,255,0.08)", display: "flex", alignItems: "stretch", padding: "0 20px", gap: 0 }}>
        <span style={{ fontWeight: 900, color: "#EC4899", fontSize: 13, alignSelf: "center", marginRight: 20, letterSpacing: "-0.3px" }}>Follow-me</span>
        <a href="/admin" style={{ padding: "13px 18px", color: "#fff", fontWeight: 700, fontSize: 13, textDecoration: "none", borderBottom: "2px solid #EC4899", background: "rgba(236,72,153,0.07)", display: "flex", alignItems: "center", gap: 6 }}>📋 Orders</a>
        <a href="/stats" style={{ padding: "13px 18px", color: "rgba(255,255,255,0.55)", fontWeight: 600, fontSize: 13, textDecoration: "none", borderBottom: "2px solid transparent", display: "flex", alignItems: "center", gap: 6 }}>📊 Stats</a>
        <div style={{ flex: 1 }} />
        <button onClick={load} style={{ background: "none", border: "none", color: "rgba(255,255,255,0.5)", cursor: "pointer", fontSize: 16, padding: "0 10px", alignSelf: "center" }} title="Refresh">↻</button>
        <button
          onClick={() => { setTestEmailOpen(true); setTestEmailStatus("idle"); setTestEmailError(""); setTestEmailTo(""); }}
          style={{ background: "rgba(139,92,246,0.12)", border: "1px solid rgba(139,92,246,0.3)", color: "rgba(139,92,246,0.9)", borderRadius: 8, padding: "6px 14px", cursor: "pointer", fontSize: 12, fontWeight: 600, alignSelf: "center", marginLeft: 8 }}
          title="Send a test email to verify configuration"
        >🧪 Test Email</button>
        <button onClick={handleLogout} style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.6)", borderRadius: 8, padding: "6px 14px", cursor: "pointer", fontSize: 12, fontWeight: 600, alignSelf: "center", marginLeft: 8 }}>Logout</button>
      </div>

      <div style={s.header}>
        <h1 style={s.title}>Orders</h1>
      </div>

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
          ↻ Refresh
        </button>
        <span style={{ color: "rgba(255,255,255,0.3)", fontSize: 12 }}>· alerta saldo baixo &lt; $10</span>
      </div>

      {/* Service chain configuration boxes */}
      {[
        { kind: "followers" as const, label: "Followers Chain", emoji: "👥", color: "139,92,246", chain: followersChain, input: followersChainInput, setInput: setFollowersChainInput, status: followersChainStatus, error: followersChainError },
        { kind: "likes" as const,     label: "Likes Chain",     emoji: "❤️",  color: "239,68,68",  chain: likesChain,     input: likesChainInput,     setInput: setLikesChainInput,     status: likesChainStatus,     error: likesChainError },
        { kind: "views" as const,     label: "Views Chain",     emoji: "🎬",  color: "99,102,241", chain: viewsChain,     input: viewsChainInput,     setInput: setViewsChainInput,     status: viewsChainStatus,     error: viewsChainError },
      ].map(({ kind, label, emoji, color, chain, input, setInput, status, error }) => (
        <div key={kind} style={{ margin: "0 20px 12px", padding: "12px 18px", background: `rgba(${color},0.06)`, border: `1px solid rgba(${color},0.25)`, borderRadius: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span style={{ color: "rgba(255,255,255,0.7)", fontSize: 13, fontWeight: 700, minWidth: 130 }}>{emoji} {label}</span>
            {chain.length > 0 && status !== "loading" && (
              <span style={{ fontSize: 12, color: `rgba(${color},0.9)`, background: `rgba(${color},0.1)`, border: `1px solid rgba(${color},0.25)`, borderRadius: 6, padding: "2px 8px" }}>
                [{chain.join(" → ")}]
              </span>
            )}
            {status === "loading" && <span style={{ color: "rgba(255,255,255,0.3)", fontSize: 12 }}>Loading…</span>}
            {status === "ok" && <span style={{ color: "#22c55e", fontSize: 12 }}>✓ Saved</span>}
            {error && <span style={{ color: "#f87171", fontSize: 12 }}>⚠ {error}</span>}
            <div style={{ display: "flex", gap: 6, marginLeft: "auto", alignItems: "center" }}>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="e.g. 30772, 22042, 31316"
                style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 6, padding: "4px 10px", color: "#fff", fontSize: 12, width: 200, outline: "none" }}
              />
              <button
                onClick={() => void saveServiceChain(kind)}
                disabled={status === "saving" || status === "loading"}
                style={{ background: `rgba(${color},0.18)`, border: `1px solid rgba(${color},0.4)`, color: `rgba(${color},1)`, borderRadius: 6, padding: "4px 12px", cursor: "pointer", fontSize: 12, fontWeight: 600, opacity: (status === "saving" || status === "loading") ? 0.5 : 1 }}
              >
                {status === "saving" ? "…" : "Save"}
              </button>
              <button
                onClick={() => void fetchServiceChain(kind)}
                disabled={status === "loading"}
                style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)", color: "rgba(255,255,255,0.5)", borderRadius: 6, padding: "4px 10px", cursor: "pointer", fontSize: 12, opacity: status === "loading" ? 0.5 : 1 }}
              >
                ↻
              </button>
            </div>
          </div>
        </div>
      ))}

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
        {counts.needs_post_link > 0 && (
          <button
            style={{
              ...s.filterBtn,
              ...(filter === "needs_post_link"
                ? { background: "rgba(249,115,22,0.18)", color: "#fb923c", borderColor: "rgba(249,115,22,0.5)" }
                : { color: "#fb923c", borderColor: "rgba(249,115,22,0.4)" }),
            }}
            onClick={() => setFilter("needs_post_link")}
            title="Likes/Views without post link — set post link in admin then retry"
          >
            🔗 Missing Post Link ({counts.needs_post_link})
          </button>
        )}
        <button
          style={{
            ...s.filterBtn,
            ...(filter === "awaiting_payment" ? s.filterBtnAwaitingActive : s.filterBtnAwaiting),
          }}
          onClick={() => setFilter("awaiting_payment")}
        >
          ⏳ Awaiting Payment ({counts.awaiting_payment})
        </button>
        <button
          style={{ ...s.filterBtn, ...(filter === "pending" ? s.filterBtnActive : {}) }}
          onClick={() => setFilter("pending")}
        >
          Pending ({counts.pending})
        </button>
        <button
          style={{ ...s.filterBtn, ...(filter === "submitted" ? s.filterBtnActive : {}) }}
          onClick={() => setFilter("submitted")}
        >
          Submitted ({counts.submitted})
        </button>
        <button
          style={{ ...s.filterBtn, ...(filter === "in_progress" ? { background: "rgba(99,102,241,0.15)", color: "#818cf8", borderColor: "rgba(99,102,241,0.4)" } : { color: "#818cf8" }) }}
          onClick={() => setFilter("in_progress")}
        >
          🔄 In Progress ({counts.in_progress})
        </button>
        <button
          style={{ ...s.filterBtn, ...(filter === "completed" ? s.filterBtnActive : {}) }}
          onClick={() => setFilter("completed")}
        >
          Completed ({counts.completed})
        </button>
        {counts.partial > 0 && (
          <button
            style={{ ...s.filterBtn, ...(filter === "partial" ? { background: "rgba(251,146,60,0.15)", color: "#fb923c", borderColor: "rgba(251,146,60,0.4)" } : { color: "#fb923c" }) }}
            onClick={() => setFilter("partial")}
          >
            ⚠️ Partial ({counts.partial})
          </button>
        )}
        {counts.cancelled > 0 && (
          <button
            style={{ ...s.filterBtn, ...(filter === "cancelled" ? { background: "rgba(248,113,113,0.15)", color: "#f87171", borderColor: "rgba(248,113,113,0.4)" } : { color: "#f87171" }) }}
            onClick={() => setFilter("cancelled")}
          >
            ✕ Cancelled ({counts.cancelled})
          </button>
        )}
        <button
          style={{ ...s.filterBtn, ...(filter === "all" ? s.filterBtnActive : {}) }}
          onClick={() => setFilter("all")}
        >
          All ({baseFiltered.length})
        </button>
      </div>

      {filter === "awaiting_payment" && (
        <label style={s.abandonedToggle}>
          <input
            type="checkbox"
            checked={hideAbandoned}
            onChange={(e) => setHideAbandoned(e.target.checked)}
          />
          <span>Hide abandoned (older than 48h)</span>
        </label>
      )}

      {loading && filtered.length === 0 && <p style={s.empty}>Loading...</p>}
      {!loading && filtered.length === 0 && <p style={s.empty}>No orders here.</p>}

      <div style={s.table}>
        {filtered.map((order) => {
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
              style={{
                ...s.row,
                ...(isSelected ? s.rowSelected : {}),
                ...(isPreOrder ? s.rowPreOrder : {}),
                ...(abandoned ? s.rowAbandoned : {}),
              }}
            >
              <div style={s.checkboxCol}>
                {/* Pre-orders aren't selectable — bulk email doesn't make sense
                    for customers who haven't paid yet. */}
                {!isPreOrder && (
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelect(order.id)}
                    style={s.checkbox}
                    aria-label={`Select order ${order.id}`}
                  />
                )}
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
                      <span style={s.priceTag}>· ${order.price.toFixed(2)}</span>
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
                    {cleanUsername ? (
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
                    <button
                      onClick={() => navigator.clipboard.writeText(`https://www.instagram.com/${cleanUsername || order.instagramUsername}/`)}
                      style={s.copyBtn}
                    >
                      📋 Copy
                    </button>
                  </div>
                  <div>
                    <strong>Quantity:</strong>{" "}
                    <span style={s.quantity}>{order.quantity.toLocaleString()}</span>
                    {bonusQty !== undefined && (
                      <span style={{ color: "#a78bfa", fontSize: 12, marginLeft: 5 }}>+ ({bonusQty.toLocaleString()} bonus)</span>
                    )}
                    <button
                      onClick={() => navigator.clipboard.writeText(String(order.quantity))}
                      style={s.copyBtn}
                    >
                      📋 Copy
                    </button>
                  </div>
                  <div>
                    <strong>Customer:</strong>{" "}
                    {order.customerName ? `${order.customerName} · ` : ""}
                    {order.customerEmail}
                    <button
                      onClick={() => navigator.clipboard.writeText(order.customerEmail)}
                      style={s.copyBtn}
                    >
                      📋 Copy
                    </button>
                  </div>
                  {order.niche && (
                    <div>
                      <strong>Niche:</strong> {order.niche}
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
                          <span style={{ color: "#9ca3af" }}>Product:</span>{" "}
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
                    onResendPostLinkEmail={() => void peakerrResendPostLinkEmail(order.id)}
                    onRetry={() => void peakerrRetry(order.id)}
                    onSchedule={() => void peakerrSchedule(order.id)}
                    onCancelDispatch={() => void peakerrCancelDispatch(order.id)}
                    onDispatchNow={() => void peakerrDispatchNow(order.id)}
                  />
                )}

                <button
                  onClick={() => toggleHistory(order.id)}
                  style={s.historyToggle}
                >
                  Email history{historyCount > 0 ? ` (${historyCount})` : ""}{" "}
                  {isExpanded ? "▴" : "▾"}
                </button>

                {isExpanded && (
                  <div style={s.historyBox}>
                    {history === null && <div style={s.historyEmpty}>Loading...</div>}
                    {history && history.length === 0 && (
                      <div style={s.historyEmpty}>No emails sent yet.</div>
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
                              <button
                                onClick={() => setViewingEmail(entry)}
                                style={s.viewBtn}
                              >
                                View
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <div style={s.actions}>
                <button onClick={() => openModalForOrder(order)} style={s.emailBtn}>
                  ✉️ Send Email
                </button>
                <select
                  value={order.status}
                  onChange={(e) => {
                    const next = e.target.value as Order["status"];
                    if (next === order.status) return;
                    if (next === "pending" && order.status === "awaiting_payment") {
                      markPaid(order.id);
                    } else {
                      const skip = next === "awaiting_payment" ? "?skipEmail=true" : "";
                      void fetch(`/api/orders/${order.id}${skip}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ status: next }),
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
                  <option value="needs_post_link">🔗 Missing Post Link</option>
                  <option value="awaiting_payment">⏳ Awaiting Payment</option>
                  <option value="pending">🔄 Pending</option>
                  <option value="submitted">🚀 Submitted</option>
                  <option value="in_progress">🔄 In Progress</option>
                  <option value="completed">✅ Completed</option>
                  <option value="partial">⚠️ Partial</option>
                  <option value="cancelled">✕ Cancelled</option>
                </select>
                <button
                  onClick={() => deleteOrder(order.id)}
                  style={isPreOrder ? s.deleteBtn : s.deleteBtnSecondary}
                >
                  🗑 Delete
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {modalOrders && (
        <EmailComposeModal
          orders={modalOrders}
          adminPassword={adminPassword}
          onClose={() => setModalOrders(null)}
          onSent={handleSent}
        />
      )}

      {viewingEmail && (
        <EmailViewerModal email={viewingEmail} onClose={() => setViewingEmail(null)} />
      )}

      {testEmailOpen && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={(e) => { if (e.target === e.currentTarget) setTestEmailOpen(false); }}>
          <div style={{ background: "#1a1625", border: "1px solid rgba(139,92,246,0.25)", borderRadius: 16, padding: 28, width: 360, maxWidth: "90vw" }}>
            <h3 style={{ margin: "0 0 6px", color: "#fff", fontSize: 16, fontWeight: 700 }}>🧪 Test Email</h3>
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
                    style={{ flex: 1, background: "linear-gradient(135deg,#8B5CF6,#a855f7)", border: "none", color: "#fff", borderRadius: 8, padding: "10px", cursor: "pointer", fontWeight: 700, fontSize: 13, opacity: (testEmailStatus === "sending" || !testEmailTo.trim()) ? 0.6 : 1 }}>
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
  if (diff < 0) return `${d.toLocaleTimeString()} (overdue)`;
  const mins = Math.round(diff / 60_000);
  if (mins < 2) return "in a few seconds";
  if (mins < 60) return `in ${mins} min`;
  return `in ${Math.round(mins / 60)}h`;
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
      if (diff <= 0) { setCountdown("dispatching..."); return; }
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
          📦 Batches:&nbsp;
          <strong style={{ color: "#a5b4fc" }}>{chunksDone}</strong>/{totalChunks}
          {chunksRemaining > 0 && (
            <span style={{ color: "rgba(255,255,255,0.3)" }}>&nbsp;({chunksRemaining} left)</span>
          )}
        </span>
        {isWaiting && countdown && (
          <span style={{ color: "#fbbf24", fontWeight: 600 }}>⏱ next in {countdown}</span>
        )}
        {!isWaiting && chunksRemaining > 0 && (
          <span style={{ color: "#60a5fa" }}>dispatching…</span>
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
        {dispatchedQty.toLocaleString()} / {planTotal.toLocaleString()} followers queued
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────────

function PeakerrOrderSection({
  order,
  actionState,
  onResendPostLinkEmail,
  onRetry,
  onSchedule,
  onCancelDispatch,
  onDispatchNow,
}: {
  order: Order;
  actionState: "idle" | "loading" | "ok" | "error";
  onResendPostLinkEmail: () => void;
  onRetry: () => void;
  onSchedule: () => void;
  onCancelDispatch: () => void;
  onDispatchNow: () => void;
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

      {/* Detail row — only shown once dispatched */}
      {hasOrder && (
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", color: "rgba(255,255,255,0.45)", marginBottom: 6 }}>
          {order.peakerrServiceId && (
            <span>Serviço: <strong style={{ color: "#c4b5fd" }}>{order.peakerrServiceId}</strong></span>
          )}
          {order.peakerrStatus && (
            <span>Estado: <strong style={{ color: peakerrStatusColor(order.peakerrStatus) }}>{order.peakerrStatus}</strong></span>
          )}
          {order.peakerrCharge !== undefined && (
            <span>Custo Peakerr: <strong style={{ color: "#fbbf24" }}>${order.peakerrCharge.toFixed(4)}</strong></span>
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
            title="Resend the post link request email to the customer"
          >
            {loading ? "…" : "📧 Resend post link email"}
          </button>
        )}
        {/* Dispatched → offer retry with fallback */}
        {(hasOrder || isFailed) && (
          <button
            onClick={onRetry}
            disabled={loading}
            style={{ background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.3)", color: "#f87171", borderRadius: 6, padding: "4px 12px", cursor: loading ? "not-allowed" : "pointer", fontSize: 11, fontWeight: 600, opacity: loading ? 0.6 : 1 }}
          >
            {loading ? "…" : "🔄 Retry (fallback)"}
          </button>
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
              To {email.customerEmail} · {new Date(email.sentAt).toLocaleString()} · {email.source}
              {email.status === "failed" ? ` · failed${email.errorMessage ? `: ${email.errorMessage}` : ""}` : ""}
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
  rowMain: { flex: 1, minWidth: 280 },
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
