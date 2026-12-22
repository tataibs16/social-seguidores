import { useEffect, useRef, useState } from "react";
import { track } from "../lib/tracking";
import { usePageTracking } from "../hooks/use-page-tracking";
import { appendUtmsToPath } from "../lib/utm-storage";
import { detectAndSetLang, t, appendLangToPath } from "../lib/lang";

const NO_LINK_BASE = "/up1";

const PLANS = [
  {
    slug: "upsell02-20k",
    name: "Authority",
    followers: "10,000",
    bonus: "1,000",
    total: "20,000",
    wasPrice: "$69.90",
    price: "$34.95",
    checkoutLink: "https://go.centerpag.com/PPU38CQB37P",
    features: [
      "🎯 Niche-targeted followers",
      "3x more engagement guaranteed",
      "Delivery in up to 24h",
      "Qualified & active audience",
      "Refill guarantee",
      "No password required",
    ],
    isPopular: false,
    isBestOffer: false,
  },
  {
    slug: "upsell02-100k",
    name: "Scale",
    followers: "50,000",
    bonus: "5,000",
    total: "100,000",
    wasPrice: "$199.90",
    price: "$99.95",
    checkoutLink: "https://go.centerpag.com/PPU38CQB5F9",
    features: [
      "🎯 Niche-targeted followers",
      "3x more engagement guaranteed",
      "Delivery in up to 24h",
      "Qualified & active audience",
      "Refill guarantee",
      "No password required",
    ],
    isPopular: true,
    isBestOffer: false,
  },
  {
    slug: "upsell02-200k",
    name: "Dominance",
    followers: "100,000",
    bonus: "15,000",
    total: "200,000",
    wasPrice: "$299.90",
    price: "$149.95",
    checkoutLink: "https://go.centerpag.com/PPU38CQB5FA",
    features: [
      "🎯 Niche-targeted followers",
      "3x more engagement guaranteed",
      "Delivery in up to 24h",
      "Qualified & active audience",
      "Refill guarantee",
      "No password required",
    ],
    isPopular: false,
    isBestOffer: true,
  },
  {
    slug: "upsell02-400k",
    name: "Ultimate",
    followers: "200,000",
    bonus: "25,000",
    total: "400,000",
    wasPrice: "$499.90",
    price: "$249.95",
    checkoutLink: "https://go.centerpag.com/PPU38CQB5FB",
    features: [
      "🎯 Niche-targeted followers",
      "3x more engagement guaranteed",
      "Delivery in up to 24h",
      "Qualified & active audience",
      "Refill guarantee",
      "No password required",
    ],
    isPopular: false,
    isBestOffer: false,
  },
];

