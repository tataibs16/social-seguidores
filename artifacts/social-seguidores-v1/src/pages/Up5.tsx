import { useEffect, useRef, useState } from "react";
import { track } from "../lib/tracking";
import { usePageTracking } from "../hooks/use-page-tracking";
import { appendUtmsToPath } from "../lib/utm-storage";

const NO_PATH = "/up6";

/* ─── Plan definitions ─────────────────────────────────────────────── */
const PLANS = [
  {
    id: "likes-6k",
    label: "KNOWN",
    qty: 6000,
    qtyLabel: "6,000",
    bonus: 500,
    originalPrice: 55.8,
    price: 27.9,
    checkoutCode: "PPU38CQC8RF",
    planName: "Known — 6,000 Likes",
    priceNum: 27.9,
    popular: false,
  },
  {
    id: "likes-10k",
    label: "SMALL INFLUENCER",
    qty: 10000,
    qtyLabel: "10,000",
    bonus: 1000,
    originalPrice: 75.8,
    price: 37.9,
    checkoutCode: "PPU38CQC8RH",
    planName: "Small Influencer — 10,000 Likes",
    priceNum: 37.9,
    popular: true,
  },
  {
    id: "likes-40k",
    label: "LOCAL CELEBRITY",
    qty: 40000,
    qtyLabel: "40,000",
    bonus: 4000,
    originalPrice: 235.8,
    price: 117.9,
    checkoutCode: "PPU38CQC8RI",
    planName: "Local Celebrity — 40,000 Likes",
    priceNum: 117.9,
    popular: false,
  },
  {
    id: "likes-100k",
    label: "DIGITAL INFLUENCER",
    qty: 100000,
    qtyLabel: "100,000",
    bonus: 10000,
    originalPrice: 595.8,
    price: 297.9,
    checkoutCode: "PPU38CQC8RD",
    planName: "Digital Influencer — 100,000 Likes",
    priceNum: 297.9,
    popular: false,
  },
];

