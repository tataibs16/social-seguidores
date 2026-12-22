import { useEffect, useState } from "react";
import { Link, useRoute } from "wouter";
import { track } from "../lib/tracking";
import { usePageTracking } from "../hooks/use-page-tracking";
import { appendUtmsToUrl, appendUtmsToPath } from "../lib/utm-storage";

/**
 * If the user pastes a full Instagram URL, extract just the username.
 * e.g. "https://www.instagram.com/johndoe?igsh=abc" → "johndoe"
 * Strips leading @ otherwise.
 */
function sanitizeHandle(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/instagram\.com\/([^/?#\s]+)/i);
  if (match) return match[1] ?? trimmed;
  return trimmed.replace(/^@+/, "");
}

// URL slug → quantity. The slug LOCKS the quantity; client cannot change it.
const QUANTITY_CONFIGS: Record<string, number> = {
  "2k": 2000,
  "6k": 6000,
  "10k": 10000,
  "20k": 20000,
  "40k": 40000,
  "100k": 100000,
  "200k": 200000,
  "400k": 400000,
  "1M": 1000000,
};

// Upsell catalog. Prices and links match the source-of-truth `plans` array
// in App.tsx (which we are explicitly NOT modifying). If you change one,
// change both.
interface UpsellPlan {
  slug: string;
  total: number;
  price: number;
  oldPrice: number;
  hot?: boolean;
  checkoutLink: string;
}

const UPSELL_PLANS: UpsellPlan[] = [
  { slug: "2k",   total: 2000,   price: 7.90,   oldPrice: 15.90,  checkoutLink: "https://go.centerpag.com/PPU38CQB5DL" },
  { slug: "6k",   total: 6000,   price: 14.90,  oldPrice: 29.90,  checkoutLink: "https://go.centerpag.com/PPU38CQB5DP" },
  { slug: "10k",  total: 10000,  price: 19.90,  oldPrice: 39.90,  checkoutLink: "https://go.centerpag.com/PPU38CQB5DQ" },
  { slug: "20k",  total: 20000,  price: 34.90,  oldPrice: 69.90,  checkoutLink: "https://go.centerpag.com/PPU38CQB5DR" },
  { slug: "40k",  total: 40000,  price: 59.90,  oldPrice: 119.90, hot: true, checkoutLink: "https://go.centerpag.com/PPU38CQB383" },
  { slug: "100k", total: 100000, price: 99.90,  oldPrice: 199.90, checkoutLink: "https://go.centerpag.com/PPU38CQB5DS" },
  { slug: "200k", total: 200000, price: 149.90, oldPrice: 299.90, checkoutLink: "https://go.centerpag.com/PPU38CQB5DT" },
  { slug: "400k", total: 400000, price: 249.90, oldPrice: 499.90, checkoutLink: "https://go.centerpag.com/PPU38CQB5DU" },
  { slug: "1M",   total: 1000000, price: 499.90, oldPrice: 999.90, checkoutLink: "https://go.centerpag.com/PPU38CQC361" },
];

function pickUpsells(currentTotal: number): UpsellPlan[] {
  const larger = UPSELL_PLANS.filter((p) => p.total > currentTotal);
  // Up to 3 immediately-larger plans, with the 40k 🔥 always preferred if eligible.
  const base = larger.slice(0, 3);
  const has40k = base.some((p) => p.slug === "40k");
  const flagged = UPSELL_PLANS.find((p) => p.slug === "40k" && p.total > currentTotal);
  if (!has40k && flagged && base.length === 3) {
    base[base.length - 1] = flagged;
  }
  return base;
}

const STORAGE_KEY_PREFIX = "vh_order_done_";
// Must match server-side DEDUP_WINDOW_MS in orders-store.ts
const STORAGE_TTL_MS = 60 * 60 * 1000; // 60 minutes

interface SavedOrder {
  instagramUsername: string;
  ts: number;
}

function readSavedOrder(slug: string): SavedOrder | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PREFIX + slug);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedOrder;
    if (!parsed?.instagramUsername || typeof parsed.ts !== "number") return null;
    // Expire stale entries so the browser doesn't get permanently stuck in "done"
    if (Date.now() - parsed.ts > STORAGE_TTL_MS) {
      localStorage.removeItem(STORAGE_KEY_PREFIX + slug);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeSavedOrder(slug: string, instagramUsername: string) {
  try {
    const payload: SavedOrder = { instagramUsername, ts: Date.now() };
    localStorage.setItem(STORAGE_KEY_PREFIX + slug, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

export default function OrderForm() {
  usePageTracking();
  const [, params] = useRoute("/order/:slug");
  const slug = params?.slug ?? "";
  const quantity = QUANTITY_CONFIGS[slug];

  useEffect(() => {
    track("order_form_viewed", { slug, quantity: quantity ?? null });
  }, [slug, quantity]);

  const saved = slug ? readSavedOrder(slug) : null;

  const [step, setStep] = useState<"form" | "done">(saved ? "done" : "form");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [duplicateError, setDuplicateError] = useState<DuplicateOrderInfo | null>(null);

  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [instagramUsername, setInstagramUsername] = useState(saved?.instagramUsername ?? "");

  if (!quantity) {
    return (
      <div style={styles.page}>
        <div style={styles.card}>
          <h1 style={styles.title}>Page not found</h1>
          <p style={styles.subtitle}>
            This delivery page doesn't exist.
            <br />
            If you just made a purchase, contact support and we'll help you out.
          </p>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setDuplicateError(null);

    if (!customerName || !customerEmail || !instagramUsername) {
      setError("Please fill all required fields");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planName: `${quantity.toLocaleString()} followers`,
          planSlug: slug,
          customerName,
          customerEmail,
          instagramUsername,
          quantity,
        }),
      });

      if (res.status === 409) {
        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
          duplicate?: boolean;
          existingOrder?: ExistingOrderPayload;
        };

        // NEW shape: cross-source customer+plan duplicate. Show friendly card.
        if (body?.error === "duplicate_order" && body.existingOrder) {
          track("duplicate_order_blocked", {
            email: blurEmail(customerEmail),
            plan_slug: slug,
            existing_order_status: body.existingOrder.status,
            source: "order_form",
          });
          setDuplicateError({
            existingOrder: body.existingOrder,
            planLabel: `${quantity.toLocaleString()} followers`,
          });
          return;
        }

        // LEGACY shape: same @ + same quantity in last 60min — treat as success
        // (the customer is just refreshing their post-payment form).
        if (body?.duplicate) {
          track("order_form_submitted", { slug, quantity, duplicate: true });
          writeSavedOrder(slug, instagramUsername);
          setStep("done");
          return;
        }
        throw new Error("Submission failed");
      }

      if (!res.ok) throw new Error("Submission failed");

      track("order_form_submitted", { slug, quantity, duplicate: false });
      writeSavedOrder(slug, instagramUsername);
      setStep("done");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Something went wrong, please try again";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  if (step === "done") {
    return <DoneScreen quantity={quantity} instagramUsername={instagramUsername} slug={slug} />;
  }

  if (duplicateError) {
    return <DuplicateOrderScreen info={duplicateError} />;
  }

  return (
    <div style={styles.page}>
      <div style={styles.card}>
        <div style={styles.planBadge}>{quantity.toLocaleString()} followers</div>

        <h1 style={styles.title}>Last step 🚀</h1>
        <p style={styles.subtitle}>
          Tell us where to deliver your followers.
          <br />
          We start processing immediately.
        </p>

        <form onSubmit={handleSubmit} style={styles.form}>
          <div style={styles.field}>
            <label style={styles.label}>Your name*</label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              style={styles.input}
              required
            />
          </div>

          <div style={styles.field}>
            <label style={styles.label}>Your email*</label>
            <input
              type="email"
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
              style={styles.input}
              placeholder="you@email.com"
              required
            />
          </div>

          <div style={styles.field}>
            <label style={styles.label}>Instagram username*</label>
            <input
              type="text"
              value={instagramUsername}
              onChange={(e) => setInstagramUsername(sanitizeHandle(e.target.value))}
              style={styles.input}
              placeholder="@yourusername"
              required
            />
            <small style={styles.hint}>Make sure your account is public</small>
          </div>

          {error && <div style={styles.error}>{error}</div>}

          <button type="submit" disabled={loading} style={styles.button}>
            {loading ? "Processing..." : "Confirm and start delivery →"}
          </button>
        </form>
      </div>
    </div>
  );
}

interface ExistingOrderPayload {
  id: string;
  status: "awaiting_payment" | "pending" | "submitted" | "completed";
  planName: string;
  createdAt: string;
}

interface DuplicateOrderInfo {
  existingOrder: ExistingOrderPayload;
  planLabel: string;
}

function blurEmail(email: string): string {
  const trimmed = email.trim();
  const atIdx = trimmed.indexOf("@");
  if (atIdx <= 0) return "***";
  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx + 1);
  const visible = local.slice(0, Math.min(3, local.length));
  return `${visible}***@${domain}`;
}

function formatStatus(status: string): string {
  const map: Record<string, string> = {
    awaiting_payment: "awaiting payment",
    pending: "pending processing",
    submitted: "in production",
    completed: "completed",
  };
  return map[status] ?? status;
}

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const date = d.toLocaleDateString(undefined, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  const time = d.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${date}, ${time}`;
}

function DuplicateOrderScreen({ info }: { info: DuplicateOrderInfo }) {
  const { existingOrder, planLabel } = info;
  const statusLabel = formatStatus(existingOrder.status);
  return (
    <div style={styles.page}>
      <div style={{ ...styles.card, maxWidth: 520 }}>
        <div style={duplicateStyles.iconBubble}>⚠️</div>
        <h1 style={styles.title}>Order already exists</h1>
        <p style={{ ...styles.subtitle, marginBottom: 20 }}>
          You already have an active order for this plan
          {planLabel ? ` (${planLabel})` : ""}.
        </p>

        <div style={duplicateStyles.detailsBox}>
          <div style={duplicateStyles.detailRow}>
            <span style={duplicateStyles.detailLabel}>Current status</span>
            <span style={duplicateStyles.detailValue}>{statusLabel}</span>
          </div>
          <div style={duplicateStyles.detailRow}>
            <span style={duplicateStyles.detailLabel}>Submitted</span>
            <span style={duplicateStyles.detailValue}>
              {formatTimestamp(existingOrder.createdAt)}
            </span>
          </div>
        </div>

        <p style={duplicateStyles.helpText}>
          Please wait for delivery before placing another order. If you believe
          this is a mistake, contact us at{" "}
          <a
            href="mailto:support@iastalker.com"
            style={duplicateStyles.supportLink}
          >
            support@iastalker.com
          </a>
          .
        </p>

        <div style={upsellStyles.backRow}>
          <Link href={appendUtmsToPath("/")} style={upsellStyles.backBtn}>
            ← Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}

const duplicateStyles: Record<string, React.CSSProperties> = {
  iconBubble: {
    width: 64,
    height: 64,
    borderRadius: "50%",
    background: "#FEF3C7",
    color: "#92400E",
    fontSize: 32,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    margin: "0 auto 20px",
  },
  detailsBox: {
    background: "#FAF5FF",
    borderLeft: "4px solid #8B5CF6",
    padding: "14px 16px",
    borderRadius: 4,
    marginBottom: 20,
    display: "flex",
    flexDirection: "column",
    gap: 8,
  },
  detailRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: 12,
    fontSize: 14,
  },
  detailLabel: {
    color: "#666",
    fontWeight: 600,
  },
  detailValue: {
    color: "#1F1B2E",
    fontWeight: 700,
    textAlign: "right",
  },
  helpText: {
    color: "#444",
    fontSize: 14,
    lineHeight: 1.6,
    textAlign: "center",
    margin: "0 0 8px",
  },
  supportLink: {
    color: "#8B5CF6",
    textDecoration: "none",
    fontWeight: 700,
  },
};

// "Thank you" screen split into its own component so we can mount the
// upsell tracking effect cleanly. Shows up to 3 cards strictly larger than
// the plan the user just bought.
function DoneScreen({
  quantity,
  instagramUsername,
  slug,
}: {
  quantity: number;
  instagramUsername: string;
  slug: string;
}) {
  const upsells = pickUpsells(quantity);
  const handle = instagramUsername.replace(/^@+/, "");

  useEffect(() => {
    track("upsell_post_order_viewed", {
      slug,
      quantity,
      upsell_count: upsells.length,
    });
    // viewed once per mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUpsellClick = (plan: UpsellPlan) => {
    track("upsell_post_order_clicked", {
      from_slug: slug,
      to_slug: plan.slug,
      to_total: plan.total,
      to_price: plan.price,
    });
    const rawUrl = appendUtmsToUrl(plan.checkoutLink);
    const urlObj = new URL(rawUrl);
    urlObj.searchParams.set("template", "9");
    window.open(urlObj.toString(), "_blank", "noopener,noreferrer");
  };

  return (
    <div style={styles.page}>
      <div style={{ ...styles.card, maxWidth: 720 }}>
        <div style={styles.checkIcon}>✓</div>
        <h1 style={styles.title}>Order received!</h1>
        <p style={styles.subtitle}>
          <strong>{quantity.toLocaleString()} followers</strong> will start arriving on{" "}
          <strong>@{handle}</strong> within 24 hours.
        </p>

        <div style={styles.infoBox}>
          <strong>Important:</strong>
          <ul style={styles.list}>
            <li>Keep your Instagram account <strong>public</strong></li>
            <li>Don't switch to private during delivery</li>
            <li>You'll get a confirmation email shortly</li>
          </ul>
        </div>

        {upsells.length > 0 && (
          <div style={upsellStyles.section}>
            <div style={upsellStyles.heading}>🚀 Want to grow even faster?</div>
            <div style={upsellStyles.subheading}>
              Get <strong>50% OFF</strong> on your next order — limited time
            </div>

            <div style={upsellStyles.grid}>
              {upsells.map((plan) => (
                <div
                  key={plan.slug}
                  style={{
                    ...upsellStyles.card,
                    ...(plan.hot ? upsellStyles.cardHot : {}),
                  }}
                >
                  {plan.hot && <div style={upsellStyles.hotBadge}>🔥 BEST DEAL</div>}
                  <div style={upsellStyles.qtyLine}>
                    {plan.total.toLocaleString()}
                  </div>
                  <div style={upsellStyles.qtyLabel}>Followers</div>
                  <div style={upsellStyles.priceRow}>
                    <span style={upsellStyles.price}>${plan.price.toFixed(2)}</span>
                    <span style={upsellStyles.oldPrice}>${plan.oldPrice.toFixed(2)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleUpsellClick(plan)}
                    style={{
                      ...upsellStyles.cta,
                      ...(plan.hot ? upsellStyles.ctaHot : {}),
                    }}
                  >
                    Get this →
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={upsellStyles.backRow}>
          <Link href={appendUtmsToPath("/")} style={upsellStyles.backBtn}>
            ← Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}

const upsellStyles: Record<string, React.CSSProperties> = {
  section: {
    marginTop: 28,
    paddingTop: 24,
    borderTop: "1px solid #F3E8FF",
  },
  heading: {
    fontSize: 18,
    fontWeight: 800,
    color: "#1F1B2E",
    textAlign: "center",
    marginBottom: 4,
  },
  subheading: {
    fontSize: 14,
    color: "#666",
    textAlign: "center",
    marginBottom: 20,
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
    gap: 12,
  },
  card: {
    background: "#FAF5FF",
    border: "2px solid #E9D5FF",
    borderRadius: 12,
    padding: "18px 14px",
    textAlign: "center",
    display: "flex",
    flexDirection: "column",
    gap: 6,
    position: "relative",
  },
  cardHot: {
    background: "linear-gradient(180deg, #FFF7ED 0%, #FAF5FF 100%)",
    border: "2px solid #F97316",
    boxShadow: "0 8px 24px rgba(249,115,22,0.2)",
  },
  hotBadge: {
    position: "absolute",
    top: -10,
    left: "50%",
    transform: "translateX(-50%)",
    background: "linear-gradient(135deg, #F97316, #EC4899)",
    color: "#fff",
    fontSize: 10,
    fontWeight: 800,
    letterSpacing: 0.5,
    padding: "3px 10px",
    borderRadius: 999,
    whiteSpace: "nowrap",
  },
  qtyLine: {
    fontSize: 22,
    fontWeight: 800,
    color: "#1F1B2E",
    fontFamily: "'Courier New', monospace",
    marginTop: 4,
  },
  qtyLabel: {
    fontSize: 12,
    color: "#888",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    fontWeight: 600,
  },
  priceRow: {
    display: "flex",
    alignItems: "baseline",
    justifyContent: "center",
    gap: 8,
    marginTop: 8,
  },
  price: {
    fontSize: 20,
    fontWeight: 800,
    color: "#1F1B2E",
  },
  oldPrice: {
    fontSize: 13,
    color: "#999",
    textDecoration: "line-through",
  },
  cta: {
    background: "linear-gradient(135deg, #8B5CF6, #EC4899)",
    color: "#fff",
    border: "none",
    padding: "10px 14px",
    borderRadius: 8,
    fontSize: 13,
    fontWeight: 700,
    cursor: "pointer",
    marginTop: 10,
  },
  ctaHot: {
    background: "linear-gradient(135deg, #F97316, #EC4899)",
  },
  backRow: {
    display: "flex",
    justifyContent: "center",
    marginTop: 24,
  },
  backBtn: {
    color: "#8B5CF6",
    textDecoration: "none",
    fontSize: 14,
    fontWeight: 600,
    padding: "8px 16px",
    border: "1px solid #E9D5FF",
    borderRadius: 8,
    background: "#fff",
  },
};

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: "radial-gradient(ellipse at top, #2D1B4E 0%, #0F0820 60%)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "24px",
    fontFamily: "-apple-system, BlinkMacSystemFont, sans-serif",
  },
  card: {
    background: "#fff",
    borderRadius: 16,
    padding: "40px 32px",
    maxWidth: 480,
    width: "100%",
    boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
    display: "flex",
    flexDirection: "column",
  },
  planBadge: {
    background: "linear-gradient(135deg, #8B5CF6, #EC4899)",
    color: "#fff",
    fontSize: 12,
    fontWeight: 800,
    letterSpacing: "0.08em",
    textTransform: "uppercase",
    padding: "6px 14px",
    borderRadius: 999,
    display: "inline-block",
    marginBottom: 16,
    alignSelf: "flex-start",
  },
  checkIcon: {
    width: 72,
    height: 72,
    borderRadius: "50%",
    background: "linear-gradient(135deg, #8B5CF6, #EC4899)",
    color: "#fff",
    fontSize: 40,
    fontWeight: 800,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    margin: "0 auto 24px",
  },
  title: {
    fontSize: 28,
    fontWeight: 800,
    color: "#1F1B2E",
    margin: "0 0 8px",
    textAlign: "center",
  },
  subtitle: {
    color: "#666",
    fontSize: 15,
    lineHeight: 1.5,
    margin: "0 0 28px",
    textAlign: "center",
  },
  form: {
    display: "flex",
    flexDirection: "column",
    gap: 18,
  },
  field: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: 700,
    color: "#1F1B2E",
  },
  input: {
    padding: "12px 14px",
    fontSize: 15,
    border: "2px solid #E5E0F0",
    borderRadius: 8,
    fontFamily: "inherit",
    outline: "none",
    transition: "border-color 150ms ease",
    background: "#fff",
    color: "#1F1B2E",
  },
  hint: {
    fontSize: 12,
    color: "#888",
  },
  button: {
    background: "linear-gradient(135deg, #8B5CF6, #EC4899)",
    color: "#fff",
    fontSize: 16,
    fontWeight: 700,
    padding: "16px 24px",
    border: "none",
    borderRadius: 8,
    cursor: "pointer",
    marginTop: 8,
  },
  error: {
    background: "#FEE2E2",
    color: "#991B1B",
    padding: 12,
    borderRadius: 6,
    fontSize: 13,
    fontWeight: 500,
  },
  infoBox: {
    background: "#FAF5FF",
    borderLeft: "4px solid #8B5CF6",
    padding: 16,
    borderRadius: 4,
    marginTop: 24,
    fontSize: 14,
    color: "#1F1B2E",
  },
  list: {
    margin: "8px 0 0",
    paddingLeft: 20,
    lineHeight: 1.6,
  },
  smallText: {
    color: "#888",
    fontSize: 13,
    textAlign: "center",
    marginTop: 24,
  },
};