function useCountdown(minutes: number) {
  const endRef = useRef(Date.now() + minutes * 60 * 1000);
  const [secs, setSecs] = useState(minutes * 60);
  useEffect(() => {
    const id = setInterval(() => {
      const left = Math.max(0, Math.round((endRef.current - Date.now()) / 1000));
      setSecs(left);
      if (left === 0) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, []);
  const m = String(Math.floor(secs / 60)).padStart(2, "0");
  const s = String(secs % 60).padStart(2, "0");
  const urgent = secs < 60;
  return { m, s, urgent };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function HandleCapturePopup({ onConfirm, onSkip }: { onConfirm: (handle: string, email: string) => void; onSkip: () => void }) {
  const [handle, setHandle] = useState("");
  const [email, setEmail] = useState("");
  const [handleError, setHandleError] = useState("");
  const [emailError, setEmailError] = useState("");

  const submit = () => {
    let err = false;
    const cleanHandle = handle.trim().replace(/^@/, "");
    if (!cleanHandle) { setHandleError("Enter your Instagram username."); err = true; }
    else setHandleError("");
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !EMAIL_RE.test(cleanEmail)) { setEmailError("Enter a valid email address."); err = true; }
    else setEmailError("");
    if (err) return;
    try {
      sessionStorage.setItem("igProfile", JSON.stringify({ username: cleanHandle }));
      localStorage.setItem("vy_upsell_handle", "@" + cleanHandle);
      localStorage.setItem("vy_upsell_email", cleanEmail);
    } catch { /* ignore */ }
    onConfirm(cleanHandle, cleanEmail);
  };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 10000, background: "rgba(0,0,0,0.88)", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px", backdropFilter: "blur(6px)" }}>
      <div style={{ background: "linear-gradient(145deg, #1a1025, #120d1e)", border: "2px solid rgba(236,72,153,0.55)", borderRadius: "20px", padding: "36px 28px", maxWidth: "420px", width: "100%", textAlign: "center", boxShadow: "0 0 80px rgba(236,72,153,0.25), 0 20px 60px rgba(0,0,0,0.7)", animation: "u2PopIn 0.4s cubic-bezier(0.34,1.56,0.64,1)" }}>
        <div style={{ fontSize: "2.6rem", marginBottom: "8px" }}>📸</div>
        <h2 style={{ fontSize: "1.55rem", fontWeight: 900, color: "#fff", lineHeight: 1.2, marginBottom: "10px" }}>
          {t("Where should we send\nyour followers?", "¿A dónde enviamos\ntus seguidores?")}
        </h2>
        <p style={{ color: "rgba(255,255,255,0.55)", fontSize: "0.9rem", fontWeight: 600, lineHeight: 1.6, marginBottom: "24px" }}>
          {t("Enter your Instagram username and email so we can deliver your order.", "Ingresa tu usuario de Instagram y email para que podamos entregar tu pedido.")}
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: "14px", textAlign: "left", marginBottom: "22px" }}>
          <div>
            <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "rgba(255,255,255,0.55)", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "6px" }}>
              Instagram Username <span style={{ color: "#EC4899" }}>*</span>
            </label>
            <input
              type="text"
              placeholder="@yourhandle"
              value={handle}
              onChange={e => { setHandle(e.target.value); if (handleError) setHandleError(""); }}
              onKeyDown={e => e.key === "Enter" && submit()}
              autoFocus
              style={{ width: "100%", background: "rgba(255,255,255,0.07)", border: `1.5px solid ${handleError ? "#f87171" : "rgba(255,255,255,0.18)"}`, borderRadius: "10px", color: "#fff", padding: "12px 14px", fontSize: "1rem", fontWeight: 600, outline: "none", fontFamily: "inherit", boxSizing: "border-box" }}
            />
            {handleError && <p style={{ color: "#f87171", fontSize: "0.78rem", marginTop: "5px", fontWeight: 600 }}>{handleError}</p>}
          </div>
          <div>
            <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "rgba(255,255,255,0.55)", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "6px" }}>
              Email address <span style={{ color: "#EC4899" }}>*</span>
            </label>
            <input
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={e => { setEmail(e.target.value); if (emailError) setEmailError(""); }}
              onKeyDown={e => e.key === "Enter" && submit()}
              inputMode="email"
              autoComplete="email"
              style={{ width: "100%", background: "rgba(255,255,255,0.07)", border: `1.5px solid ${emailError ? "#f87171" : "rgba(255,255,255,0.18)"}`, borderRadius: "10px", color: "#fff", padding: "12px 14px", fontSize: "1rem", fontWeight: 600, outline: "none", fontFamily: "inherit", boxSizing: "border-box" }}
            />
            {emailError && <p style={{ color: "#f87171", fontSize: "0.78rem", marginTop: "5px", fontWeight: 600 }}>{emailError}</p>}
          </div>
        </div>

        <button
          onClick={submit}
          style={{ width: "100%", background: "linear-gradient(135deg, #EC4899, #8B5CF6)", color: "#fff", border: "none", borderRadius: "50px", padding: "15px", fontSize: "1rem", fontWeight: 900, cursor: "pointer", fontFamily: "inherit", letterSpacing: "0.3px", boxShadow: "0 6px 30px rgba(236,72,153,0.4)" }}
        >
          {t("Continue to Checkout →", "Continuar al Checkout →")}
        </button>
      </div>
    </div>
  );
}

