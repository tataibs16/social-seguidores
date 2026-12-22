import { useState, useEffect, useCallback } from "react";

interface PlanEntry {
  name: string;
  slug: string;
  followers: string;
  bonus: string;
  total: string;
  adjText: string;
  oldPrice: string;
  price: string;
  wasPrice: string;
  couponSoldOut: boolean;
  couponLabel: string;
  features: string[];
  buttonText: string;
  checkoutLink: string;
  hidden: boolean;
  isPopular: boolean;
  bestOffer: boolean;
  isComparison: boolean;
  up5Plans: string[];
  up6Plans: string[];
  upsell02Plans: string[];
  peakerrTotal: number;
  peakerrDelivery?: number;
  peakerrBonus?: number;
}

type FrontType = "normal" | "niche" | "likes" | "views" | "upsell02";
const FRONT_TYPES: FrontType[] = ["normal", "niche", "likes", "views", "upsell02"];
const FRONT_LABELS: Record<FrontType, string> = {
  normal: "Followers — Normal",
  niche: "Followers — Niche",
  likes: "Likes",
  views: "Views",
  upsell02: "Niche Upsell",
};

const PLAN_CARD_CSS = `
.opc-preview-wrap { --card-bg: rgba(255,255,255,0.04); --card-border: rgba(255,255,255,0.09); --radius: 16px; --grad: linear-gradient(135deg,#ec4899,#8b5cf6); --pink: #ec4899; --orange: #f97316; --text: #fff; --text-muted: rgba(255,255,255,0.7); font-family: 'Plus Jakarta Sans', system-ui, sans-serif; }
.opc-grid { display: grid; grid-template-columns: repeat(auto-fill,minmax(240px,1fr)); gap: 20px; padding: 24px 0; }
.opc-card { background: var(--card-bg); border: 2px solid var(--card-border); border-radius: var(--radius); padding: 24px 20px; display: flex; flex-direction: column; position: relative; transition: all .3s; cursor: default; }
.opc-card.popular { border-color: var(--pink); background: linear-gradient(135deg,rgba(236,72,153,.05),rgba(139,92,246,.05)); box-shadow: 0 0 32px rgba(217,70,239,.3); transform: scale(1.03); }
.opc-card.best-offer { border-color: var(--orange); background: linear-gradient(135deg,rgba(249,115,22,.05),rgba(236,72,153,.04)); box-shadow: 0 8px 40px rgba(249,115,22,.18); }
.opc-card.hidden-plan { opacity: 0.4; }
.opc-badge { position: absolute; top: -13px; left: 50%; transform: translateX(-50%); background: var(--grad); color: #fff; font-size: .72rem; font-weight: 800; padding: 4px 14px; border-radius: 50px; white-space: nowrap; text-transform: uppercase; letter-spacing: .5px; }
.opc-card.best-offer .opc-badge { background: linear-gradient(135deg,#F97316,#FB923C); }
.opc-name { font-size: .9rem; font-weight: 800; color: var(--text-muted); text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; }
.opc-bonus { display: inline-block; background: linear-gradient(90deg,#16a34a,#22c55e); color: #fff; font-size: .68rem; font-weight: 800; letter-spacing: .04em; padding: 3px 10px; border-radius: 999px; margin-bottom: 6px; text-transform: uppercase; }
.opc-followers { font-size: 1.7rem; font-weight: 900; color: var(--text); line-height: 1.1; margin-bottom: 2px; }
.opc-followers span { font-size: .9rem; font-weight: 700; color: var(--text-muted); }
.opc-sub { font-size: .72rem; color: var(--text-muted); font-weight: 600; margin-bottom: 5px; opacity: .8; }
.opc-oldprice { font-size: .85rem; color: var(--text-muted); text-decoration: line-through; margin-bottom: 3px; font-weight: 600; }
.opc-price { font-size: 1.7rem; font-weight: 900; background: var(--grad); -webkit-background-clip: text; -webkit-text-fill-color: transparent; margin-bottom: 14px; line-height: 1; }
.opc-card.best-offer .opc-price { background: linear-gradient(135deg,#F97316,#FB923C); -webkit-background-clip: text; }
.opc-price-white { font-size: 1.7rem; font-weight: 900; color: #fff; margin-bottom: 14px; line-height: 1; }
.opc-coupon-off { background: #f97316; color: #fff; border-radius: 6px; padding: 2px 8px; font-size: 10px; font-weight: 800; letter-spacing: .3px; display: inline-block; margin-bottom: 4px; }
.opc-coupon-label { background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.14); color: rgba(255,255,255,.65); border-radius: 6px; padding: 3px 8px; font-size: 9px; font-weight: 700; display: inline-block; margin-bottom: 6px; }
.opc-coupon-label.last { background: rgba(180,30,30,.25); border-color: rgba(240,80,80,.4); color: #f87171; }
.opc-soldout { display: inline-flex; align-items: center; gap: 5px; background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.12); border-radius: 6px; padding: 3px 9px; font-size: 10px; font-weight: 700; color: #f87171; margin-bottom: 8px; }
.opc-features { list-style: none; margin-bottom: 16px; flex: 1; display: flex; flex-direction: column; gap: 6px; padding: 0; }
.opc-features li { display: flex; align-items: center; gap: 6px; font-size: .82rem; font-weight: 600; color: var(--text-muted); }
.opc-features li::before { content: '✓'; width: 18px; height: 18px; background: rgba(34,197,94,.12); color: #22c55e; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: .7rem; font-weight: 900; flex-shrink: 0; line-height: 18px; text-align: center; }
.opc-activity { display: flex; align-items: center; gap: 6px; font-size: .72rem; color: rgba(255,255,255,.45); margin-bottom: 10px; }
.opc-activity-dot { width: 6px; height: 6px; background: #22c55e; border-radius: 50%; flex-shrink: 0; animation: opcdot 1.4s ease-in-out infinite; }
@keyframes opcdot { 0%,100%{opacity:1;} 50%{opacity:.3;} }
.opc-btn { display: block; width: 100%; text-align: center; background: var(--grad); color: #fff; font-size: .88rem; font-weight: 800; padding: 11px; border-radius: 50px; border: none; cursor: default; }
.opc-card.best-offer .opc-btn { background: linear-gradient(135deg,#F97316,#FB923C); }
.opc-hidden-tag { position: absolute; top: 8px; right: 8px; background: rgba(255,255,255,.1); border: 1px solid rgba(255,255,255,.18); color: rgba(255,255,255,.5); font-size: 9px; font-weight: 700; padding: 2px 7px; border-radius: 20px; }
`;

