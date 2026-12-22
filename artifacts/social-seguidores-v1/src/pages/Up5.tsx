import { useEffect, useRef, useState } from "react";
import { track } from "../lib/tracking";
import { usePageTracking } from "../hooks/use-page-tracking";
import { appendUtmsToPath } from "../lib/utm-storage";
import likesHero from "../assets/likes-hero.png";

const NO_PATH = "/up6";

/* ─── Plan definitions ─────────────────────────────────────────────── */
const PLANS = [
  {
    id: "likes-6k",
    label: "KNOWN",
    qty: 6000,
    qtyLabel: "6,000",
    bonus: 500,
    originalPrice: 55.80,
    price: 27.90,
    checkoutCode: "PPU38CQC8RF",
    planName: "Known — 6,000 Likes",
    priceNum: 27.90,
    popular: false,
    coupons: 12,
    minutesAgo: 4,
  },
  {
    id: "likes-10k",
    label: "SMALL INFLUENCER",
    qty: 10000,
    qtyLabel: "10,000",
    bonus: 1000,
    originalPrice: 75.80,
    price: 37.90,
    checkoutCode: "PPU38CQC8RH",
    planName: "Small Influencer — 10,000 Likes",
    priceNum: 37.90,
    popular: true,
    coupons: 5,
    minutesAgo: 2,
  },
  {
    id: "likes-40k",
    label: "LOCAL CELEBRITY",
    qty: 40000,
    qtyLabel: "40,000",
    bonus: 4000,
    originalPrice: 235.80,
    price: 117.90,
    checkoutCode: "PPU38CQC8RI",
    planName: "Local Celebrity — 40,000 Likes",
    priceNum: 117.90,
    popular: false,
    coupons: 8,
    minutesAgo: 7,
  },
  {
    id: "likes-100k",
    label: "DIGITAL INFLUENCER",
    qty: 100000,
    qtyLabel: "100,000",
    bonus: 10000,
    originalPrice: 595.80,
    price: 297.90,
    checkoutCode: "PPU38CQC8RD",
    planName: "Digital Influencer — 100,000 Likes",
    priceNum: 297.90,
    popular: false,
    coupons: 3,
    minutesAgo: 11,
  },
];

const BULLETS = [
  "100% real accounts",
  "Instant delivery",
  "No password required",
  "100% safe & secure",
];

const ACTIVITY_FEED = [
  { name: "Sophia", city: "Los Angeles" },
  { name: "Marcus", city: "New York" },
  { name: "Elena", city: "Milan" },
  { name: "Diego", city: "Miami" },
  { name: "Yuki", city: "Tokyo" },
  { name: "Priya", city: "London" },
  { name: "Luca", city: "Rome" },
  { name: "Amara", city: "Paris" },
  { name: "Tyler", city: "Chicago" },
  { name: "Mia", city: "Sydney" },
];

