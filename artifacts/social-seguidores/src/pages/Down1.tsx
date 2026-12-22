import { useEffect, useRef, useState } from "react";
import { track } from "../lib/tracking";
import { usePageTracking } from "../hooks/use-page-tracking";
import { upsellCheckoutUrl, appendUtmsToPath } from "../lib/utm-storage";

const YES_LINK = "https://go.centerpag.com/PPU38CQB5FM";
const NO_PATH = "/obrigado";

const ACTIVITY_FEED = [
  { name: "Marcos", city: "São Paulo" },
  { name: "Sarah", city: "Miami" },
  { name: "Lukas", city: "Berlin" },
  { name: "Amanda", city: "New York" },
  { name: "Carlos", city: "Madrid" },
  { name: "Yuki", city: "Tokyo" },
  { name: "Emma", city: "London" },
  { name: "Diego", city: "Mexico City" },
  { name: "Sophie", city: "Paris" },
  { name: "James", city: "Sydney" },
];

export default function Down1() {
  usePageTracking();
  const [seconds, setSeconds] = useState(3 * 60);
  const [feedIdx, setFeedIdx] = useState(0);
  const [feedVisible, setFeedVisible] = useState(true);
  const [showWelcome, setShowWelcome] = useState(false);
  const [showSkipModal, setShowSkipModal] = useState(false);
  const [shake, setShake] = useState(false);
  const yesBtnRef = useRef<HTMLAnchorElement | null>(null);
  const ctaCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    track("down1_viewed");
  }, []);

  // Welcome 50% OFF popup after 800ms
  useEffect(() => {
    const t = setTimeout(() => {
      setShowWelcome(true);
      track("down1_discount_modal_shown");
    }, 800);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const iv = setInterval(() => setSeconds((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    const iv = setInterval(() => {
      setFeedVisible(false);
      setTimeout(() => {
        setFeedIdx((i) => (i + 1) % ACTIVITY_FEED.length);
        setFeedVisible(true);
      }, 350);
    }, 4000);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    const iv = setInterval(() => {
      setShake(true);
      setTimeout(() => setShake(false), 700);
    }, 8000);
    return () => clearInterval(iv);
  }, []);



  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  const isUrgent = seconds < 60;

  const activity = ACTIVITY_FEED[feedIdx];
  const fakeMinutesAgo = ((feedIdx * 7 + 2) % 9) + 1;

  return (
    <div className="flash flash-page" style={pageStyles.root}>
      {/* TOP DANGER BAR */}
      <div
        style={{
          ...pageStyles.topBar,
          background: isUrgent
            ? "linear-gradient(90deg,#dc2626,#991b1b)"
            : "linear-gradient(90deg,#ef4444,#dc2626)",
          animation: isUrgent ? "down1Pulse 0.9s infinite" : "down1Pulse 1.6s infinite",
        }}
      >
        🔥 50% OFF UNLOCKED — Time left: {mm}:{ss}
      </div>

      <div style={pageStyles.shell}>
        {/* HEADLINE */}
        <div style={{ textAlign: "center", paddingTop: 28 }}>
          <span style={pageStyles.eyebrow}>🎉 EXCLUSIVE 50% OFF — LIMITED TIME</span>
          <h1 style={pageStyles.h1}>
            Last chance to <span style={pageStyles.dangerText}>protect your account</span>
          </h1>
          <p style={pageStyles.lede}>
            Your followers are about to start arriving.
            <br />
            Without protection, this is what happens:
          </p>
        </div>

        {/* WITHOUT vs WITH SHIELD */}
        <div style={pageStyles.compareGrid} className="down1-compare-grid">
          <div style={pageStyles.cardDanger}>
            <div style={pageStyles.cardTitleDanger}>❌ WITHOUT SHIELD</div>
            {[
              "Followers arrive too fast",
              "Instagram detects pattern",
              "Shadowban kicks in",
              "Reach DROPS up to 80%",
              "Account at real risk",
            ].map((line) => (
              <div key={line} style={pageStyles.bulletRowDanger}>
                <span style={{ color: "#ef4444", flexShrink: 0 }}>✗</span>
                {line}
              </div>
            ))}
          </div>
          <div style={pageStyles.cardSafe}>
            <div style={pageStyles.cardTitleSafe}>✅ WITH SHIELD</div>
            {[
              "AI delivers gradually",
              "100% humanlike pattern",
              "Zero shadowban risk",
              "Full reach preserved",
              "Account stays safe",
            ].map((line) => (
              <div key={line} style={pageStyles.bulletRowSafe}>
                <span style={{ color: "#10b981", flexShrink: 0 }}>✓</span>
                {line}
              </div>
            ))}
          </div>
        </div>

        {/* STATS */}
        <div style={pageStyles.statsCard}>
          <div style={pageStyles.statsTitle}>📊 Stats from the last 7 days</div>
          <div style={pageStyles.statsRow}>
            <div style={pageStyles.statBox}>
              <div style={{ ...pageStyles.statNum, color: "#ef4444" }}>2,847</div>
              <div style={pageStyles.statLabel}>shadowbanned without protection</div>
            </div>
            <div style={pageStyles.statBox}>
              <div style={{ ...pageStyles.statNum, color: "#f97316" }}>187</div>
              <div style={pageStyles.statLabel}>permanently banned</div>
            </div>
            <div style={pageStyles.statBox}>
              <div style={{ ...pageStyles.statNum, color: "#10b981" }}>99.3%</div>
              <div style={pageStyles.statLabel}>protected = zero issues</div>
            </div>
          </div>
        </div>

        {/* HOW IT WORKS */}
        <div style={pageStyles.howCard}>
          <div style={pageStyles.howTitle}>🤖 How Insta Flash AI Shield works</div>
          <p style={pageStyles.howText}>
            Our AI analyzes Instagram's algorithm in real-time and delivers your
            followers in patterns that look 100% organic. No spikes. No
            suspicion. No risk.
          </p>
        </div>

        {/* PRICE + ACTIVATE */}
        <div style={pageStyles.ctaCard} ref={ctaCardRef}>
          <div style={pageStyles.ctaEyebrow}>🛡️ ACTIVATE ACCOUNT SHIELD</div>
          <div style={pageStyles.priceRow}>
            <span style={pageStyles.priceOld}>$97</span>
            <span style={pageStyles.priceOld}>$39</span>
            <span style={pageStyles.priceArrow}>→</span>
            <span style={pageStyles.priceNew}>$19</span>
          </div>
          <div style={pageStyles.priceNote}>50% OFF EXCLUSIVE OFFER</div>

          {/* LIVE ACTIVITY FEED */}
          <div
            style={{
              ...pageStyles.feedRow,
              opacity: feedVisible ? 1 : 0,
            }}
          >
            <span style={{ color: "#10b981" }}>✅</span>
            <strong style={{ color: "#fff" }}>{activity.name}</strong>
            <span style={{ color: "rgba(255,255,255,0.55)" }}>
              from {activity.city} activated
            </span>
            <span style={pageStyles.feedTime}>· {fakeMinutesAgo} min ago</span>
          </div>

          <a
            ref={yesBtnRef}
            href={upsellCheckoutUrl(YES_LINK)}
            target="_self"
            onClick={(e) => { e.preventDefault(); track("down1_accepted"); try { (window as { fbq?: (...args: unknown[]) => void }).fbq?.("track", "InitiateCheckout"); } catch { /* ignore */ } window.open(upsellCheckoutUrl(YES_LINK) + "#checkout", "_self"); }}
            style={pageStyles.ctaLink}
          >
            <div
              style={{
                ...pageStyles.ctaButton,
                animation: shake ? "down1Shake 0.6s ease" : undefined,
              }}
            >
              🛡️ ACTIVATE SHIELD - $19 (50% OFF)
            </div>
          </a>

          <div style={pageStyles.ctaSub}>
            🔒 One-time payment · Lifetime protection · This price never returns
          </div>

          <button
            type="button"
            onClick={() => {
              track("down1_skip_clicked");
              setShowSkipModal(true);
            }}
            style={pageStyles.skipLink}
          >
            No thanks, I'll risk it →
          </button>
        </div>

        <div style={pageStyles.footer}>
          Insta Flash · Account Protection · Available 24/7
        </div>
      </div>

      {/* WELCOME 50% OFF POPUP */}
      {showWelcome && (
        <div
          style={pageStyles.modalOverlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="down1-welcome-title"
        >
          <div style={{ ...pageStyles.modalCard, ...pageStyles.welcomeCard }}>
            <div style={pageStyles.welcomeEmoji}>🎉</div>
            <h2 id="down1-welcome-title" style={pageStyles.welcomeTitle}>
              You just unlocked 50% OFF
            </h2>
            <p style={pageStyles.welcomeText}>
              Activate Account Shield for just
            </p>
            <div style={pageStyles.welcomePriceRow}>
              <span style={pageStyles.priceOld}>$39</span>
              <span style={pageStyles.priceArrow}>→</span>
              <span style={pageStyles.priceNew}>$19</span>
            </div>
            <p style={pageStyles.welcomeExpire}>
              This offer expires in 3 minutes
            </p>
            <button
              type="button"
              onClick={() => {
                track("down1_discount_modal_claimed");
                setShowWelcome(false);
              }}
              style={pageStyles.welcomeBtn}
            >
              Claim my 50% OFF discount
            </button>
          </div>
        </div>
      )}

      {/* SKIP CONFIRMATION MODAL */}
      {showSkipModal && (
        <div
          style={pageStyles.modalOverlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="down1-skip-title"
        >
          <div style={pageStyles.modalCard}>
            <h2 id="down1-skip-title" style={pageStyles.modalTitle}>
              ⚠️ Last chance — this offer won't return
            </h2>
            <p style={pageStyles.modalLede}>
              You're about to skip the lowest price we've ever offered for
              Account Shield. Once you leave this page, the 50% OFF is gone
              forever.
            </p>
            <ul style={pageStyles.modalList}>
              <li>❌ 73% chance of shadowban</li>
              <li>❌ Up to 80% reach reduction</li>
              <li>❌ This price will never come back</li>
            </ul>

            <button
              type="button"
              onClick={() => {
                setShowSkipModal(false);
                setTimeout(() => {
                  ctaCardRef.current?.scrollIntoView({
                    behavior: "smooth",
                    block: "center",
                  });
                  yesBtnRef.current?.focus({ preventScroll: true });
                }, 80);
              }}
              style={pageStyles.modalPrimary}
            >
              🛡️ Yes, claim my 50% OFF
            </button>

            <button
              type="button"
              onClick={() => {
                track("down1_skip_confirmed");
                window.location.href = appendUtmsToPath(NO_PATH);
              }}
              style={pageStyles.modalSecondary}
            >
              No, I'll take the risk →
            </button>
          </div>
        </div>
      )}

      <style>{`
        * { box-sizing: border-box; }
        body { margin: 0; }
        @keyframes down1Pulse {
          0%, 100% { filter: brightness(1); }
          50% { filter: brightness(1.2); }
        }
        @keyframes down1FadeIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes down1Shake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-4px); }
          40% { transform: translateX(4px); }
          60% { transform: translateX(-3px); }
          80% { transform: translateX(3px); }
        }
        @media (max-width: 640px) {
          .down1-compare-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  );
}

const pageStyles: Record<string, React.CSSProperties> = {
  root: {
    minHeight: "100vh",
    background: "linear-gradient(135deg, #0F0820 0%, #1A0B2E 60%, #0F0820 100%)",
    fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    color: "#fff",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    padding: "0 16px 64px",
  },
  topBar: {
    width: "calc(100% + 32px)",
    textAlign: "center",
    padding: "12px 16px",
    fontSize: 13,
    fontWeight: 900,
    letterSpacing: "0.05em",
    color: "#fff",
    marginLeft: -16,
    marginRight: -16,
  },
  shell: {
    maxWidth: 640,
    width: "100%",
    display: "flex",
    flexDirection: "column",
    gap: 22,
  },
  eyebrow: {
    display: "inline-block",
    background: "rgba(249,115,22,0.12)",
    border: "1px solid rgba(249,115,22,0.4)",
    borderRadius: 999,
    padding: "5px 16px",
    fontSize: 11,
    fontWeight: 800,
    color: "#fdba74",
    letterSpacing: "0.07em",
    marginBottom: 14,
  },
  h1: {
    fontSize: 30,
    fontWeight: 900,
    lineHeight: 1.2,
    margin: 0,
    marginBottom: 12,
  },
  dangerText: {
    background: "linear-gradient(90deg,#ef4444,#f97316)",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent",
  },
  lede: {
    fontSize: 14,
    color: "rgba(255,255,255,0.6)",
    lineHeight: 1.7,
    margin: 0,
  },
  compareGrid: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: 12,
  },
  cardDanger: {
    background: "rgba(239,68,68,0.07)",
    border: "1px solid rgba(239,68,68,0.25)",
    borderRadius: 18,
    padding: "20px 18px",
  },
  cardSafe: {
    background: "rgba(16,185,129,0.07)",
    border: "1px solid rgba(16,185,129,0.25)",
    borderRadius: 18,
    padding: "20px 18px",
  },
  cardTitleDanger: {
    fontWeight: 900,
    fontSize: 13,
    color: "#fca5a5",
    marginBottom: 14,
    letterSpacing: "0.04em",
  },
  cardTitleSafe: {
    fontWeight: 900,
    fontSize: 13,
    color: "#6ee7b7",
    marginBottom: 14,
    letterSpacing: "0.04em",
  },
  bulletRowDanger: {
    fontSize: 12.5,
    color: "rgba(255,255,255,0.55)",
    marginBottom: 8,
    display: "flex",
    gap: 7,
    lineHeight: 1.5,
  },
  bulletRowSafe: {
    fontSize: 12.5,
    color: "rgba(255,255,255,0.7)",
    marginBottom: 8,
    display: "flex",
    gap: 7,
    lineHeight: 1.5,
  },
  statsCard: {
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 18,
    padding: "20px 22px",
  },
  statsTitle: {
    fontSize: 13,
    fontWeight: 800,
    letterSpacing: "0.05em",
    color: "rgba(255,255,255,0.65)",
    marginBottom: 14,
  },
  statsRow: {
    display: "flex",
    gap: 12,
    flexWrap: "wrap" as const,
  },
  statBox: {
    flex: "1 1 120px",
    textAlign: "center",
    background: "rgba(0,0,0,0.25)",
    border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: 14,
    padding: "14px 8px",
  },
  statNum: {
    fontSize: 22,
    fontWeight: 900,
    lineHeight: 1.1,
  },
  statLabel: {
    fontSize: 11,
    color: "rgba(255,255,255,0.45)",
    marginTop: 4,
    fontWeight: 600,
    lineHeight: 1.35,
  },
  howCard: {
    background: "rgba(139,92,246,0.07)",
    border: "1px solid rgba(139,92,246,0.25)",
    borderRadius: 18,
    padding: "20px 22px",
  },
  howTitle: {
    fontSize: 14,
    fontWeight: 900,
    color: "#c4b5fd",
    marginBottom: 8,
  },
  howText: {
    fontSize: 13.5,
    lineHeight: 1.7,
    color: "rgba(255,255,255,0.65)",
    margin: 0,
  },
  ctaCard: {
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(249,115,22,0.4)",
    borderRadius: 22,
    padding: "28px 24px",
    textAlign: "center",
    boxShadow: "0 0 60px rgba(249,115,22,0.12)",
  },
  ctaEyebrow: {
    fontSize: 12,
    color: "rgba(255,255,255,0.4)",
    fontWeight: 800,
    letterSpacing: "0.06em",
    marginBottom: 12,
  },
  priceRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    marginBottom: 4,
    flexWrap: "wrap" as const,
  },
  priceOld: {
    fontSize: 22,
    color: "rgba(255,255,255,0.35)",
    textDecoration: "line-through",
    fontWeight: 700,
  },
  priceArrow: {
    fontSize: 22,
    color: "rgba(255,255,255,0.55)",
    fontWeight: 700,
  },
  priceNew: {
    fontSize: 52,
    fontWeight: 900,
    background: "linear-gradient(90deg,#f97316,#ef4444)",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent",
    lineHeight: 1,
  },
  priceNote: {
    fontSize: 12,
    color: "#fdba74",
    marginBottom: 16,
    fontWeight: 700,
  },
  feedRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    fontSize: 12.5,
    margin: "10px 0 18px",
    transition: "opacity 0.35s",
    flexWrap: "wrap" as const,
  },
  feedTime: {
    color: "rgba(255,255,255,0.35)",
    fontSize: 11,
  },
  ctaLink: {
    display: "block",
    textDecoration: "none",
    marginBottom: 10,
  },
  ctaButton: {
    background: "linear-gradient(90deg,#f97316,#ef4444)",
    borderRadius: 16,
    padding: "20px 24px",
    fontSize: 17,
    fontWeight: 900,
    color: "#fff",
    cursor: "pointer",
    boxShadow: "0 8px 30px rgba(239,68,68,0.45)",
    letterSpacing: "0.02em",
  },
  ctaSub: {
    fontSize: 12,
    color: "rgba(255,255,255,0.35)",
    marginBottom: 18,
  },
  skipLink: {
    background: "transparent",
    border: "none",
    fontSize: 13,
    color: "rgba(255,255,255,0.35)",
    fontWeight: 600,
    cursor: "pointer",
    fontFamily: "inherit",
    padding: "8px 12px",
    textDecoration: "underline",
    textUnderlineOffset: 3,
  },
  footer: {
    textAlign: "center",
    fontSize: 11,
    color: "rgba(255,255,255,0.18)",
    marginTop: 8,
  },
  modalOverlay: {
    position: "fixed",
    inset: 0,
    background: "rgba(0,0,0,0.78)",
    backdropFilter: "blur(8px)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    zIndex: 9999,
    animation: "down1FadeIn 0.25s ease",
  },
  modalCard: {
    background: "linear-gradient(160deg,#1A0B2E,#0F0820)",
    border: "1px solid rgba(239,68,68,0.4)",
    borderRadius: 22,
    padding: "28px 26px",
    maxWidth: 440,
    width: "100%",
    color: "#fff",
    fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
    boxShadow: "0 20px 80px rgba(239,68,68,0.25)",
  },
  welcomeCard: {
    border: "1px solid rgba(249,115,22,0.5)",
    boxShadow: "0 20px 80px rgba(249,115,22,0.3)",
    textAlign: "center",
  },
  welcomeEmoji: {
    fontSize: 56,
    marginBottom: 8,
  },
  welcomeTitle: {
    fontSize: 24,
    fontWeight: 900,
    margin: 0,
    marginBottom: 12,
    background: "linear-gradient(90deg,#f97316,#ef4444)",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent",
    lineHeight: 1.25,
  },
  welcomeText: {
    fontSize: 14,
    color: "rgba(255,255,255,0.7)",
    margin: 0,
    marginBottom: 12,
  },
  welcomePriceRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    marginBottom: 14,
    flexWrap: "wrap" as const,
  },
  welcomeExpire: {
    fontSize: 13,
    color: "#fdba74",
    fontWeight: 700,
    margin: 0,
    marginBottom: 22,
  },
  welcomeBtn: {
    width: "100%",
    background: "linear-gradient(90deg,#f97316,#ef4444)",
    border: "none",
    borderRadius: 14,
    padding: "18px",
    fontSize: 15,
    fontWeight: 900,
    color: "#fff",
    cursor: "pointer",
    fontFamily: "inherit",
    boxShadow: "0 8px 28px rgba(239,68,68,0.45)",
    letterSpacing: "0.02em",
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 900,
    margin: 0,
    marginBottom: 14,
    color: "#fca5a5",
    lineHeight: 1.3,
  },
  modalLede: {
    fontSize: 14,
    color: "rgba(255,255,255,0.7)",
    margin: 0,
    marginBottom: 14,
    lineHeight: 1.6,
  },
  modalList: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    marginBottom: 24,
    display: "flex",
    flexDirection: "column",
    gap: 8,
    fontSize: 13.5,
    color: "rgba(255,255,255,0.75)",
  },
  modalPrimary: {
    width: "100%",
    background: "linear-gradient(90deg,#f97316,#ef4444)",
    border: "none",
    borderRadius: 14,
    padding: "16px 18px",
    fontSize: 15,
    fontWeight: 900,
    color: "#fff",
    cursor: "pointer",
    fontFamily: "inherit",
    marginBottom: 10,
    boxShadow: "0 6px 24px rgba(239,68,68,0.45)",
  },
  modalSecondary: {
    width: "100%",
    background: "transparent",
    border: "none",
    fontSize: 12.5,
    color: "rgba(255,255,255,0.4)",
    cursor: "pointer",
    fontFamily: "inherit",
    fontWeight: 600,
    padding: "8px 12px",
    textDecoration: "underline",
    textUnderlineOffset: 3,
  },
};