export default function Up5() {
  usePageTracking();
  const [selectedPlan, setSelectedPlan] = useState<(typeof PLANS)[0] | null>(
    null,
  );
  const [showModal, setShowModal] = useState(false);
  const [postLink, setPostLink] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [activePlans, setActivePlans] = useState(PLANS);
  const postLinkRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    track("up5_viewed");
  }, []);

  useEffect(() => {
    async function applyCentralOffers() {
      try {
        const purchasedPlan = localStorage.getItem("vy_purchased_plan");
        const [routingResponse, offersResponse] = await Promise.all([
          fetch("/api/plan-config?frontType=normal"),
          fetch("/api/plan-config?frontType=likes"),
        ]);
        const routingData = routingResponse.ok
          ? ((await routingResponse.json()) as {
              plans: Array<{ name: string; up5Plans?: string[] }>;
            })
          : null;
        const offersData = offersResponse.ok
          ? ((await offersResponse.json()) as {
              plans: Array<{
                slug: string;
                name: string;
                total: string;
                bonus: string;
                oldPrice: string;
                price: string;
                checkoutLink: string;
                hidden: boolean;
                isPopular: boolean;
              }>;
            })
          : null;
        const offersBySlug = new Map(
          offersData?.plans.map((plan) => [plan.slug, plan]),
        );
        let nextPlans = PLANS.map((plan) => {
          const config = offersBySlug.get(plan.id);
          if (!config) return plan;
          const price =
            Number(config.price.replace(/[^0-9.]/g, "")) || plan.price;
          return {
            ...plan,
            label: config.name.toUpperCase(),
            qty: Number(config.total.replace(/[^0-9]/g, "")) || plan.qty,
            qtyLabel: config.total || plan.qtyLabel,
            bonus: Number(config.bonus.replace(/[^0-9]/g, "")) || plan.bonus,
            originalPrice:
              Number(config.oldPrice.replace(/[^0-9.]/g, "")) ||
              plan.originalPrice,
            price,
            priceNum: price,
            checkoutCode:
              config.checkoutLink.split("/").filter(Boolean).pop() ||
              plan.checkoutCode,
            planName: `${config.name} — ${config.total} Likes`,
            popular: config.isPopular,
          };
        }).filter((plan) => !offersBySlug.get(plan.id)?.hidden);
        if (nextPlans.length === 0) nextPlans = PLANS;
        const purchasedConfig = routingData?.plans.find(
          (plan) => plan.name.toLowerCase() === purchasedPlan,
        );
        const allowed = purchasedConfig?.up5Plans ?? [];
        if (allowed.length > 0)
          nextPlans = nextPlans.filter((plan) => allowed.includes(plan.id));
        if (nextPlans.length > 0) setActivePlans(nextPlans);
      } catch {
        /* keep defaults */
      }
    }
    void applyCentralOffers();
  }, []);

  // Lock body scroll when modal is open
  useEffect(() => {
    if (showModal) {
      document.body.style.overflow = "hidden";
      setTimeout(() => postLinkRef.current?.focus(), 300);
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [showModal]);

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
    if (
      !link.startsWith("https://www.instagram.com/") &&
      !link.startsWith("https://instagram.com/")
    ) {
      setError(
        "Enter a valid Instagram post link (https://www.instagram.com/p/...)",
      );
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
      const data = (await res.json()) as {
        ok?: boolean;
        orderId?: string;
        redirectUrl?: string;
        error?: string;
      };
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
        } catch {
          /* ignore */
        }
      }
      window.location.href = url.toString();
    } catch {
      setError("Network error. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <div className="flash boost boost--likes">
      <header className="boost-nav">
        <strong className="flash-brand">
          <i aria-hidden="true" />
          Insta Flash
        </strong>
        <span>Optional add-on</span>
      </header>
      <main>
        <section className="boost-hero">
          <div className="boost-art" aria-hidden="true" />
          <div>
            <span className="boost-tag">Instagram · Posts</span>
            <h1>
              Instagram
              <br />
              <em>Likes</em>
            </h1>
            <p>
              Choose a likes package for one public post. You’ll add the post
              link in the next step.
            </p>
          </div>
        </section>
        <div className="boost-heading">
          <h2>Choose your package</h2>
          <a
            href={appendUtmsToPath(NO_PATH)}
            onClick={() => track("up5_declined")}
          >
            Skip offer →
          </a>
        </div>
        <div className="boost-grid">
          {activePlans.map((plan) => (
            <button
              key={plan.id}
              type="button"
              className={
                "boost-card up5-card" + (plan.popular ? " featured" : "")
              }
              onClick={() => openModal(plan)}
            >
              {plan.popular && <span className="boost-flag">Most popular</span>}
              <span className="boost-label">{plan.label}</span>
              <span className="boost-qty">{plan.qtyLabel}</span>
              <span className="boost-unit">Likes</span>
              {plan.bonus > 0 && (
                <span className="boost-bonus">
                  +{plan.bonus.toLocaleString("en-US")} bonus
                </span>
              )}
              <span className="boost-price">
                {plan.originalPrice > plan.price && (
                  <s>${plan.originalPrice.toFixed(2)}</s>
                )}
                <b>${plan.price.toFixed(2)}</b>
              </span>
              <span className="boost-cta">
                Select <span aria-hidden="true">→</span>
              </span>
            </button>
          ))}
        </div>
        <footer>
          No password required <span>·</span> One public post
        </footer>
      </main>
      {showModal && selectedPlan && (
        <dialog
          className="boost-modal"
          aria-labelledby="boost-title"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={closeModal}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div>
            <button
              className="boost-close"
              aria-label="Close"
              type="button"
              onClick={closeModal}
            >
              ×
            </button>
            <h2 id="boost-title">Order details</h2>
            <section>
              <div className="boost-art" aria-hidden="true" />
              <div>
                <strong>{selectedPlan.qtyLabel} Likes</strong>
                <small>{selectedPlan.label}</small>
              </div>
              <b>${selectedPlan.price.toFixed(2)}</b>
            </section>
            <label>
              Instagram post link
              <input
                ref={postLinkRef}
                type="url"
                value={postLink}
                onChange={(e) => setPostLink(e.target.value)}
                placeholder="https://www.instagram.com/p/…"
                required
              />
            </label>
            <small>
              Copy the link from the share menu on your public post.
            </small>
            <label>
              Order email
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <button
              className="boost-cta up5-btn"
              type="button"
              onClick={() => void handleSubmit()}
              disabled={submitting}
            >
              {submitting
                ? "Processing…"
                : "Add Likes for $" + selectedPlan.price.toFixed(2) + " →"}
            </button>
          </div>
        </dialog>
      )}
    </div>
  );
}