/* ─── Component ────────────────────────────────────────────────────── */
export default function Up5() {
  usePageTracking();
  const [feedIdx, setFeedIdx] = useState(0);
  const [feedVisible, setFeedVisible] = useState(true);
  const [selectedPlan, setSelectedPlan] = useState<(typeof PLANS)[0] | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [postLink, setPostLink] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [activePlans, setActivePlans] = useState(PLANS);
  const postLinkRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => { track("up5_viewed"); }, []);

  useEffect(() => {
    async function applyCentralOffers() {
      try {
        const purchasedPlan = localStorage.getItem("vy_purchased_plan");
        const [routingResponse, offersResponse] = await Promise.all([
          fetch("/api/plan-config?frontType=normal"),
          fetch("/api/plan-config?frontType=likes"),
        ]);
        const routingData = routingResponse.ok
          ? await routingResponse.json() as { plans: Array<{ name: string; up5Plans?: string[] }> }
          : null;
        const offersData = offersResponse.ok
          ? await offersResponse.json() as { plans: Array<{ slug: string; name: string; total: string; bonus: string; oldPrice: string; price: string; checkoutLink: string; hidden: boolean; isPopular: boolean }> }
          : null;
        const offersBySlug = new Map(offersData?.plans.map((plan) => [plan.slug, plan]));
        let nextPlans = PLANS.map((plan) => {
          const config = offersBySlug.get(plan.id);
          if (!config) return plan;
          const price = Number(config.price.replace(/[^0-9.]/g, "")) || plan.price;
          return {
            ...plan,
            label: config.name.toUpperCase(),
            qty: Number(config.total.replace(/[^0-9]/g, "")) || plan.qty,
            qtyLabel: config.total || plan.qtyLabel,
            bonus: Number(config.bonus.replace(/[^0-9]/g, "")) || plan.bonus,
            originalPrice: Number(config.oldPrice.replace(/[^0-9.]/g, "")) || plan.originalPrice,
            price,
            priceNum: price,
            checkoutCode: config.checkoutLink.split("/").filter(Boolean).pop() || plan.checkoutCode,
            planName: `${config.name} — ${config.total} Likes`,
            popular: config.isPopular,
          };
        }).filter((plan) => !offersBySlug.get(plan.id)?.hidden);
        if (nextPlans.length === 0) nextPlans = PLANS;
        const purchasedConfig = routingData?.plans.find((plan) => plan.name.toLowerCase() === purchasedPlan);
        const allowed = purchasedConfig?.up5Plans ?? [];
        if (allowed.length > 0) nextPlans = nextPlans.filter((plan) => allowed.includes(plan.id));
        if (nextPlans.length > 0) setActivePlans(nextPlans);
      } catch { /* keep defaults */ }
    }
    void applyCentralOffers();
  }, []);
  useEffect(() => {
    const iv = setInterval(() => {
      setFeedVisible(false);
      setTimeout(() => { setFeedIdx((i) => (i + 1) % ACTIVITY_FEED.length); setFeedVisible(true); }, 350);
    }, 4000);
    return () => clearInterval(iv);
  }, []);

  // Lock body scroll when modal is open
  useEffect(() => {
    if (showModal) {
      document.body.style.overflow = "hidden";
      setTimeout(() => postLinkRef.current?.focus(), 300);
    } else {
      document.body.style.overflow = "";
    }
    return () => { document.body.style.overflow = ""; };
  }, [showModal]);

  const activity = ACTIVITY_FEED[feedIdx];

  const openModal = (plan: (typeof PLANS)[0]) => {
    setSelectedPlan(plan);
    setError("");
    setShowModal(true);
    track("up5_plan_selected", { plan: plan.id });
  };

  const closeModal = () => {
    setShowModal(false);
    setError("");
  };

  const handleSubmit = async () => {
    if (!selectedPlan) return;
    const link = postLink.trim();
    const em = email.trim().toLowerCase();
    if (!link.startsWith("https://www.instagram.com/") && !link.startsWith("https://instagram.com/")) {
      setError("Enter a valid Instagram post link (https://www.instagram.com/p/...)");
      return;
    }
    if (!em.includes("@")) {
      setError("Enter the email you used for your order.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/upsell-post-preorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: em,
          postLink: link,
          planSlug: selectedPlan.id,
        }),
      });
      const data = await res.json() as { ok?: boolean; orderId?: string; redirectUrl?: string; error?: string };
      if (!data.ok || !data.orderId || !data.redirectUrl) {
        setError(data.error ?? "Something went wrong. Please try again.");
        setSubmitting(false);
        return;
      }
      track("up5_checkout_started", { plan: selectedPlan.id });
      const url = new URL(data.redirectUrl);
      url.searchParams.set("template", "9");
      const utmString = localStorage.getItem("vy_utm");
      if (utmString) {
        try {
          const utms = JSON.parse(utmString) as Record<string, string>;
          for (const [k, v] of Object.entries(utms)) {
            if (!url.searchParams.has(k)) url.searchParams.set(k, v);
          }
        } catch { /* ignore */ }
      }
      window.location.href = url.toString();
    } catch {
      setError("Network error. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <>
      <style>{`
        @keyframes up5SlideUp { from{transform:translateY(100%)} to{transform:translateY(0)} }
        @keyframes up5FeedIn { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:translateY(0)} }
        .up5-card { transition: transform .15s, box-shadow .15s; }
        .up5-card:hover { transform: translateY(-3px); }
        .up5-btn:hover { opacity:.88; }
        .up5-btn:active { transform: scale(.97); }
      `}</style>

      <div className="flash flash-page" style={{ minHeight: "100vh", background: "#03000e", color: "#fff", fontFamily: "'Inter', sans-serif" }}>

        {/* Wait banner */}
        <div style={{ background: "#dc2626", textAlign: "center", padding: "18px 16px 14px" }}>
          <div style={{ fontSize: "clamp(15px,4vw,20px)", fontWeight: 900, color: "#fef08a", letterSpacing: .4, lineHeight: 1.25, marginBottom: 6 }}>
            WAIT! YOUR PURCHASE IS NOT COMPLETE YET...
          </div>
          <div style={{ fontSize: 13, color: "rgba(255,255,255,0.88)", fontWeight: 500 }}>
            Do not press "back", do not reload or close this page.
          </div>
        </div>

        {/* Steps */}
        <div style={{ background: "#0d0d0d", padding: "16px 14px 4px", display: "flex", gap: 8, justifyContent: "center", flexWrap: "nowrap" }}>
          <div style={{ background: "#14532d", border: "2px solid #16a34a", borderRadius: 10, padding: "10px 10px", textAlign: "center", flex: "1 1 0", minWidth: 0 }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: "#86efac", letterSpacing: .8, marginBottom: 4 }}>✓ STEP 1</div>
            <div style={{ fontSize: 11, fontWeight: 800, color: "#fff", lineHeight: 1.3 }}>YOU BOUGHT FOLLOWERS</div>
          </div>
          <div style={{ background: "rgba(220,38,38,0.12)", border: "2px solid #dc2626", borderRadius: 10, padding: "10px 10px", textAlign: "center", flex: "1 1 0", minWidth: 0 }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: "#fca5a5", letterSpacing: .8, marginBottom: 4 }}>✓ STEP 2</div>
            <div style={{ fontSize: 11, fontWeight: 800, color: "#fff", lineHeight: 1.3 }}>SHOW YOUR CONTENT IS APPRECIATED</div>
          </div>
          <div style={{ background: "transparent", border: "2px solid rgba(255,255,255,0.18)", borderRadius: 10, padding: "10px 10px", textAlign: "center", flex: "1 1 0", minWidth: 0 }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: "rgba(255,255,255,0.35)", letterSpacing: .8, marginBottom: 4 }}>✓ STEP 3</div>
            <div style={{ fontSize: 11, fontWeight: 800, color: "rgba(255,255,255,0.35)", lineHeight: 1.3 }}>PURCHASE COMPLETE</div>
          </div>
        </div>

        {/* One-time access warning */}
        <div style={{ background: "#0d0d0d", textAlign: "center", padding: "10px 16px 14px" }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: "#fff" }}>You only get access to this page once!</span>
        </div>

        <div style={{ maxWidth: 660, margin: "0 auto", padding: "32px 16px 80px" }}>

          {/* Badge */}
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 16 }}>
            <span style={{
              background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.4)",
              color: "#fca5a5", borderRadius: 20, padding: "5px 16px",
              fontSize: 12, fontWeight: 700, letterSpacing: 1,
            }}>❤️ INSTAGRAM LIKES BOOST</span>
          </div>

          {/* Headline */}
          <h1 style={{ textAlign: "center", fontSize: "clamp(26px,6vw,38px)", fontWeight: 900, lineHeight: 1.2, marginBottom: 12 }}>
            Make Your Post{" "}
            <span style={{ background: "linear-gradient(90deg,#F97316,#ef4444)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
              Go Viral
            </span>
            {" "}with Real Likes
          </h1>
          {/* Hero image */}
          <div style={{ textAlign: "center", margin: "16px 0 4px" }}>
            <img
              src={likesHero}
              alt="Instagram Likes Boost"
              style={{ width: "100%", maxWidth: 480, borderRadius: 16, display: "inline-block" }}
            />
          </div>

          <p style={{
            textAlign: "center", color: "rgba(255,255,255,0.5)", fontSize: 14,
            lineHeight: 1.7, maxWidth: 480, margin: "0 auto 24px",
          }}>
            High-engagement posts get pushed to Explore. One burst of real likes
            can multiply your organic reach overnight.
          </p>

          {/* Live activity feed */}
          <div style={{
            textAlign: "center", marginBottom: 32, padding: "10px 18px",
            background: "rgba(16,185,129,0.08)", border: "1px solid rgba(16,185,129,0.25)",
            borderRadius: 10, fontSize: 13, lineHeight: 1.6,
          }}>
            <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: "50%", background: "#10b981", boxShadow: "0 0 6px #10b981", verticalAlign: "middle", marginRight: 6 }} />
            <span style={{ opacity: feedVisible ? 1 : 0, transition: "opacity .35s" }}>
              <strong style={{ color: "#fff" }}>{activity?.name}</strong>
              <span style={{ color: "rgba(255,255,255,0.55)" }}> from {activity?.city} just boosted a post with Likes</span>
              <span style={{ color: "rgba(255,255,255,0.3)", marginLeft: 4 }}>· {((feedIdx * 7 + 3) % 9) + 1}m ago</span>
            </span>
          </div>

          {/* Plan grid */}
          <div style={{
            display: "grid",
            gridTemplateColumns: activePlans.length === 1 ? "1fr" : "1fr 1fr",
            gap: 14,
            marginBottom: 28,
            ...(activePlans.length === 1 ? { maxWidth: 420, marginLeft: "auto", marginRight: "auto" } : {}),
          }}>
            {activePlans.map((plan) => (
              <PlanCard key={plan.id} plan={plan} onSelect={openModal} />
            ))}
          </div>

          {/* No thanks */}
          <div style={{ textAlign: "center", marginTop: 8 }}>
            <a
              href={appendUtmsToPath(NO_PATH)}
              style={{ color: "rgba(255,255,255,0.25)", fontSize: 12, textDecoration: "none" }}
              onClick={() => track("up5_declined")}
            >
              No thanks, I don't want more reach →
            </a>
          </div>

          {/* Trust row */}
          <div style={{
            marginTop: 36, padding: "14px 18px",
            background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.07)",
            borderRadius: 10, textAlign: "center", fontSize: 12, color: "rgba(255,255,255,0.3)",
          }}>
            🔒 Secure checkout &nbsp;·&nbsp; 🚀 Starts within 24h &nbsp;·&nbsp; ✅ Real accounts only
          </div>

        </div>
      </div>

      {/* Modal backdrop */}
      {showModal && (
        <div
          onClick={closeModal}
          style={{
            position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)",
            zIndex: 300, backdropFilter: "blur(4px)",
          }}
        />
      )}

      {/* Bottom sheet modal */}
      {showModal && selectedPlan && (
        <div style={{
          position: "fixed", left: 0, right: 0, bottom: 0,
          zIndex: 400, animation: "up5SlideUp .3s ease",
          background: "#110e1e",
          border: "1px solid rgba(239,68,68,0.3)",
          borderBottom: "none",
          borderRadius: "20px 20px 0 0",
          padding: "24px 20px 40px",
          maxWidth: 580, margin: "0 auto",
          boxShadow: "0 -8px 48px rgba(239,68,68,0.15)",
        }}>
          {/* Handle */}
          <div style={{ width: 36, height: 4, borderRadius: 2, background: "rgba(255,255,255,0.15)", margin: "0 auto 20px" }} />

          {/* Plan summary */}
          <div style={{
            display: "flex", alignItems: "center", justifyContent: "space-between",
            background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)",
            borderRadius: 12, padding: "12px 16px", marginBottom: 22,
          }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#fff" }}>
                ❤️ {selectedPlan.qtyLabel} Likes — {selectedPlan.label}
              </div>
              <div style={{ fontSize: 12, color: "rgba(255,255,255,0.45)", marginTop: 2 }}>
                Change plan? Tap outside to close.
              </div>
            </div>
            <div style={{ fontSize: 22, fontWeight: 900, color: "#fb923c" }}>
              ${selectedPlan.price.toFixed(2).replace(".00", "")}
            </div>
          </div>

          {/* Post link */}
          <div style={{ marginBottom: 14 }}>
            <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "rgba(255,255,255,0.75)", marginBottom: 7 }}>
              📸 Instagram post link <span style={{ color: "#f87171" }}>*</span>
            </label>
            <input
              ref={postLinkRef}
              type="url"
              value={postLink}
              onChange={(e) => setPostLink(e.target.value)}
              placeholder="https://www.instagram.com/p/XXXXXXXX/"
              style={{
                width: "100%", boxSizing: "border-box",
                background: "rgba(255,255,255,0.06)", border: "1.5px solid rgba(255,255,255,0.12)",
                borderRadius: 10, padding: "12px 14px", color: "#fff", fontSize: 14,
                outline: "none", WebkitAppearance: "none",
              }}
              onFocus={(e) => e.currentTarget.style.borderColor = "rgba(239,68,68,0.6)"}
              onBlur={(e) => e.currentTarget.style.borderColor = "rgba(255,255,255,0.12)"}
            />
            <p style={{ margin: "5px 0 0", fontSize: 11, color: "rgba(255,255,255,0.35)" }}>
              Must be a public post. Paste the link from the Instagram share button.
            </p>
          </div>

          {/* Email */}
          <div style={{ marginBottom: 20 }}>
            <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "rgba(255,255,255,0.75)", marginBottom: 7 }}>
              ✉️ Order email <span style={{ color: "#f87171" }}>*</span>
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Same email you used when purchasing"
              style={{
                width: "100%", boxSizing: "border-box",
                background: "rgba(255,255,255,0.06)", border: "1.5px solid rgba(255,255,255,0.12)",
                borderRadius: 10, padding: "12px 14px", color: "#fff", fontSize: 14,
                outline: "none", WebkitAppearance: "none",
              }}
              onFocus={(e) => e.currentTarget.style.borderColor = "rgba(239,68,68,0.6)"}
              onBlur={(e) => e.currentTarget.style.borderColor = "rgba(255,255,255,0.12)"}
            />
          </div>

          {error && (
            <div style={{
              background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)",
              borderRadius: 8, padding: "10px 14px", marginBottom: 14,
              color: "#fca5a5", fontSize: 13,
            }}>
              ⚠️ {error}
            </div>
          )}

          <button
            className="up5-btn"
            onClick={() => void handleSubmit()}
            disabled={submitting}
            style={{
              width: "100%", border: "none", borderRadius: 14,
              padding: "17px",
              background: submitting ? "rgba(239,68,68,0.4)" : "linear-gradient(90deg,#ef4444,#F97316)",
              color: "#fff", fontSize: 16, fontWeight: 800,
              cursor: submitting ? "not-allowed" : "pointer",
              boxShadow: submitting ? "none" : "0 4px 24px rgba(239,68,68,0.4)",
              letterSpacing: .3, transition: "opacity .2s",
            }}
          >
            {submitting
              ? "Processing…"
              : `❤️ YES — Add ${selectedPlan.qtyLabel} Likes for $${selectedPlan.price.toFixed(2).replace(".00", "")} →`}
          </button>

          <p style={{ textAlign: "center", fontSize: 11, color: "rgba(255,255,255,0.2)", marginTop: 12 }}>
            🔒 Secure checkout · Delivery starts within 24h
          </p>
        </div>
      )}
    </>
  );
}