function WelcomePopup({ onClose }: { onClose: () => void }) {
  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 9999,
      background: "rgba(0,0,0,0.85)",
      display: "flex", alignItems: "center", justifyContent: "center",
      padding: "16px",
      backdropFilter: "blur(6px)",
    }}>
      <div style={{
        background: "linear-gradient(145deg, #1a1025, #120d1e)",
        border: "2px solid rgba(236,72,153,0.55)",
        borderRadius: "20px",
        padding: "40px 32px",
        maxWidth: "460px",
        width: "100%",
        textAlign: "center",
        boxShadow: "0 0 80px rgba(236,72,153,0.25), 0 20px 60px rgba(0,0,0,0.7)",
        animation: "u2PopIn 0.45s cubic-bezier(0.34,1.56,0.64,1)",
      }}>
        <div style={{ fontSize: "3.2rem", marginBottom: "6px" }}>🎉</div>

        <div style={{
          display: "inline-block",
          background: "linear-gradient(135deg, #EC4899, #8B5CF6)",
          color: "#fff",
          fontSize: "0.7rem",
          fontWeight: 800,
          letterSpacing: "1.5px",
          textTransform: "uppercase",
          padding: "5px 18px",
          borderRadius: "999px",
          marginBottom: "18px",
        }}>🎁 {t("Exclusive offer — just for you", "Oferta exclusiva — solo para ti")}</div>

        <h2 style={{
          fontSize: "1.9rem",
          fontWeight: 900,
          color: "#fff",
          lineHeight: 1.2,
          marginBottom: "12px",
        }}>
          {t("Congratulations!", "¡Felicitaciones!")}<br />
          <span style={{
            background: "linear-gradient(135deg, #EC4899, #FB923C)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
          }}>{t("You Won 50% OFF", "Ganaste 50% DE DESCUENTO")}</span>
        </h2>

        <p style={{
          color: "rgba(255,255,255,0.6)",
          fontSize: "0.97rem",
          fontWeight: 600,
          lineHeight: 1.65,
          marginBottom: "26px",
        }}>
          {t("Because you just completed your order, you unlocked a", "Como completaste tu pedido, desbloqueaste un")}{" "}
          <strong style={{ color: "#fff" }}>{t("one-time 50% discount", "descuento único del 50%")}</strong>{" "}
          {t("on our premium", "en nuestros planes premium de")}{" "}
          <strong style={{ color: "#FB923C" }}>{t("Niche-Targeted Engagement", "Engagement de Nicho Segmentado")}</strong>{" "}
          {t("plans — never shown again.", "— nunca más se mostrará.")}
        </p>

        <div style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "14px",
          background: "rgba(255,255,255,0.04)",
          border: "1px solid rgba(255,255,255,0.08)",
          borderRadius: "12px",
          padding: "14px 20px",
          marginBottom: "26px",
        }}>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: "0.68rem", color: "rgba(255,255,255,0.4)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "3px" }}>
              {t("Normal price", "Precio normal")}
            </div>
            <div style={{ fontSize: "1.05rem", fontWeight: 800, color: "rgba(255,255,255,0.35)", textDecoration: "line-through" }}>From $69.90</div>
          </div>
          <div style={{ fontSize: "1.6rem", color: "rgba(255,255,255,0.18)" }}>→</div>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: "0.68rem", color: "#22c55e", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "3px" }}>
              {t("Your price today", "Tu precio hoy")}
            </div>
            <div style={{ fontSize: "1.5rem", fontWeight: 900, color: "#22c55e" }}>From $34.95</div>
          </div>
        </div>

        <button
          onClick={onClose}
          style={{
            width: "100%",
            background: "linear-gradient(135deg, #EC4899, #8B5CF6)",
            color: "#fff",
            border: "none",
            borderRadius: "50px",
            padding: "16px",
            fontSize: "1.05rem",
            fontWeight: 900,
            cursor: "pointer",
            fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
            letterSpacing: "0.3px",
            boxShadow: "0 6px 30px rgba(236,72,153,0.4)",
            transition: "opacity 0.2s",
          }}
          onMouseOver={e => (e.currentTarget.style.opacity = "0.88")}
          onMouseOut={e => (e.currentTarget.style.opacity = "1")}
        >
          🎁 {t("Claim My 50% Discount →", "Reclamar mi 50% de Descuento →")}
        </button>

        <p style={{ marginTop: "13px", fontSize: "0.74rem", color: "rgba(255,255,255,0.28)", fontWeight: 600 }}>
          ⚠️ {t("This offer disappears when you close this page", "Esta oferta desaparece cuando cierras esta página")}
        </p>
      </div>
    </div>
  );
}

const SPOTS = [3, 7, 5, 4];

