import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { Modal, plans } from "../App";
import { track } from "../lib/tracking";

type Plan = (typeof plans)[number];

const COLORS = {
  bgTop: "#0F0820",
  bgBottom: "#1A0B2E",
  card: "rgba(255,255,255,0.04)",
  cardBorder: "rgba(139,92,246,0.18)",
  text: "#FFFFFF",
  textMuted: "rgba(255,255,255,0.65)",
  textDim: "rgba(255,255,255,0.45)",
  orange: "#F97316",
  violet: "#A855F7",
  pink: "#EC4899",
  green: "#22C55E",
  gold: "#FACC15",
};

const GRAD_BTN =
  "linear-gradient(90deg, #A855F7 0%, #EC4899 50%, #F97316 100%)";
const GRAD_TEXT =
  "linear-gradient(90deg, #C084FC 0%, #F472B6 45%, #FB923C 100%)";

const FONT_STACK =
  '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

// White-label plan: same slug/checkout/total as the public Starter (2k),
// only the name is overridden so the modal headline reads "Method + 2K"
// instead of "Starter". planToSlug() derives "2k" from plan.total, so the
// API still receives planSlug:"2k" — i.e. the real product is unchanged.
function buildWhitePlan(): Plan {
  const base = plans[0];
  return { ...base, name: "Growth Method + 2K Followers" };
}

// Stamp utm_content="white_landing" so /admin can identify orders that
// came from this funnel without changing the backend. We MERGE with any
// existing UTMs (e.g. real ad attribution from utm_source=facebook) rather
// than overwriting them — paid traffic must keep its source/medium/campaign
// for ROAS tracking; we just add `utm_content` as a funnel marker.
function tagWhiteLandingUtm(): void {
  try {
    if (typeof window === "undefined") return;
    const KEY = "vy_utm";
    const raw = window.localStorage.getItem(KEY);
    let merged: Record<string, string> = {};
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          Object.entries(parsed as Record<string, unknown>).forEach(([k, v]) => {
            if (typeof v === "string" && v.length > 0) merged[k] = v;
          });
        }
      } catch {
        /* ignore corrupted blob */
      }
    }
    if (!merged.utm_source) merged.utm_source = "white_landing";
    if (!merged.utm_campaign) merged.utm_campaign = "growth_method";
    merged.utm_content = "white_landing";
    const json = JSON.stringify(merged);
    window.localStorage.setItem(KEY, json);
    try {
      window.sessionStorage.setItem(KEY, json);
    } catch {
      /* ignore */
    }
  } catch {
    /* tracking must never break UX */
  }
}