function PlanCardPreview({ plan }: { plan: PlanEntry }) {
  const extraClass = plan.isPopular ? " popular" : plan.bestOffer ? " best-offer" : "";
  const hiddenClass = plan.hidden ? " hidden-plan" : "";
  const isLast = plan.couponLabel?.includes("LAST");
  const showBonus = plan.name !== "Starter" && plan.name !== "Growth";
  const adjText = plan.adjText || (!plan.couponSoldOut ? `Pay for ${plan.followers} · Get ${plan.total} total` : "");
  const btnText = plan.buttonText || "Get my followers in 24h →";

  return (
    <div className={`opc-card${extraClass}${hiddenClass}`}>
      {plan.hidden && <div className="opc-hidden-tag">HIDDEN</div>}
      {plan.isPopular && <div className="opc-badge">⭐ MOST POPULAR</div>}
      {plan.bestOffer && <div className="opc-badge">🔥 BEST DEAL</div>}
      <div className="opc-name">{plan.name}</div>
      {showBonus && <div className="opc-bonus">🎁 +{plan.bonus} FREE bonus</div>}
      <div className="opc-followers">{plan.total} <span>Followers</span></div>
      {adjText && <div className="opc-sub">{adjText}</div>}
      {plan.couponSoldOut ? (
        <>
          {plan.wasPrice && (
            <div style={{ fontSize: ".72rem", color: "rgba(255,255,255,.38)", fontWeight: 400, marginBottom: 2, textDecoration: "line-through" }}>
              Was {plan.wasPrice} with coupon
            </div>
          )}
          <div className="opc-price-white">{plan.price}</div>
          <div className="opc-soldout">✕ COUPON SOLD OUT</div>
        </>
      ) : (
        <>
          <div className="opc-oldprice">{plan.oldPrice}</div>
          <div className="opc-price">{plan.price}</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start", marginBottom: 8 }}>
            <span className="opc-coupon-off">-50% OFF</span>
            {plan.couponLabel && (
              <span className={`opc-coupon-label${isLast ? " last" : ""}`}>🎟️ {plan.couponLabel}</span>
            )}
          </div>
        </>
      )}
      <ul className="opc-features">
        {plan.features.map((f, i) => <li key={i}>{f}</li>)}
      </ul>
      <div className="opc-activity">
        <span className="opc-activity-dot" />
        <span>Last purchased 4 minutes ago</span>
      </div>
      <button className="opc-btn">{btnText}</button>
    </div>
  );
}