/* ─── Plan Card ─────────────────────────────────────────────────────── */
function PlanCard({
  plan,
  onSelect,
}: {
  plan: (typeof PLANS)[0];
  onSelect: (p: (typeof PLANS)[0]) => void;
}) {
  return (
    <div
      className="up5-card"
      onClick={() => onSelect(plan)}
      style={{
        position: "relative",
        background: plan.popular
          ? "linear-gradient(160deg,rgba(30,14,50,1),rgba(20,8,30,1))"
          : "rgba(255,255,255,0.03)",
        border: plan.popular
          ? "2px solid rgba(239,68,68,0.65)"
          : "1px solid rgba(255,255,255,0.1)",
        borderRadius: 18,
        padding: "20px 16px 18px",
        cursor: "pointer",
        boxShadow: plan.popular ? "0 0 32px rgba(239,68,68,0.18)" : "none",
      }}
    >
      {/* Most Popular badge */}
      {plan.popular && (
        <div style={{
          position: "absolute", top: -13, left: "50%", transform: "translateX(-50%)",
          background: "linear-gradient(90deg,#F97316,#ef4444)",
          color: "#fff", fontSize: 10, fontWeight: 800, padding: "4px 14px",
          borderRadius: 20, letterSpacing: .8, whiteSpace: "nowrap",
          boxShadow: "0 2px 12px rgba(239,68,68,0.5)",
        }}>
          ⭐ MOST POPULAR
        </div>
      )}

      {/* Plan name */}
      <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, color: "rgba(255,255,255,0.7)", marginBottom: 8 }}>
        {plan.label}
      </div>

      {/* Bonus badge */}
      <div style={{
        display: "inline-flex", alignItems: "center", gap: 5,
        background: "linear-gradient(90deg,#16a34a,#15803d)",
        color: "#fff", fontSize: 11, fontWeight: 700, padding: "3px 10px",
        borderRadius: 6, marginBottom: 10,
      }}>
        🎁 +{plan.bonus.toLocaleString()} FREE BONUS
      </div>

      {/* Quantity */}
      <div style={{ marginBottom: 4 }}>
        <span style={{ fontSize: "clamp(28px,6vw,38px)", fontWeight: 900, lineHeight: 1.1 }}>
          {plan.qtyLabel}
        </span>
        <span style={{ fontSize: 14, color: "rgba(255,255,255,0.5)", marginLeft: 4 }}>Likes</span>
      </div>

      {/* Strikethrough original price */}
      <div style={{ fontSize: 12, color: "rgba(255,255,255,0.3)", textDecoration: "line-through", marginBottom: 2 }}>
        ${plan.originalPrice.toFixed(2)}
      </div>

      {/* Price */}
      <div style={{
        fontSize: "clamp(26px,5vw,34px)", fontWeight: 900, lineHeight: 1.1,
        background: "linear-gradient(90deg,#F97316,#ef4444)",
        WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
        marginBottom: 8,
      }}>
        ${plan.price.toFixed(2)}
      </div>

      {/* Discount + coupons row */}
      <div style={{ display: "flex", gap: 6, marginBottom: 14, flexWrap: "wrap" }}>
        <span style={{
          background: "#F97316", color: "#fff", fontSize: 10,
          fontWeight: 800, padding: "2px 8px", borderRadius: 5, letterSpacing: .4,
        }}>-50% OFF</span>
        <span style={{
          background: "rgba(239,68,68,0.2)", color: "#fca5a5", fontSize: 10,
          fontWeight: 700, padding: "2px 8px", borderRadius: 5, border: "1px solid rgba(239,68,68,0.3)",
        }}>🔴 {plan.coupons} COUPONS LEFT</span>
      </div>

      {/* Bullets */}
      <div style={{ marginBottom: 14 }}>
        {BULLETS.map((b) => (
          <div key={b} style={{ display: "flex", gap: 7, alignItems: "center", fontSize: 11, color: "rgba(255,255,255,0.6)", marginBottom: 5 }}>
            <span style={{ color: "#10b981", fontWeight: 700, flexShrink: 0 }}>✓</span>
            {b}
          </div>
        ))}
      </div>

      {/* Last purchased */}
      <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "rgba(255,255,255,0.4)", marginBottom: 14 }}>
        <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#10b981", flexShrink: 0 }} />
        Last purchased {plan.minutesAgo} minutes ago
      </div>

      {/* CTA */}
      <button
        className="up5-btn"
        style={{
          width: "100%", border: "none", borderRadius: 12,
          padding: "13px 10px",
          background: plan.popular
            ? "linear-gradient(90deg,#ef4444,#F97316)"
            : "rgba(239,68,68,0.18)",
          color: "#fff", fontSize: 13, fontWeight: 800,
          cursor: "pointer", letterSpacing: .2,
          boxShadow: plan.popular ? "0 3px 18px rgba(239,68,68,0.35)" : "none",
          transition: "opacity .2s",
        }}
      >
        Get my {plan.qtyLabel} Likes →
      </button>
    </div>
  );
}