function useCountdown(initialSeconds: number): string {
  const [secondsLeft, setSecondsLeft] = useState(initialSeconds);
  useEffect(() => {
    const id = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);
  const m = Math.floor(secondsLeft / 60);
  const s = secondsLeft % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const TESTIMONIALS = [
  {
    name: "Sarah K.",
    role: "Content Creator",
    text:
      "I went from 487 to 2,500 followers in less than 2 days. The method just works.",
    initials: "SK",
    color: "#EC4899",
  },
  {
    name: "Marcus J.",
    role: "Lifestyle blogger",
    text:
      "Best investment I ever made for my Instagram. Wish I had this 2 years ago.",
    initials: "MJ",
    color: "#A855F7",
  },
  {
    name: "Amanda R.",
    role: "Small business owner",
    text:
      "Finally something that delivers what it promises. Highly recommended.",
    initials: "AR",
    color: "#F97316",
  },
];

const WHATS_INSIDE = [
  'The exact "shortcut" creators use to grow fast',
  "Why posting more often DOESN'T work (and what does)",
  "How to make Instagram's algorithm work FOR you",
  "The 24-hour follower acceleration framework",
  "Includes 2,000 verified followers as your kickstart",
];

const STATS = [
  { icon: "🚀", value: "12,847", label: "creators served" },
  { icon: "⭐", value: "4.9/5", label: "average rating" },
  { icon: "⏱️", value: "24h", label: "avg delivery" },
  { icon: "💰", value: "$7.90", label: "one-time" },
];

const FAQ = [
  {
    q: "Will the method actually work for me?",
    a: "The strategy works for any account size. The 2,000 follower kickstart guarantees you start growing immediately.",
  },
  {
    q: "When will I receive my followers?",
    a: "Within 24 hours of purchase, automatically delivered to your account.",
  },
  {
    q: "Do I need to give my Instagram password?",
    a: "No. We never ask for your password. Only your public username (@).",
  },
  {
    q: "Is this safe for my account?",
    a: "Yes. Followers are real and active accounts. We use organic-pattern delivery.",
  },
  {
    q: "Can I get a refund?",
    a: "Yes. 30-day refill guarantee — if any followers drop, we replace them for free.",
  },
];

const LIVE_FEED_ENTRIES = [
  "Marcos from São Paulo just started · 2 min ago",
  "Emma from Los Angeles unlocked the method · 4 min ago",
  "Diego from Madrid just joined · 7 min ago",
  "Priya from London started growing · 11 min ago",
];

export default function White(): ReactElement {
  const [activePlan, setActivePlan] = useState<Plan | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [feedIndex, setFeedIndex] = useState(0);
  const countdown = useCountdown(4 * 60 + 59);
  const whitePlan = useMemo(buildWhitePlan, []);
  const viewedRef = useRef(false);

  // One-shot setup on mount: title/meta, UTM stamp, view event.
  useEffect(() => {
    if (viewedRef.current) return;
    viewedRef.current = true;

    const prevTitle = document.title;
    document.title =
      "The Instagram Growth Method · 2,000 Followers in 24h";
    const metaDesc = document.querySelector('meta[name="description"]');
    const prevDesc = metaDesc?.getAttribute("content") ?? null;
    if (metaDesc) {
      metaDesc.setAttribute(
        "content",
        "The hidden method 12,847 creators use to grow on Instagram. Get 2,000 real followers in 24 hours.",
      );
    }

    tagWhiteLandingUtm();
    track("white_page_viewed");

    return () => {
      document.title = prevTitle;
      if (metaDesc && prevDesc !== null) {
        metaDesc.setAttribute("content", prevDesc);
      }
    };
  }, []);

  // Rotate the live activity feed every 5s.
  useEffect(() => {
    const id = window.setInterval(() => {
      setFeedIndex((i) => (i + 1) % LIVE_FEED_ENTRIES.length);
    }, 5000);
    return () => window.clearInterval(id);
  }, []);

  // Body scroll lock while modal is open — same pattern as App.tsx so the
  // background page doesn't scroll behind the modal on iOS.
  useEffect(() => {
    if (activePlan) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prev;
      };
    }
    return;
  }, [activePlan]);

  function openCheckout(location: string): void {
    track("white_cta_clicked", { location });
    track("white_modal_opened", { location });
    setActivePlan(whitePlan);
  }

  function closeCheckout(): void {
    setActivePlan(null);
  }

  return (
    <div style={pageStyles.root}>
      {/* Sticky urgency bar */}
      <div style={pageStyles.urgencyBar}>
        <span style={{ fontWeight: 700 }}>🔥 LAUNCH OFFER ENDS IN</span>
        <span style={pageStyles.countdownPill}>{countdown}</span>
        <span style={pageStyles.urgencyHint}>· price doubles after</span>
      </div>

      <div style={pageStyles.container}>
        {/* Hero */}
        <header style={pageStyles.hero}>
          <div style={pageStyles.eyebrow}>
            INSTAGRAM GROWTH METHOD · 2026 EDITION
          </div>
          <h1 style={pageStyles.headline}>
            The{" "}
            <span style={pageStyles.headlineGradient}>
              "Hidden Method"
            </span>{" "}
            creators are using to get{" "}
            <span style={pageStyles.headlineGradient}>
              2,000 real followers in 24 hours
            </span>{" "}
            <br />
            <span style={pageStyles.headlineSmall}>
              (without posting a single reel)
            </span>
          </h1>
          <p style={pageStyles.subhead}>
            A simple step-by-step strategy that bypasses Instagram's algorithm —
            already used by <strong style={{ color: COLORS.text }}>12,847 creators</strong> worldwide.
          </p>

          <div style={pageStyles.liveFeed} aria-live="polite">
            <span style={pageStyles.liveDot} />
            {LIVE_FEED_ENTRIES[feedIndex]}
          </div>
        </header>

        {/* Sales-letter style explanation of the method */}
        <section style={pageStyles.salesLetter}>
          <h2 style={pageStyles.salesLetterTitle}>
            Here's exactly how the method works
          </h2>

          <p style={pageStyles.salesLetterLead}>
            Most creators believe the secret to growing on Instagram is{" "}
            <em>posting more</em>. More reels. More stories. More hashtags.
            They burn out chasing an algorithm that simply doesn't reward them —
            because Instagram's algorithm doesn't push accounts that look small.
            It pushes accounts that look <strong style={{ color: COLORS.text }}>already trusted</strong>.
          </p>

          <p style={pageStyles.salesLetterBody}>
            That's the whole game. The algorithm uses follower count as a shortcut
            for credibility. New accounts get buried. Accounts with social proof
            get amplified. After studying 12,847 creators, we found the pattern
            that breaks this loop — and it's the same one every fast-growing
            account uses, whether they admit it or not.
          </p>

          <div style={pageStyles.stepGrid}>
            <div style={pageStyles.stepCard}>
              <div style={pageStyles.stepBadge}>1</div>
              <div style={pageStyles.stepHeading}>Trigger the trust signal</div>
              <p style={pageStyles.stepBody}>
                You give your profile an immediate kickstart of 2,000 real,
                active followers. Not bots. Not ghosts. Real accounts that
                Instagram treats as legitimate social proof — the exact thing
                the algorithm is looking for before it decides to show your
                content to strangers.
              </p>
            </div>

            <div style={pageStyles.stepCard}>
              <div style={pageStyles.stepBadge}>2</div>
              <div style={pageStyles.stepHeading}>
                Unlock the algorithm's "push" mode
              </div>
              <p style={pageStyles.stepBody}>
                Once your account crosses the trust threshold, Instagram starts
                pushing your reels and posts to the Explore page automatically.
                Your reach multiplies. Your engagement rate climbs. Strangers
                start finding you on their own. This usually happens within the
                first 48 hours after delivery.
              </p>
            </div>

            <div style={pageStyles.stepCard}>
              <div style={pageStyles.stepBadge}>3</div>
              <div style={pageStyles.stepHeading}>
                Compound your growth (the easy part)
              </div>
              <p style={pageStyles.stepBody}>
                With the algorithm working <em>for</em> you, every post you make
                from here on out reaches a wider audience. You'll see new
                organic followers stack on top of your kickstart — and the
                bigger you get, the faster Instagram pushes you. That's why
                accounts either explode or stay stuck. The method puts you on
                the explosion side.
              </p>
            </div>
          </div>

          <div style={pageStyles.salesLetterClosing}>
            <p style={pageStyles.salesLetterBody}>
              The whole thing takes <strong style={{ color: COLORS.text }}>under 24 hours</strong> to
              kick in, requires <strong style={{ color: COLORS.text }}>zero passwords</strong>, and
              works on any niche — fashion, fitness, food, business, lifestyle.
              You don't need to change how you post. You don't need to learn
              new tricks. You just need to flip the trust signal on, the same
              way the top 1% of creators already did.
            </p>
            <p style={pageStyles.salesLetterCTA}>
              Below is what's included when you unlock the method today.
            </p>
          </div>
        </section>

        {/* What's inside */}
        <section style={pageStyles.section}>
          <h2 style={pageStyles.sectionTitle}>What's inside the method:</h2>
          <ul style={pageStyles.checkList}>
            {WHATS_INSIDE.map((item) => (
              <li key={item} style={pageStyles.checkItem}>
                <span style={pageStyles.checkIcon}>✅</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Mentor */}
        <section style={pageStyles.mentorCard}>
          <div style={pageStyles.mentorAvatar} aria-hidden>
            LM
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={pageStyles.mentorName}>
              Meet your mentor: Lucas Martins
            </div>
            <div style={pageStyles.mentorRole}>
              Instagram Growth Strategist · Worked with 12,847 creators
            </div>
            <p style={pageStyles.mentorQuote}>
              "I spent 6 years figuring out exactly what makes Instagram's
              algorithm push your account. This method is the result —
              no fluff, no theory, just what actually works."
            </p>
          </div>
        </section>

        {/* Testimonials */}
        <section style={pageStyles.section}>
          <h2 style={pageStyles.sectionTitle}>What creators are saying</h2>
          <div style={pageStyles.testimonialGrid}>
            {TESTIMONIALS.map((t) => (
              <div key={t.name} style={pageStyles.testimonialCard}>
                <div style={pageStyles.testimonialStars}>★★★★★</div>
                <p style={pageStyles.testimonialText}>"{t.text}"</p>
                <div style={pageStyles.testimonialAuthor}>
                  <div
                    style={{
                      ...pageStyles.testimonialAvatar,
                      background: t.color,
                    }}
                    aria-hidden
                  >
                    {t.initials}
                  </div>
                  <div>
                    <div style={pageStyles.testimonialName}>{t.name}</div>
                    <div style={pageStyles.testimonialRole}>{t.role}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Stats */}
        <section style={pageStyles.statsRow}>
          {STATS.map((s) => (
            <div key={s.label} style={pageStyles.statCell}>
              <div style={pageStyles.statIcon}>{s.icon}</div>
              <div style={pageStyles.statValue}>{s.value}</div>
              <div style={pageStyles.statLabel}>{s.label}</div>
            </div>
          ))}
        </section>

        {/* Main offer */}
        <OfferCard
          variant="primary"
          onCta={() => openCheckout("primary_offer")}
        />

        {/* FAQ */}
        <section style={pageStyles.section}>
          <h2 style={pageStyles.sectionTitle}>Frequently asked questions</h2>
          <div style={pageStyles.faqList}>
            {FAQ.map((item, i) => {
              const open = openFaq === i;
              return (
                <div key={item.q} style={pageStyles.faqItem}>
                  <button
                    type="button"
                    style={pageStyles.faqQuestion}
                    onClick={() => setOpenFaq(open ? null : i)}
                    aria-expanded={open}
                  >
                    <span style={{ flex: 1, textAlign: "left" }}>
                      <span style={{ marginRight: 8 }}>❓</span>
                      {item.q}
                    </span>
                    <span style={pageStyles.faqChevron}>{open ? "−" : "+"}</span>
                  </button>
                  {open && (
                    <div style={pageStyles.faqAnswer}>
                      <span style={{ marginRight: 8 }}>✅</span>
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Final CTA */}
        <OfferCard
          variant="compact"
          onCta={() => openCheckout("final_offer")}
        />

        {/* Disclaimer */}
        <footer style={pageStyles.footer}>
          <p style={pageStyles.disclaimer}>
            This product includes 2,000 verified Instagram followers as part of the package.
            Results vary based on individual account activity and content quality.
            By purchasing, you agree to our Terms of Service.
          </p>
          <p style={pageStyles.poweredBy}>powered by Follow-me</p>
        </footer>
      </div>

      {/* Reuse the production checkout modal — same flow, same backend,
          same Perfect Pay redirect. The override on plan.name is purely
          cosmetic (modal headline); planSlug stays "2k". */}
      <Modal
        plan={activePlan}
        onClose={closeCheckout}
        ctx={null}
        onSubmitted={({ planSlug, preorderId }) => {
          track("white_modal_completed", {
            plan_slug: planSlug,
            preorder_id: preorderId,
          });
        }}
      />
    </div>
  );
}

function OfferCard({
  variant,
  onCta,
}: {
  variant: "primary" | "compact";
  onCta: () => void;
}): ReactElement {
  const isPrimary = variant === "primary";
  return (
    <section
      style={{
        ...pageStyles.offerCard,
        ...(isPrimary ? pageStyles.offerCardPrimary : pageStyles.offerCardCompact),
      }}
    >
      <div style={pageStyles.offerRibbon}>
        🔥 SPECIAL LAUNCH PRICE — TODAY ONLY
      </div>
      <h3 style={pageStyles.offerTitle}>
        THE INSTAGRAM GROWTH METHOD
      </h3>
      <div style={pageStyles.offerKicker}>
        + 2,000 verified followers (kickstart bonus)
      </div>

      <div style={pageStyles.priceRow}>
        <span style={pageStyles.priceOld}>Regular price: $97</span>
        <span style={pageStyles.priceNew}>Today only: $7.90</span>
      </div>

      {isPrimary && (
        <ul style={pageStyles.offerList}>
          <li style={pageStyles.offerListItem}>✓ Complete growth method</li>
          <li style={pageStyles.offerListItem}>
            ✓ 2,000 real followers delivered in 24h
          </li>
          <li style={pageStyles.offerListItem}>✓ 30-day refill guarantee</li>
          <li style={pageStyles.offerListItem}>✓ No password required</li>
          <li style={pageStyles.offerListItem}>✓ Lifetime access</li>
        </ul>
      )}

      <button
        type="button"
        style={pageStyles.ctaButton}
        onClick={onCta}
      >
        GET INSTANT ACCESS — $7.90
      </button>

      <div style={pageStyles.trustRow}>
        <span>🔒 Secure checkout</span>
        <span>·</span>
        <span>⚡ Instant delivery</span>
        <span>·</span>
        <span>🛡️ 30-day refill guarantee</span>
      </div>
    </section>
  );
}

const pageStyles: Record<string, React.CSSProperties> = {
  root: {
    minHeight: "100vh",
    background: `linear-gradient(180deg, ${COLORS.bgTop} 0%, ${COLORS.bgBottom} 100%)`,
    color: COLORS.text,
    fontFamily: FONT_STACK,
    paddingBottom: 48,
    overflowX: "hidden",
  },
  urgencyBar: {
    position: "sticky",
    top: 0,
    zIndex: 50,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    flexWrap: "wrap",
    padding: "10px 16px",
    background: "linear-gradient(90deg, #B91C1C 0%, #F97316 100%)",
    color: "#FFF8EB",
    fontSize: 14,
    fontWeight: 600,
    letterSpacing: 0.2,
    boxShadow: "0 4px 18px rgba(249,115,22,0.35)",
  },
  countdownPill: {
    background: "rgba(0,0,0,0.32)",
    padding: "4px 12px",
    borderRadius: 999,
    fontFamily: '"JetBrains Mono", monospace',
    fontWeight: 700,
    fontSize: 15,
    letterSpacing: 1,
  },
  urgencyHint: {
    fontWeight: 500,
    opacity: 0.85,
  },
  container: {
    maxWidth: 760,
    margin: "0 auto",
    padding: "32px 18px 0",
  },
  hero: {
    textAlign: "center",
    paddingTop: 8,
    paddingBottom: 24,
  },
  eyebrow: {
    display: "inline-block",
    color: COLORS.orange,
    fontSize: 12,
    fontWeight: 800,
    letterSpacing: 1.4,
    background: "rgba(249,115,22,0.10)",
    border: "1px solid rgba(249,115,22,0.35)",
    padding: "6px 12px",
    borderRadius: 999,
    marginBottom: 22,
  },
  headline: {
    fontSize: "clamp(30px, 6.4vw, 52px)",
    fontWeight: 900,
    lineHeight: 1.08,
    letterSpacing: -0.5,
    margin: "0 0 18px",
  },
  headlineGradient: {
    background: GRAD_TEXT,
    WebkitBackgroundClip: "text",
    backgroundClip: "text",
    color: "transparent",
    WebkitTextFillColor: "transparent",
  },
  headlineSmall: {
    fontSize: "clamp(16px, 3.4vw, 22px)",
    fontWeight: 600,
    color: COLORS.textMuted,
    letterSpacing: 0,
  },
  subhead: {
    fontSize: "clamp(15px, 2.6vw, 18px)",
    lineHeight: 1.5,
    color: COLORS.textMuted,
    margin: "0 auto 18px",
    maxWidth: 600,
  },
  liveFeed: {
    display: "inline-flex",
    alignItems: "center",
    gap: 8,
    padding: "8px 14px",
    background: "rgba(34,197,94,0.10)",
    border: "1px solid rgba(34,197,94,0.30)",
    borderRadius: 999,
    fontSize: 13,
    color: "#A7F3D0",
    fontWeight: 500,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: "50%",
    background: COLORS.green,
    boxShadow: "0 0 0 4px rgba(34,197,94,0.20)",
    animation: "pulse 1.6s infinite",
  },
  salesLetter: {
    margin: "16px 0 36px",
    padding: "26px 22px",
    background:
      "linear-gradient(180deg, rgba(139,92,246,0.08) 0%, rgba(15,8,32,0.55) 100%)",
    border: `1px solid ${COLORS.cardBorder}`,
    borderRadius: 18,
  },
  salesLetterTitle: {
    fontSize: "clamp(22px, 4.4vw, 30px)",
    fontWeight: 800,
    letterSpacing: -0.3,
    margin: "0 0 18px",
    background: GRAD_TEXT,
    WebkitBackgroundClip: "text",
    backgroundClip: "text",
    color: "transparent",
    WebkitTextFillColor: "transparent",
  },
  salesLetterLead: {
    fontSize: 16,
    lineHeight: 1.6,
    color: "rgba(255,255,255,0.88)",
    margin: "0 0 16px",
  },
  salesLetterBody: {
    fontSize: 15,
    lineHeight: 1.65,
    color: COLORS.textMuted,
    margin: "0 0 16px",
  },
  stepGrid: {
    display: "grid",
    gap: 14,
    margin: "22px 0",
  },
  stepCard: {
    background: COLORS.card,
    border: `1px solid ${COLORS.cardBorder}`,
    borderRadius: 14,
    padding: "18px 18px 16px",
    position: "relative",
  },
  stepBadge: {
    width: 36,
    height: 36,
    borderRadius: "50%",
    background: GRAD_BTN,
    color: "#FFF",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 16,
    fontWeight: 800,
    marginBottom: 10,
    boxShadow: "0 6px 18px rgba(139,92,246,0.45)",
  },
  stepHeading: {
    fontSize: 17,
    fontWeight: 800,
    color: COLORS.text,
    marginBottom: 8,
    letterSpacing: -0.2,
  },
  stepBody: {
    fontSize: 14,
    lineHeight: 1.55,
    color: COLORS.textMuted,
    margin: 0,
  },
  salesLetterClosing: {
    marginTop: 8,
  },
  salesLetterCTA: {
    fontSize: 15,
    fontWeight: 700,
    color: COLORS.text,
    margin: "10px 0 0",
    textAlign: "center",
    letterSpacing: 0.1,
  },
  section: {
    margin: "32px 0",
  },
  sectionTitle: {
    fontSize: "clamp(22px, 4vw, 30px)",
    fontWeight: 800,
    margin: "0 0 18px",
    letterSpacing: -0.3,
  },
  checkList: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "grid",
    gap: 12,
  },
  checkItem: {
    display: "flex",
    alignItems: "flex-start",
    gap: 12,
    background: COLORS.card,
    border: `1px solid ${COLORS.cardBorder}`,
    borderRadius: 12,
    padding: "14px 16px",
    fontSize: 16,
    fontWeight: 500,
    lineHeight: 1.4,
  },
  checkIcon: {
    fontSize: 18,
    flexShrink: 0,
    lineHeight: 1.4,
  },
  mentorCard: {
    display: "flex",
    gap: 18,
    alignItems: "flex-start",
    background:
      "linear-gradient(135deg, rgba(139,92,246,0.10) 0%, rgba(236,72,153,0.06) 100%)",
    border: `1px solid ${COLORS.cardBorder}`,
    borderRadius: 18,
    padding: 22,
    margin: "32px 0",
  },
  mentorAvatar: {
    width: 72,
    height: 72,
    borderRadius: "50%",
    flexShrink: 0,
    background: GRAD_BTN,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 24,
    fontWeight: 800,
    color: "#FFF",
    letterSpacing: 1,
  },
  mentorName: {
    fontSize: 18,
    fontWeight: 800,
    marginBottom: 4,
  },
  mentorRole: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginBottom: 10,
  },
  mentorQuote: {
    fontSize: 15,
    lineHeight: 1.55,
    color: "rgba(255,255,255,0.82)",
    fontStyle: "italic",
    margin: 0,
  },
  testimonialGrid: {
    display: "grid",
    gap: 14,
    gridTemplateColumns: "1fr",
  },
  testimonialCard: {
    background: COLORS.card,
    border: `1px solid ${COLORS.cardBorder}`,
    borderRadius: 14,
    padding: 18,
  },
  testimonialStars: {
    color: COLORS.gold,
    fontSize: 15,
    letterSpacing: 2,
    marginBottom: 10,
  },
  testimonialText: {
    fontSize: 15,
    lineHeight: 1.55,
    color: "rgba(255,255,255,0.88)",
    margin: "0 0 14px",
  },
  testimonialAuthor: {
    display: "flex",
    alignItems: "center",
    gap: 12,
  },
  testimonialAvatar: {
    width: 40,
    height: 40,
    borderRadius: "50%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 13,
    fontWeight: 800,
    color: "#FFF",
    flexShrink: 0,
  },
  testimonialName: {
    fontSize: 14,
    fontWeight: 700,
  },
  testimonialRole: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  statsRow: {
    display: "grid",
    gridTemplateColumns: "repeat(2, 1fr)",
    gap: 12,
    margin: "32px 0",
  },
  statCell: {
    background: COLORS.card,
    border: `1px solid ${COLORS.cardBorder}`,
    borderRadius: 12,
    padding: "16px 12px",
    textAlign: "center",
  },
  statIcon: {
    fontSize: 22,
    marginBottom: 4,
  },
  statValue: {
    fontSize: 22,
    fontWeight: 800,
    background: GRAD_TEXT,
    WebkitBackgroundClip: "text",
    backgroundClip: "text",
    color: "transparent",
    WebkitTextFillColor: "transparent",
  },
  statLabel: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: 500,
    marginTop: 2,
  },
  offerCard: {
    borderRadius: 22,
    padding: "26px 22px",
    margin: "36px 0",
    background:
      "linear-gradient(180deg, rgba(139,92,246,0.12) 0%, rgba(15,8,32,0.65) 100%)",
    border: "1.5px solid rgba(236,72,153,0.45)",
    boxShadow:
      "0 30px 90px -30px rgba(139,92,246,0.55), inset 0 1px 0 rgba(255,255,255,0.08)",
    position: "relative",
  },
  offerCardPrimary: {},
  offerCardCompact: {
    padding: "22px 20px",
  },
  offerRibbon: {
    display: "inline-block",
    background: "linear-gradient(90deg, #F97316 0%, #DC2626 100%)",
    color: "#FFF",
    padding: "6px 14px",
    borderRadius: 999,
    fontSize: 12,
    fontWeight: 800,
    letterSpacing: 0.6,
    marginBottom: 14,
  },
  offerTitle: {
    fontSize: "clamp(22px, 4.2vw, 28px)",
    fontWeight: 900,
    letterSpacing: -0.3,
    margin: "0 0 6px",
  },
  offerKicker: {
    fontSize: 15,
    color: COLORS.textMuted,
    marginBottom: 18,
  },
  priceRow: {
    display: "flex",
    flexDirection: "column",
    gap: 4,
    padding: "14px 16px",
    background: "rgba(0,0,0,0.28)",
    borderRadius: 12,
    marginBottom: 18,
  },
  priceOld: {
    fontSize: 13,
    color: COLORS.textDim,
    textDecoration: "line-through",
  },
  priceNew: {
    fontSize: 22,
    fontWeight: 800,
    background: GRAD_TEXT,
    WebkitBackgroundClip: "text",
    backgroundClip: "text",
    color: "transparent",
    WebkitTextFillColor: "transparent",
  },
  offerList: {
    listStyle: "none",
    margin: "0 0 20px",
    padding: 0,
    display: "grid",
    gap: 8,
  },
  offerListItem: {
    fontSize: 15,
    color: "rgba(255,255,255,0.88)",
    fontWeight: 500,
  },
  ctaButton: {
    display: "block",
    width: "100%",
    padding: "18px 20px",
    border: "none",
    borderRadius: 14,
    background: GRAD_BTN,
    color: "#FFF",
    fontFamily: FONT_STACK,
    fontSize: 17,
    fontWeight: 800,
    letterSpacing: 0.4,
    cursor: "pointer",
    boxShadow:
      "0 18px 40px -10px rgba(236,72,153,0.55), 0 4px 12px rgba(139,92,246,0.35)",
    transition: "transform 0.15s ease, box-shadow 0.15s ease",
  },
  trustRow: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 10,
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 14,
  },
  faqList: {
    display: "grid",
    gap: 10,
  },
  faqItem: {
    background: COLORS.card,
    border: `1px solid ${COLORS.cardBorder}`,
    borderRadius: 12,
    overflow: "hidden",
  },
  faqQuestion: {
    width: "100%",
    background: "transparent",
    border: "none",
    color: COLORS.text,
    padding: "16px 18px",
    fontSize: 15,
    fontWeight: 600,
    fontFamily: FONT_STACK,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: 12,
    textAlign: "left",
  },
  faqChevron: {
    fontSize: 22,
    color: COLORS.violet,
    fontWeight: 400,
    width: 22,
    textAlign: "center",
    flexShrink: 0,
  },
  faqAnswer: {
    padding: "0 18px 18px",
    fontSize: 14,
    color: COLORS.textMuted,
    lineHeight: 1.55,
  },
  footer: {
    marginTop: 48,
    paddingTop: 24,
    borderTop: "1px solid rgba(255,255,255,0.08)",
    textAlign: "center",
  },
  disclaimer: {
    fontSize: 12,
    color: COLORS.textDim,
    lineHeight: 1.55,
    margin: "0 auto 12px",
    maxWidth: 580,
  },
  poweredBy: {
    fontSize: 11,
    color: "rgba(255,255,255,0.30)",
    letterSpacing: 1.4,
    fontWeight: 600,
    textTransform: "uppercase",
    margin: 0,
  },
};