const fieldLabel: React.CSSProperties = { fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,.5)", textTransform: "uppercase", letterSpacing: .5, marginBottom: 4, display: "block" };
const fieldInput: React.CSSProperties = { width: "100%", background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.12)", borderRadius: 8, padding: "8px 10px", color: "#fff", fontSize: 13, fontFamily: "inherit", boxSizing: "border-box" };
const checkRow: React.CSSProperties = { display: "flex", alignItems: "center", gap: 8, marginBottom: 6 };
const checkLabel: React.CSSProperties = { fontSize: 13, color: "rgba(255,255,255,.75)", fontWeight: 600 };

function getBaseDelivery(plan: PlanEntry): number {
  if (typeof plan.peakerrDelivery === "number" && Number.isFinite(plan.peakerrDelivery)) {
    return plan.peakerrDelivery;
  }
  if (typeof plan.peakerrTotal === "number" && Number.isFinite(plan.peakerrTotal)) {
    const savedBonus = typeof plan.peakerrBonus === "number" && Number.isFinite(plan.peakerrBonus)
      ? plan.peakerrBonus
      : 0;
    return Math.max(0, plan.peakerrTotal - savedBonus);
  }
  return 0;
}

const UP5_OPTIONS = [
  { id: "likes-6k", label: "6k Likes" },
  { id: "likes-10k", label: "10k Likes" },
  { id: "likes-40k", label: "40k Likes" },
  { id: "likes-100k", label: "100k Likes" },
];
const UP6_OPTIONS = [
  { id: "views-6k", label: "6k Views" },
  { id: "views-10k", label: "10k Views" },
  { id: "views-40k", label: "40k Views" },
  { id: "views-100k", label: "100k Views" },
];
const UPSELL02_OPTIONS = [
  { id: "Authority", label: "Authority" },
  { id: "Scale", label: "Scale" },
  { id: "Dominance", label: "Dominance" },
  { id: "Ultimate", label: "Ultimate" },
];