export default function Upsell02() {
  usePageTracking();
  const { m, s, urgent } = useCountdown(7);
  const [showPopup, setShowPopup] = useState(true);
  const [activePlans, setActivePlans] = useState(PLANS);
  const [pendingPlan, setPendingPlan] = useState<(typeof PLANS)[number] | null>(null);
  const [checkoutError, setCheckoutError] = useState("");

  useEffect(() => {
    detectAndSetLang();
    track("upsell02_viewed");
  }, []);

  const goCheckout = (url: string) => {
    const checkoutUrl = new URL(url);
    checkoutUrl.hash = "checkout";
    window.open(checkoutUrl.toString(), "_self");
  };

  const startSecureCheckout = async (plan: (typeof PLANS)[number], username: string, email: string) => {
    setCheckoutError("");
    try {
      const response = await fetch("/api/preorders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instagramUsername: username, email, planSlug: plan.slug, frontType: "upsell02" }),
      });
      const data = await response.json() as { redirectUrl?: string; error?: string };
      if (!response.ok || !data.redirectUrl) throw new Error(data.error ?? "Unable to start checkout");
      goCheckout(data.redirectUrl);
    } catch (error) {
      setCheckoutError(error instanceof Error ? error.message : "Unable to start checkout. Please try again.");
    }
  };

  const handlePlanClick = (plan: (typeof PLANS)[number], planIndex: number) => {
    track("upsell02_plan_clicked", { plan_name: plan.name, plan_index: planIndex, total_followers: plan.total, price: plan.price });
    try { (window as { fbq?: (...args: unknown[]) => void }).fbq?.("track", "InitiateCheckout"); } catch { /* ignore */ }
    let username = "";
    let email = "";
    try {
      const profile = JSON.parse(sessionStorage.getItem("igProfile") ?? "{}") as { username?: string };
      username = profile.username?.replace(/^@/, "").trim() ?? "";
      email = localStorage.getItem("vy_upsell_email")?.trim().toLowerCase() ?? "";
    } catch { /* prompt below */ }
    if (username && EMAIL_RE.test(email)) {
      void startSecureCheckout(plan, username, email);
      return;
    }
    setPendingPlan(plan);
  };

  useEffect(() => {
    async function applyCentralOffers() {
      try {
        const purchasedPlan = localStorage.getItem("vy_purchased_plan");
        const [routingResponse, offersResponse] = await Promise.all([
          fetch("/api/plan-config?frontType=normal"),
          fetch("/api/plan-config?frontType=upsell02"),
        ]);
        const routingData = routingResponse.ok
          ? await routingResponse.json() as { plans: Array<{ slug: string; name: string; upsell02Plans?: string[] }> }
          : null;
        const offersData = offersResponse.ok
          ? await offersResponse.json() as { plans: Array<{ slug: string; name: string; followers: string; bonus: string; total: string; oldPrice: string; price: string; checkoutLink: string; features: string[]; hidden: boolean; isPopular: boolean; bestOffer: boolean }> }
          : null;
        const offersBySlug = new Map(offersData?.plans.map((plan) => [plan.slug, plan]));
        let nextPlans = PLANS.map((plan) => {
          const config = offersBySlug.get(plan.slug);
          if (!config) return plan;
          return {
            ...plan,
            followers: config.followers || plan.followers,
            bonus: config.bonus || plan.bonus,
            total: config.total || plan.total,
            wasPrice: config.oldPrice || plan.wasPrice,
            price: config.price || plan.price,
            checkoutLink: config.checkoutLink || plan.checkoutLink,
            features: config.features.length > 0 ? config.features : plan.features,
            isPopular: config.isPopular,
            isBestOffer: config.bestOffer,
          };
        }).filter((plan) => !offersBySlug.get(plan.slug)?.hidden);
        if (nextPlans.length === 0) nextPlans = PLANS;
        const purchasedConfig = routingData?.plans.find((plan) =>
          plan.slug.toLowerCase() === purchasedPlan?.toLowerCase() ||
          plan.name.toLowerCase() === purchasedPlan?.toLowerCase(),
        );
        const allowed = purchasedConfig?.upsell02Plans ?? [];
        if (allowed.length > 0) nextPlans = nextPlans.filter((plan) =>
          allowed.includes(plan.slug) || allowed.includes(plan.name),
        );
        if (nextPlans.length > 0) setActivePlans(nextPlans);
      } catch { /* keep defaults */ }
    }
    void applyCentralOffers();
  }, []);

  return (
    <div style={{ minHeight: "100vh", background: "var(--dark)", fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif" }}>
      <style>{`
        @keyframes u2PopIn {
          from { opacity: 0; transform: scale(0.72); }
          to   { opacity: 1; transform: scale(1); }
        }
        @keyframes u2Pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.65; }
        }
        .u2-no-thanks { color: rgba(255,255,255,0.22); font-size: 0.8rem; font-weight: 600; text-decoration: underline; cursor: pointer; transition: color 0.2s; }
        .u2-no-thanks:hover { color: rgba(255,255,255,0.45); }
      `}</style>

      {showPopup && <WelcomePopup onClose={() => { track("upsell02_popup_closed"); setShowPopup(false); }} />}
      {pendingPlan && (
        <HandleCapturePopup
          onConfirm={(handle, email) => { const plan = pendingPlan; setPendingPlan(null); void startSecureCheckout(plan, handle, email); }}
          onSkip={() => setPendingPlan(null)}
        />
      )}

      <div style={{
        background: urgent
          ? "linear-gradient(90deg, #dc2626, #991b1b)"
          : "linear-gradient(90deg, #8B5CF6, #EC4899)",
        color: "#fff",
        textAlign: "center",
        padding: "12px 16px",
        fontSize: "0.77rem",
        fontWeight: 800,
        letterSpacing: "1.4px",
        textTransform: "uppercase",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "12px",
        animation: urgent ? "u2Pulse 1s infinite" : "none",
      }}>
        <span>🎁 {t("EXCLUSIVE 50% OFF — NICHE ENGAGEMENT — EXPIRES IN", "50% OFF EXCLUSIVO — ENGAGEMENT DE NICHO — VENCE EN")}</span>
        <span style={{
          background: "rgba(0,0,0,0.3)",
          padding: "4px 14px",
          borderRadius: "8px",
          fontSize: "1rem",
          fontWeight: 900,
          letterSpacing: "2px",
          fontVariantNumeric: "tabular-nums",
        }}>{m}:{s}</span>
      </div>

      <div style={{ maxWidth: "1100px", margin: "0 auto", padding: "48px 16px 64px" }}>

        <div style={{ textAlign: "center", marginBottom: "52px" }}>
          <div style={{ marginBottom: "16px" }}>
            <img src={`${import.meta.env.BASE_URL}instapop-logo.webp`} alt="Instapop" style={{ height: 56, width: "auto", display: "inline-block" }} />
          </div>

          <div style={{
            display: "inline-block",
            background: "linear-gradient(135deg, #EC4899, #8B5CF6)",
            color: "#fff",
            fontSize: "0.7rem",
            fontWeight: 800,
            letterSpacing: "1.5px",
            textTransform: "uppercase",
            padding: "5px 20px",
            borderRadius: "999px",
            marginBottom: "22px",
          }}>🔥 {t("One-Time Offer — This Page Won't Appear Again", "Oferta Única — Esta Página No Aparecerá de Nuevo")}</div>

          <h1 style={{
            fontSize: "clamp(1.75rem, 4.5vw, 2.7rem)",
            fontWeight: 900,
            color: "#fff",
            lineHeight: 1.2,
            marginBottom: "14px",
          }}>
            {t("Wait! Upgrade Your Order", "¡Espera! Actualiza tu Pedido")}<br />
            <span style={{
              background: "linear-gradient(135deg, #EC4899, #FB923C)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
            }}>{t("50% OFF — Today Only", "50% OFF — Solo Hoy")}</span>
          </h1>

          <p style={{
            color: "rgba(255,255,255,0.58)",
            fontSize: "1rem",
            fontWeight: 600,
            maxWidth: "600px",
            margin: "0 auto",
            lineHeight: 1.7,
          }}>
            {t("Supercharge your growth with", "Potencia tu crecimiento con")}{" "}
            <strong style={{ color: "#fff" }}>{t("Niche-Targeted Engagement", "Engagement de Nicho Segmentado")}</strong>{" "}
            {t("followers — real accounts in your exact niche that like, comment, and follow back. Half the price, right now, just for you.", "seguidores — cuentas reales en tu nicho exacto que dan like, comentan y te siguen de vuelta. La mitad de precio, ahora mismo, solo para ti.")}
          </p>
        </div>

        <div
          className="plans__grid"
          style={{
            marginBottom: "52px",
            ...(activePlans.length === 1 ? {
              gridTemplateColumns: "1fr",
              maxWidth: 420,
              marginLeft: "auto",
              marginRight: "auto",
            } : {}),
          }}
        >
          {activePlans.map((plan, i) => {
            const extraClass = plan.isPopular ? " popular" : plan.isBestOffer ? " best-offer" : "";
            return (
              <div key={i} className={`plan-card${extraClass}`} style={{ cursor: "default" }}>
                {plan.isPopular && <div className="plan-card__badge">⭐ {t("Most Popular", "Más Popular")}</div>}
                {plan.isBestOffer && <div className="plan-card__badge">🔥 {t("Best Deal", "Mejor Oferta")}</div>}

                <div style={{
                  position: "absolute",
                  top: plan.isPopular || plan.isBestOffer ? "22px" : "10px",
                  right: "14px",
                  background: "linear-gradient(135deg, #16a34a, #22c55e)",
                  color: "#fff",
                  fontSize: "0.68rem",
                  fontWeight: 900,
                  padding: "3px 10px",
                  borderRadius: "999px",
                  letterSpacing: "0.5px",
                  textTransform: "uppercase",
                  boxShadow: "0 2px 8px rgba(34,197,94,0.35)",
                }}>-50% OFF</div>

                <div className="plan-card__name">{plan.name}</div>
                <div className="plan-card__bonus-strip">🎁 +{plan.bonus} {t("FREE bonus", "GRATIS de bonus")}</div>
                <div className="plan-card__followers">{plan.total} <span>{t("Followers", "Seguidores")}</span></div>
                <div className="plan-card__followers-sub">
                  {t("Pay for", "Paga por")} {plan.followers} · {t("Get", "Recibe")} {plan.total} {t("total", "total")}
                </div>
                <div className="plan-card__old-price">{plan.wasPrice}</div>
                <div className="plan-card__price">{plan.price}</div>

                <ul className="plan-card__features">
                  {plan.features.map((f, j) => <li key={j}>{f}</li>)}
                </ul>

                <div className="plan-card__scarcity">
                  <span className="plan-card__scarcity-dot" />
                  ⚠️ {t("Only", "Solo")} <strong>{SPOTS[i]} {t("spots", "lugares")}</strong> {t("at this price", "a este precio")}
                </div>

                <button
                  onClick={() => handlePlanClick(plan, i)}
                  className="plan-card__btn"
                  style={{ textDecoration: "none", display: "block", textAlign: "center", width: "100%", cursor: "pointer", fontFamily: "inherit" }}
                >
                  🎯 {t("Get", "Obtener")} {plan.total} {t("Followers", "Seguidores")} — {plan.price}
                </button>
              </div>
            );
          })}
        </div>

        {checkoutError && (
          <p style={{ margin: "-22px 0 34px", color: "#fca5a5", textAlign: "center", fontSize: "0.9rem", fontWeight: 700 }}>
            {checkoutError}
          </p>
        )}

        <div style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "12px",
          justifyContent: "center",
          marginBottom: "44px",
        }}>
          {[
            { icon: "🛡️", en: "30-Day Guarantee", es: "Garantía 30 Días" },
            { icon: "🔒", en: "Secure Checkout", es: "Pago Seguro" },
            { icon: "⚡", en: "Instant Delivery", es: "Entrega Instantánea" },
            { icon: "🔄", en: "Refill Included", es: "Recarga Incluida" },
          ].map((badge, i) => (
            <div key={i} style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "50px",
              padding: "8px 18px",
              fontSize: "0.83rem",
              fontWeight: 700,
              color: "rgba(255,255,255,0.6)",
            }}>
              <span>{badge.icon}</span><span>{t(badge.en, badge.es)}</span>
            </div>
          ))}
        </div>

        <div style={{ textAlign: "center", marginTop: "8px" }}>
          <a
            href={appendLangToPath(appendUtmsToPath(NO_LINK_BASE))}
            onClick={() => track("upsell02_skipped")}
            style={{
              display: "inline-block",
              border: "2px solid rgba(239,68,68,0.6)",
              borderRadius: "50px",
              padding: "14px 40px",
              fontSize: "1rem",
              fontWeight: 700,
              color: "#f87171",
              textDecoration: "none",
              fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
              letterSpacing: "0.2px",
              transition: "all 0.2s",
              cursor: "pointer",
              background: "rgba(239,68,68,0.08)",
            }}
            onMouseOver={e => {
              e.currentTarget.style.borderColor = "rgba(239,68,68,0.9)";
              e.currentTarget.style.color = "#ef4444";
              e.currentTarget.style.background = "rgba(239,68,68,0.15)";
            }}
            onMouseOut={e => {
              e.currentTarget.style.borderColor = "rgba(239,68,68,0.6)";
              e.currentTarget.style.color = "#f87171";
              e.currentTarget.style.background = "rgba(239,68,68,0.08)";
            }}
          >
            {t("No thanks, I don't want to grow faster →", "No gracias, no quiero crecer más rápido →")}
          </a>
        </div>
      </div>
    </div>
  );
}