function PlanEditor({
  plan, index, expanded, onToggle, onChange, showUpsellRouting,
}: {
  plan: PlanEntry;
  index: number;
  expanded: boolean;
  onToggle: () => void;
  onChange: (updated: PlanEntry) => void;
  showUpsellRouting: boolean;
}) {
  const set = <K extends keyof PlanEntry>(key: K, val: PlanEntry[K]) =>
    onChange({ ...plan, [key]: val });
  const baseDelivery = getBaseDelivery(plan);

  const toggleArr = (key: "up5Plans" | "up6Plans" | "upsell02Plans", id: string) => {
    const arr = (plan[key] as string[]) ?? [];
    set(key, (arr.includes(id) ? arr.filter(x => x !== id) : [...arr, id]) as PlanEntry[typeof key]);
  };

  const tagBadge = plan.isPopular
    ? <span style={{ background: "rgba(217,70,239,.2)", color: "#e879f9", border: "1px solid rgba(217,70,239,.35)", borderRadius: 6, padding: "1px 8px", fontSize: 10, fontWeight: 700 }}>MOST POPULAR</span>
    : plan.bestOffer
      ? <span style={{ background: "rgba(249,115,22,.2)", color: "#fb923c", border: "1px solid rgba(249,115,22,.35)", borderRadius: 6, padding: "1px 8px", fontSize: 10, fontWeight: 700 }}>BEST DEAL</span>
      : null;

  const statusBadge = plan.hidden
    ? <span style={{ background: "rgba(255,255,255,.08)", color: "rgba(255,255,255,.4)", border: "1px solid rgba(255,255,255,.12)", borderRadius: 6, padding: "1px 8px", fontSize: 10, fontWeight: 700 }}>HIDDEN</span>
    : <span style={{ background: "rgba(34,197,94,.12)", color: "#4ade80", border: "1px solid rgba(34,197,94,.25)", borderRadius: 6, padding: "1px 8px", fontSize: 10, fontWeight: 700 }}>VISIBLE</span>;

  return (
    <div style={{ border: "1px solid rgba(255,255,255,.1)", borderRadius: 12, overflow: "hidden", marginBottom: 8 }}>
      <div
        onClick={onToggle}
        style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 18px", cursor: "pointer", background: expanded ? "rgba(255,255,255,.06)" : "rgba(255,255,255,.02)", userSelect: "none" }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: "#fff" }}>
            #{index + 1} {plan.name}
          </span>
          <span style={{ fontSize: 12, color: "rgba(255,255,255,.45)" }}>{plan.total} followers · {plan.price}</span>
          {tagBadge}
          {statusBadge}
        </div>
        <span style={{ color: "rgba(255,255,255,.4)", fontSize: 14 }}>{expanded ? "▲" : "▼"}</span>
      </div>

      {expanded && (
        <div style={{ padding: "20px 18px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          <div style={{ gridColumn: "1/-1", display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 4 }}>
            <label style={checkRow}>
              <input type="checkbox" checked={!plan.hidden} onChange={e => set("hidden", !e.target.checked)} />
              <span style={checkLabel}>Visible on front</span>
            </label>
            <label style={checkRow}>
              <input type="checkbox" checked={plan.isPopular} onChange={e => set("isPopular", e.target.checked)} />
              <span style={checkLabel}>⭐ MOST POPULAR tag</span>
            </label>
            <label style={checkRow}>
              <input type="checkbox" checked={plan.bestOffer} onChange={e => set("bestOffer", e.target.checked)} />
              <span style={checkLabel}>🔥 BEST DEAL tag</span>
            </label>
            <label style={checkRow}>
              <input type="checkbox" checked={plan.isComparison} onChange={e => set("isComparison", e.target.checked)} />
              <span style={checkLabel}>📊 Comparison plan</span>
            </label>
            <label style={checkRow}>
              <input type="checkbox" checked={plan.couponSoldOut} onChange={e => set("couponSoldOut", e.target.checked)} />
              <span style={checkLabel}>Coupon sold out</span>
            </label>
          </div>

          <div>
            <label style={fieldLabel}>Plan title</label>
            <input style={fieldInput} value={plan.name} onChange={e => set("name", e.target.value)} />
          </div>
          <div>
            <label style={fieldLabel}>Pay-for quantity (offer copy)</label>
            <input style={fieldInput} value={plan.followers} onChange={e => set("followers", e.target.value)} placeholder="e.g. 5,000" />
            <div style={{ fontSize: 10, color: "rgba(255,255,255,.35)", marginTop: 4 }}>Used only in “Pay for X · Get Y total” copy. Does not control Peakerr delivery.</div>
          </div>
          <div>
            <label style={fieldLabel}>Bonus followers</label>
            <input style={fieldInput} value={plan.bonus} onChange={e => set("bonus", e.target.value)} placeholder="e.g. 500" />
          </div>
          <div>
            <label style={fieldLabel}>Offer total (displayed)</label>
            <input style={fieldInput} value={plan.total} onChange={e => set("total", e.target.value)} placeholder="e.g. 10,000" />
            <div style={{ fontSize: 10, color: "rgba(255,255,255,.35)", marginTop: 4 }}>Main quantity promised in the offer card. Delivery is configured separately below.</div>
          </div>
          <div style={{ gridColumn: "1/-1" }}>
            <label style={fieldLabel}>Adjacent text (below total) — leave empty for auto</label>
            <input style={fieldInput} value={plan.adjText} onChange={e => set("adjText", e.target.value)} placeholder={`Pay for ${plan.followers} · Get ${plan.total} total`} />
          </div>
          <div>
            <label style={fieldLabel}>Crossed-out price</label>
            <input style={fieldInput} value={plan.oldPrice} onChange={e => set("oldPrice", e.target.value)} placeholder="e.g. $79.90" />
          </div>
          <div>
            <label style={fieldLabel}>Main price</label>
            <input style={fieldInput} value={plan.price} onChange={e => set("price", e.target.value)} placeholder="e.g. $39.90" />
          </div>
          <div>
            <label style={fieldLabel}>Was price (when coupon sold out)</label>
            <input style={fieldInput} value={plan.wasPrice} onChange={e => set("wasPrice", e.target.value)} placeholder="e.g. $14.90" />
          </div>
          <div>
            <label style={fieldLabel}>Coupon label (empty = none)</label>
            <input style={fieldInput} value={plan.couponLabel} onChange={e => set("couponLabel", e.target.value)} placeholder="e.g. 8 COUPONS LEFT" />
          </div>
          <div style={{ gridColumn: "1/-1" }}>
            <label style={fieldLabel}>Button text (leave empty for default)</label>
            <input style={fieldInput} value={plan.buttonText} onChange={e => set("buttonText", e.target.value)} placeholder="Get my followers in 24h →" />
          </div>
          <div style={{ gridColumn: "1/-1" }}>
            <label style={fieldLabel}>Checkout link (button URL)</label>
            <input style={fieldInput} value={plan.checkoutLink} onChange={e => set("checkoutLink", e.target.value)} placeholder="https://go.centerpag.com/..." />
          </div>

          {/* ── Peakerr Delivery ── */}
          <div style={{ gridColumn: "1/-1", marginTop: 4, padding: "14px 16px", background: "rgba(16,185,129,.06)", border: "1px solid rgba(16,185,129,.2)", borderRadius: 10 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "rgba(16,185,129,.9)", textTransform: "uppercase", letterSpacing: .5, marginBottom: 12 }}>
              🚀 Peakerr Delivery
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div>
                <label style={fieldLabel}>Plan slug (order identifier)</label>
                <input style={{ ...fieldInput, fontFamily: "monospace" }} value={plan.slug ?? ""} onChange={e => set("slug", e.target.value)} placeholder="e.g. 10k" />
                <div style={{ fontSize: 10, color: "rgba(255,255,255,.35)", marginTop: 4 }}>Must match the slug registered in the backend (2k, 6k, 10k, 20k, 40k, 100k, 200k, 400k, 1M)</div>
              </div>
              <div>
                <label style={fieldLabel}>Base delivery to Peakerr</label>
                <input
                  style={fieldInput}
                  type="number"
                  min={0}
                  value={baseDelivery}
                  onChange={e => {
                    const delivery = Number(e.target.value);
                    onChange({ ...plan, peakerrDelivery: delivery, peakerrTotal: delivery + (plan.peakerrBonus ?? 0) });
                  }}
                  placeholder="e.g. 100000"
                />
                <div style={{ fontSize: 10, color: "rgba(255,255,255,.35)", marginTop: 4 }}>Main quantity sent to Peakerr before the delivery bonus.</div>
              </div>
              <div>
                <label style={fieldLabel}>Delivery bonus to Peakerr</label>
                <input
                  style={fieldInput}
                  type="number"
                  min={0}
                  value={plan.peakerrBonus ?? 0}
                  onChange={e => {
                    const bonus = Number(e.target.value);
                    onChange({ ...plan, peakerrDelivery: baseDelivery, peakerrBonus: bonus, peakerrTotal: baseDelivery + bonus });
                  }}
                  placeholder="e.g. 5000"
                />
                <div style={{ fontSize: 10, color: "rgba(255,255,255,.35)", marginTop: 4 }}>Additional quantity sent to Peakerr as a bonus.</div>
              </div>
            </div>
            <div style={{ marginTop: 10, fontSize: 12, color: "rgba(255,255,255,.72)" }}>
              Total sent to Peakerr: <strong style={{ color: "#6ee7b7" }}>{(baseDelivery + (plan.peakerrBonus ?? 0)).toLocaleString()}</strong>
            </div>
          </div>
          <div style={{ gridColumn: "1/-1" }}>
            <label style={fieldLabel}>Benefits checklist (one per line)</label>
            <textarea
              style={{ ...fieldInput, height: 110, resize: "vertical" }}
              value={plan.features.join("\n")}
              onChange={e => set("features", e.target.value.split("\n"))}
              onBlur={e => set("features", e.target.value.split("\n").filter(f => f.trim()))}
            />
          </div>

          {/* ── Upsell Routing ── */}
          {showUpsellRouting && (
            <div style={{ gridColumn: "1/-1", marginTop: 8, padding: "14px 16px", background: "rgba(139,92,246,.06)", border: "1px solid rgba(139,92,246,.18)", borderRadius: 10 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "rgba(139,92,246,.9)", textTransform: "uppercase", letterSpacing: .5, marginBottom: 12 }}>
                🎯 Upsell Routing — which plans to show (empty = show all)
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,.55)", marginBottom: 6 }}>/up5 — Likes</div>
                  <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                    {UP5_OPTIONS.map(o => (
                      <label key={o.id} style={checkRow}>
                        <input type="checkbox" checked={(plan.up5Plans ?? []).includes(o.id)} onChange={() => toggleArr("up5Plans", o.id)} />
                        <span style={checkLabel}>{o.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,.55)", marginBottom: 6 }}>/up6 — Video Views</div>
                  <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                    {UP6_OPTIONS.map(o => (
                      <label key={o.id} style={checkRow}>
                        <input type="checkbox" checked={(plan.up6Plans ?? []).includes(o.id)} onChange={() => toggleArr("up6Plans", o.id)} />
                        <span style={checkLabel}>{o.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,.55)", marginBottom: 6 }}>/upsell02 — Niche Followers</div>
                  <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                    {UPSELL02_OPTIONS.map(o => (
                      <label key={o.id} style={checkRow}>
                        <input type="checkbox" checked={(plan.upsell02Plans ?? []).includes(o.id)} onChange={() => toggleArr("upsell02Plans", o.id)} />
                        <span style={checkLabel}>{o.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface AdminOffersProps {
  adminPassword: string;
}

export default function AdminOffers({ adminPassword }: AdminOffersProps) {
  const [frontType, setFrontType] = useState<FrontType>("normal");
  const [plansByFront, setPlansByFront] = useState<Record<FrontType, PlanEntry[] | null>>({
    normal: null,
    niche: null,
    likes: null,
    views: null,
    upsell02: null,
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);

  const activePlans = plansByFront[frontType];

  const fetchConfig = useCallback(async () => {
    setLoading(true);
    try {
      const responses = await Promise.all(
        FRONT_TYPES.map((type) => fetch(`/api/admin/plan-config?frontType=${type}`)),
      );
      if (responses.some((response) => !response.ok)) throw new Error("Failed to load plan config");
      const data = await Promise.all(responses.map((response) => response.json() as Promise<{ plans: PlanEntry[] }>));
      setPlansByFront({
        normal: data[0].plans,
        niche: data[1].plans,
        likes: data[2].plans,
        views: data[3].plans,
        upsell02: data[4].plans,
      });
    } catch {
      setSaveMsg("Failed to load plan config.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void fetchConfig(); }, [fetchConfig]);

  const handleChange = (index: number, updated: PlanEntry) => {
    setPlansByFront((previous) => {
      const current = previous[frontType];
      if (!current) return previous;
      const next = [...current];
      next[index] = updated;
      if (updated.isPopular) next.forEach((plan, planIndex) => { if (planIndex !== index) next[planIndex] = { ...plan, isPopular: false }; });
      if (updated.bestOffer) next.forEach((plan, planIndex) => { if (planIndex !== index) next[planIndex] = { ...plan, bestOffer: false }; });
      if (updated.isComparison) next.forEach((plan, planIndex) => { if (planIndex !== index) next[planIndex] = { ...plan, isComparison: false }; });
      return { ...previous, [frontType]: next };
    });
    setSaveMsg(null);
  };

  const handleSave = async () => {
    if (!activePlans) return;
    setSaving(true);
    setSaveMsg(null);
    try {
      const res = await fetch("/api/admin/plan-config", {
        method: "PUT",
        headers: { "Content-Type": "application/json", "x-admin-password": adminPassword },
        body: JSON.stringify({ frontType, plans: activePlans }),
      });
      if (!res.ok) throw new Error("Save failed");
      setSaveMsg("Saved! Changes are now live on the front.");
    } catch {
      setSaveMsg("Error saving. Check your connection.");
    } finally {
      setSaving(false);
    }
  };

  const tabBtn = (ft: FrontType, label: string) => (
    <button
      onClick={() => { setFrontType(ft); setExpanded(null); }}
      style={{
        padding: "8px 18px", fontSize: 13, fontWeight: frontType === ft ? 700 : 600,
        color: frontType === ft ? "#fff" : "rgba(255,255,255,.55)",
        background: frontType === ft ? "rgba(236,72,153,.12)" : "transparent",
        border: `1px solid ${frontType === ft ? "rgba(236,72,153,.4)" : "rgba(255,255,255,.1)"}`,
        borderRadius: 8, cursor: "pointer", fontFamily: "inherit",
      }}
    >{label}</button>
  );

  return (
    <div style={{ padding: "0 0 60px" }}>
      <style>{PLAN_CARD_CSS}</style>

      {/* Header + sub-tabs */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, marginBottom: 24 }}>
        <div>
          <h2 style={{ color: "#fff", fontSize: 18, fontWeight: 800, margin: 0 }}>🎯 Offers Editor</h2>
          <p style={{ color: "rgba(255,255,255,.45)", fontSize: 13, margin: "4px 0 0" }}>Edit plan cards shown on the front. Changes go live immediately after saving.</p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {tabBtn("normal", "👥 Followers")}
          {tabBtn("niche", "🎯 Niche Followers")}
          {tabBtn("likes", "❤️ Likes")}
          {tabBtn("views", "👁️ Views")}
          {tabBtn("upsell02", "🎯 Niche Upsell")}
          <button
            onClick={() => void fetchConfig()}
            style={{ padding: "8px 14px", fontSize: 12, fontWeight: 600, color: "rgba(255,255,255,.6)", background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.1)", borderRadius: 8, cursor: "pointer", fontFamily: "inherit" }}
          >↻ Reload</button>
        </div>
      </div>

      {/* Save bar */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20, padding: "14px 18px", background: "rgba(255,255,255,.03)", border: "1px solid rgba(255,255,255,.08)", borderRadius: 12 }}>
        <button
          onClick={() => void handleSave()}
          disabled={saving || !activePlans}
          style={{ padding: "10px 28px", fontSize: 14, fontWeight: 800, color: "#fff", background: "linear-gradient(135deg,#ec4899,#8b5cf6)", border: "none", borderRadius: 10, cursor: saving ? "default" : "pointer", opacity: saving ? .7 : 1, fontFamily: "inherit" }}
        >{saving ? "Saving…" : `💾 Save ${FRONT_LABELS[frontType]}`}</button>
        {saveMsg && (
          <span style={{ fontSize: 13, fontWeight: 600, color: saveMsg.startsWith("Saved") ? "#4ade80" : "#f87171" }}>{saveMsg}</span>
        )}
        <span style={{ marginLeft: "auto", fontSize: 12, color: "rgba(255,255,255,.35)" }}>Editing: {FRONT_LABELS[frontType]}</span>
      </div>

      {loading && (
        <div style={{ textAlign: "center", padding: 48, color: "rgba(255,255,255,.4)", fontSize: 14 }}>Loading plan config…</div>
      )}

      {!loading && activePlans && (
        <>
          {/* Plan editors */}
          <div style={{ marginBottom: 40 }}>
            <h3 style={{ color: "rgba(255,255,255,.6)", fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, marginBottom: 12 }}>
              {activePlans.length} plans — click a plan to expand and edit
            </h3>
            {activePlans.map((plan, i) => (
              <PlanEditor
                key={i}
                plan={plan}
                index={i}
                expanded={expanded === i}
                onToggle={() => setExpanded(expanded === i ? null : i)}
                onChange={updated => handleChange(i, updated)}
                showUpsellRouting={frontType === "normal" || frontType === "niche"}
              />
            ))}
          </div>

          {/* Live preview */}
          <div>
            <h3 style={{ color: "rgba(255,255,255,.6)", fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, marginBottom: 4 }}>
              Live Preview
            </h3>
            <p style={{ color: "rgba(255,255,255,.35)", fontSize: 12, marginBottom: 0 }}>Updates in real time as you edit. Hidden plans show faded.</p>
            <div className="opc-preview-wrap">
              <div className="opc-grid">
                {activePlans.map((plan, i) => (
                  <PlanCardPreview key={i} plan={plan} />
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
