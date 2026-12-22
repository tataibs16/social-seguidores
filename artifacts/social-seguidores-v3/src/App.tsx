import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { captureUtmsFromUrl, getStoredUtms, injectFrontParam, appendUtmsToUrl } from "@/lib/utm-storage";
import { track } from "@/lib/tracking";
import { usePageTracking } from "@/hooks/use-page-tracking";

// ─── Plans ────────────────────────────────────────────────────────────────────

interface Plan {
  slug: string; name: string; quantity: number;
  price: number; nichadoPrice: number;
  checkoutLink: string; nichadoCheckoutLink: string;
  tag?: string; bonus?: number; hidden?: boolean;
}

interface EngagementPlan {
  slug: string; name: string; quantity: number;
  price: number; checkoutLink: string;
  tag?: string; bonus?: number; hidden?: boolean;
}

interface RemotePlanConfig {
  slug: string;
  name: string;
  followers: string;
  bonus: string;
  total: string;
  price: string;
  checkoutLink: string;
  hidden: boolean;
  isPopular: boolean;
  bestOffer: boolean;
}

const PLANS: Plan[] = [
  { slug: "6k",   name: "Growth",     quantity: 6000,   price: 29.90,  nichadoPrice: 44.85,  checkoutLink: "https://go.centerpag.com/PPU38CQB5DP", nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQB5E2", tag: "Popular" },
  { slug: "10k",  name: "Pro",        quantity: 10000,  price: 39.90,  nichadoPrice: 59.85,  checkoutLink: "https://go.centerpag.com/PPU38CQB5DQ", nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQB5E3",                   bonus: 500 },
  { slug: "20k",  name: "Authority",  quantity: 20000,  price: 69.90,  nichadoPrice: 104.85, checkoutLink: "https://go.centerpag.com/PPU38CQB5DR", nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQB5E5", tag: "Best Value", bonus: 1000 },
  { slug: "40k",  name: "Influencer", quantity: 40000,  price: 119.90, nichadoPrice: 179.85, checkoutLink: "https://go.centerpag.com/PPU38CQB383",  nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQB5E6",                   bonus: 2500 },
  { slug: "100k", name: "Scale",      quantity: 100000, price: 199.90, nichadoPrice: 299.85, checkoutLink: "https://go.centerpag.com/PPU38CQB5DS", nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQB5E8",                   bonus: 5000 },
  { slug: "200k", name: "Dominance",  quantity: 200000, price: 299.90, nichadoPrice: 449.85, checkoutLink: "https://go.centerpag.com/PPU38CQB5DT", nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQB5EA",                  bonus: 15000 },
  { slug: "400k", name: "Ultimate",   quantity: 400000, price: 499.90, nichadoPrice: 749.85, checkoutLink: "https://go.centerpag.com/PPU38CQB5DU", nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQB5EB",                  bonus: 25000 },
];
const LIKES_PLANS: EngagementPlan[] = [
  { slug: "likes-6k",   name: "Known",             quantity: 6000,   price: 27.90,  checkoutLink: "https://go.centerpag.com/PPU38CQC8RF",                   bonus: 500 },
  { slug: "likes-10k",  name: "Small Influencer",  quantity: 10000,  price: 37.90,  checkoutLink: "https://go.centerpag.com/PPU38CQC8RH", tag: "Popular", bonus: 1000 },
  { slug: "likes-40k",  name: "Local Celebrity",   quantity: 40000,  price: 117.90, checkoutLink: "https://go.centerpag.com/PPU38CQC8RI",                   bonus: 4000 },
  { slug: "likes-100k", name: "Digital Influencer", quantity: 100000, price: 297.90, checkoutLink: "https://go.centerpag.com/PPU38CQC8RD",                  bonus: 10000 },
];

const VIEWS_PLANS: EngagementPlan[] = [
  { slug: "views-6k",   name: "Commercial Actor", quantity: 6000,   price: 27.90,  checkoutLink: "https://go.centerpag.com/PPU38CQC8UQ",                   bonus: 500 },
  { slug: "views-10k",  name: "Promoter",         quantity: 10000,  price: 37.90,  checkoutLink: "https://go.centerpag.com/PPU38CQC90A", tag: "Popular", bonus: 1000 },
  { slug: "views-40k",  name: "Famous",           quantity: 40000,  price: 117.90, checkoutLink: "https://go.centerpag.com/PPU38CQC90F",                   bonus: 4000 },
  { slug: "views-100k", name: "PopStar",          quantity: 100000, price: 297.90, checkoutLink: "https://go.centerpag.com/PPU38CQC90I",                   bonus: 10000 },
];

function getPlansByType(
  type: "followers" | "likes" | "views",
  followerPlans: Plan[] = PLANS,
  likesPlans: EngagementPlan[] = LIKES_PLANS,
  viewsPlans: EngagementPlan[] = VIEWS_PLANS,
) {
  const source = type === "likes" ? likesPlans : type === "views" ? viewsPlans : followerPlans;
  return source.filter((plan) => !plan.hidden).reverse();
}

function findPlanBySlug(
  slug: string,
  followerPlans: Plan[] = PLANS,
  likesPlans: EngagementPlan[] = LIKES_PLANS,
  viewsPlans: EngagementPlan[] = VIEWS_PLANS,
): Plan | EngagementPlan | null {
  return followerPlans.find((plan) => plan.slug === slug)
    ?? likesPlans.find((plan) => plan.slug === slug)
    ?? viewsPlans.find((plan) => plan.slug === slug)
    ?? null;
}

function recommendPlan(
  profileSize: string,
  type: "followers" | "likes" | "views" = "followers",
  followerPlans: Plan[] = PLANS,
  likesPlans: EngagementPlan[] = LIKES_PLANS,
  viewsPlans: EngagementPlan[] = VIEWS_PLANS,
): string {
  let preferred: string;
  if (type === "likes") {
    if (profileSize === "growing")     preferred = "likes-6k";
    else if (profileSize === "emerging") preferred = "likes-10k";
    else preferred = "likes-40k";
    return getPlansByType(type, followerPlans, likesPlans, viewsPlans).find((plan) => plan.slug === preferred)?.slug
      ?? getPlansByType(type, followerPlans, likesPlans, viewsPlans)[0]?.slug
      ?? preferred;
  }
  if (type === "views") {
    if (profileSize === "growing")     preferred = "views-6k";
    else if (profileSize === "emerging") preferred = "views-10k";
    else preferred = "views-40k";
    return getPlansByType(type, followerPlans, likesPlans, viewsPlans).find((plan) => plan.slug === preferred)?.slug
      ?? getPlansByType(type, followerPlans, likesPlans, viewsPlans)[0]?.slug
      ?? preferred;
  }
  if (profileSize === "growing") preferred = "10k";
  else if (profileSize === "emerging") preferred = "40k";
  else if (profileSize === "established") preferred = "100k";
  else if (profileSize === "big") preferred = "400k";
  else preferred = "40k";
  return getPlansByType(type, followerPlans, likesPlans, viewsPlans).find((plan) => plan.slug === preferred)?.slug
    ?? getPlansByType(type, followerPlans, likesPlans, viewsPlans)[0]?.slug
    ?? preferred;
}

function toNumber(value: string | undefined, fallback: number): number {
  const parsed = Number((value ?? "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function planTag(config: RemotePlanConfig): string | undefined {
  if (config.isPopular) return "Popular";
  if (config.bestOffer) return "Best Value";
  return undefined;
}

function buildFollowerPlans(normal: RemotePlanConfig[], niche: RemotePlanConfig[]): Plan[] {
  if (normal.length === 0) return PLANS;
  return normal.map((config) => {
    const fallback = PLANS.find((plan) => plan.slug === config.slug);
    const nicheConfig = niche.find((plan) => plan.slug === config.slug);
    const price = toNumber(config.price, fallback?.price ?? 0);
    return {
      slug: config.slug,
      name: config.name || fallback?.name || config.slug,
      quantity: toNumber(config.total || config.followers, fallback?.quantity ?? 0),
      price,
      nichadoPrice: toNumber(nicheConfig?.price, fallback?.nichadoPrice ?? price),
      checkoutLink: config.checkoutLink || fallback?.checkoutLink || "",
      nichadoCheckoutLink: nicheConfig?.checkoutLink || fallback?.nichadoCheckoutLink || config.checkoutLink || "",
      tag: planTag(config),
      bonus: toNumber(config.bonus, fallback?.bonus ?? 0) || undefined,
      hidden: config.hidden,
    };
  });
}

function buildEngagementPlans(configs: RemotePlanConfig[], fallbackPlans: EngagementPlan[]): EngagementPlan[] {
  if (configs.length === 0) return fallbackPlans;
  return configs.map((config) => {
    const fallback = fallbackPlans.find((plan) => plan.slug === config.slug);
    return {
      slug: config.slug,
      name: config.name || fallback?.name || config.slug,
      quantity: toNumber(config.total || config.followers, fallback?.quantity ?? 0),
      price: toNumber(config.price, fallback?.price ?? 0),
      checkoutLink: config.checkoutLink || fallback?.checkoutLink || "",
      tag: planTag(config),
      bonus: toNumber(config.bonus, fallback?.bonus ?? 0) || undefined,
      hidden: config.hidden,
    };
  });
}

function fmtK(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
  if (n >= 1_000)     return (n / 1_000).toFixed(0) + "K";
  return String(n);
}

// ─── Types ────────────────────────────────────────────────────────────────────

type QuizStep = "welcome" | "q1" | "q2" | "q3" | "capture" | "analyzing" | "result";
type Objective   = "followers" | "likes" | "views";
type ProfileSize = "growing" | "emerging" | "established" | "big";
type ProfileType = "creator" | "business" | "personal";

interface IgProfile {
  username: string;
  full_name?: string;
  profile_pic_url?: string;
  follower_count?: number;
  media_count?: number;
  is_private?: boolean;
  is_verified?: boolean;
  recent_media?: string[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function prePopulateFromUrl() {
  try {
    const p = new URLSearchParams(window.location.search);
    const rawHandle = p.get("instagram_username") ?? p.get("handle") ?? "";
    return { handle: rawHandle.replace(/^@+/, "").trim(), email: p.get("email") ?? "" };
  } catch { return { handle: "", email: "" }; }
}

function sanitizeHandle(raw: string): string {
  const trimmed = raw.trim();
  const m = trimmed.match(/instagram\.com\/([^/?#\s]+)/i);
  return m ? (m[1] ?? trimmed) : trimmed.replace(/^@+/, "");
}

function proxyImg(url: string) {
  return url;
}

function proxyProfilePic(url: string) {
  // Profile-pic CDN URLs are IP-bound to the server that fetched them via HikerAPI.
  // Browsers load from a different IP and get blocked. Route through our proxy,
  // which fetches from the same Replit server IP — returns 200 reliably.
  return `/api/instagram/image-proxy?url=${encodeURIComponent(url)}`;
}

// ─── App ──────────────────────────────────────────────────────────────────────

export default function App() {
  const [step, setStep]               = useState<QuizStep>("welcome");
  const [objective, setObjective]     = useState<Objective | null>(null);
  const [profileSize, setProfileSize] = useState<ProfileSize | null>(null);
  const [profileType, setProfileType] = useState<ProfileType | null>(null);
  const [handle, setHandle]           = useState("");
  const [email, setEmail]             = useState("");
  const [igProfile, setIgProfile]     = useState<IgProfile | null>(null);
  const [captureError, setCaptureError] = useState("");
  const [captureLoading, setCaptureLoading] = useState(false);
  const [orderId, setOrderId]         = useState<string | null>(null);
  const [redirectUrl, setRedirectUrl] = useState<string | null>(null);
  const [selectedPlanSlug, setSelectedPlanSlug] = useState<string | null>(null);
  const [followerPlans, setFollowerPlans] = useState<Plan[]>(PLANS);
  const [likesPlans, setLikesPlans] = useState<EngagementPlan[]>(LIKES_PLANS);
  const [viewsPlans, setViewsPlans] = useState<EngagementPlan[]>(VIEWS_PLANS);

  usePageTracking();

  useEffect(() => {
    captureUtmsFromUrl();
    injectFrontParam("v3");
    const pre = prePopulateFromUrl();
    if (pre.handle) setHandle(pre.handle);
    if (pre.email)  setEmail(pre.email);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadCentralOfferConfig() {
      try {
        const frontTypes = ["normal", "niche", "likes", "views"] as const;
        const responses = await Promise.all(
          frontTypes.map((frontType) => fetch(`/api/plan-config?frontType=${frontType}`)),
        );
        const data = await Promise.all(
          responses.map(async (response) => response.ok
            ? response.json() as Promise<{ plans?: RemotePlanConfig[] }>
            : { plans: [] }),
        );
        if (cancelled) return;
        setFollowerPlans(buildFollowerPlans(data[0].plans ?? [], data[1].plans ?? []));
        setLikesPlans(buildEngagementPlans(data[2].plans ?? [], LIKES_PLANS));
        setViewsPlans(buildEngagementPlans(data[3].plans ?? [], VIEWS_PLANS));
      } catch {
        // Keep the built-in offers available if the central configuration is unavailable.
      }
    }
    void loadCentralOfferConfig();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const eventMap: Partial<Record<QuizStep, string>> = {
      welcome:   "quiz_welcome_viewed",
      q1:        "quiz_step1_viewed",
      q2:        "quiz_step2_viewed",
      q3:        "quiz_step3_viewed",
      capture:   "quiz_capture_viewed",
      analyzing: "quiz_analyzing_viewed",
      result:    "quiz_result_viewed",
    };
    const ev = eventMap[step];
    if (ev) track(ev, { step });
  }, [step]);

  function goNext(from: QuizStep) {
    const order: QuizStep[] = ["welcome","q1","q2","q3","capture","analyzing","result"];
    const i = order.indexOf(from);
    if (i < order.length - 1) setStep(order[i + 1]);
  }

  const progress = step === "q1" ? 25 : step === "q2" ? 50 : step === "q3" ? 75 : step === "capture" ? 95 : 0;
  const stepNum  = step === "q1" ? 1 : step === "q2" ? 2 : step === "q3" ? 3 : step === "capture" ? 4 : 0;
  const showProg = ["q1","q2","q3","capture"].includes(step);

  // ── Proceed to analyzing (fires background requests) ──────────────────────

  function proceedToAnalyzing(cleanHandle: string, cleanEmail: string) {
    setStep("analyzing");
    const recSlug = recommendPlan(profileSize ?? "growing", objective ?? "followers", followerPlans, likesPlans, viewsPlans);
    setSelectedPlanSlug(recSlug);
    const niche: "nichado" | "aleatorio" = profileType === "creator" || profileType === "business" ? "nichado" : "aleatorio";
    const stored = getStoredUtms() ?? {};
    try { const v = document.cookie.match(/(?:^|;\s*)_fbc=([^;]*)/)?.[1]; if (v) stored.fbc = v; } catch { /* ignore */ }
    try { const v = document.cookie.match(/(?:^|;\s*)_fbp=([^;]*)/)?.[1]; if (v) stored.fbp = v; } catch { /* ignore */ }
    const utm = { utm_source: "quiz", front: "v3", ...stored };

    void fetch("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: cleanEmail, instagramUsername: cleanHandle, planSlug: recSlug, utm }),
    }).catch(() => null);

    void fetch("/api/preorders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ instagramUsername: cleanHandle, email: cleanEmail, planSlug: recSlug, niche, utm }),
    }).then(async (r) => {
      const data = await r.json() as { orderId?: string; redirectUrl?: string; error?: string };
      if (r.ok && data.orderId) { setOrderId(data.orderId); setRedirectUrl(data.redirectUrl ?? null); }
    }).catch(() => null);
  }

  // ── Submit capture ─────────────────────────────────────────────────────────

  async function handleCaptureSubmit() {
    setCaptureError("");
    const cleanHandle = sanitizeHandle(handle);
    const cleanEmail  = email.trim().toLowerCase();
    if (!cleanHandle) { setCaptureError("Please enter your Instagram username."); return; }
    if (!/^[a-zA-Z0-9._]{1,30}$/.test(cleanHandle)) {
      setCaptureError("Invalid Instagram username. Only letters, numbers, periods and underscores are allowed (max 30 characters).");
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setCaptureError("Please enter a valid email address."); return;
    }
    setHandle(cleanHandle);
    setCaptureLoading(true);

    const profileData = await fetch(`/api/instagram/profile?username=${encodeURIComponent(cleanHandle)}`)
      .then(async (r) => { if (r.ok) return r.json() as Promise<IgProfile>; return null; })
      .catch(() => null);

    setCaptureLoading(false);

    if (!profileData) {
      setCaptureError(`@${cleanHandle} not found. Check the username or continue anyway.`);
      return;
    }

    setIgProfile(profileData);
    proceedToAnalyzing(cleanHandle, cleanEmail);
  }

  // ── Skip profile check ("Continue anyway") ─────────────────────────────────

  function handleSkipProfileCheck() {
    setCaptureError("");
    proceedToAnalyzing(sanitizeHandle(handle), email.trim().toLowerCase());
  }

  // ── Checkout ───────────────────────────────────────────────────────────────

  const goToCheckout = useCallback(async (slug: string, postLink?: string, nicheOverride?: "nichado" | "aleatorio") => {
    // Engagement plans (likes/views) — create pre-order to store handle + postLink,
    // then redirect with external_reference so the webhook can direct-match and dispatch.
    const engPlan = likesPlans.find((plan) => plan.slug === slug) ?? viewsPlans.find((plan) => plan.slug === slug);
    if (engPlan) {
      try {
        if (!postLink) throw new Error("Post link is required for engagement checkout");
        const cleanEmail = email.trim().toLowerCase();
        const r = await fetch("/api/upsell-post-preorder", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: cleanEmail,
            instagramUsername: sanitizeHandle(handle),
            planSlug: engPlan.slug,
            postLink,
            src: getStoredUtms()?.src,
          }),
        });
        const data = await r.json() as { orderId?: string; redirectUrl?: string };
        if (!r.ok || !data.orderId || !data.redirectUrl) throw new Error("Unable to start checkout");
        const u = new URL(appendUtmsToUrl(data.redirectUrl));
        u.searchParams.set("template", "9");
        u.searchParams.set("post_link", postLink);
        const url = u.toString();
        track("checkout_redirected_to_perfect_pay", { plan: slug, type: "engagement" });
        try { (window as { fbq?: (...args: unknown[]) => void }).fbq?.("track", "InitiateCheckout"); } catch { /* ignore */ }
        try { localStorage.setItem("vy_checkout_price", String(engPlan.price)); } catch { /* ignore */ }
        window.location.href = url;
      } catch {
        setCaptureError("Unable to start checkout. Please try again.");
      }
      return;
    }

    // Followers plan
    const niche: "nichado" | "aleatorio" = nicheOverride ?? (profileType === "creator" || profileType === "business" ? "nichado" : "aleatorio");
    const plan = followerPlans.find((candidate) => candidate.slug === slug); if (!plan) return;
    const recSlug = recommendPlan(profileSize ?? "growing", "followers", followerPlans, likesPlans, viewsPlans);

    let finalId  = orderId;
    let finalUrl = redirectUrl;

    if (slug !== recSlug || !finalId) {
      try {
        const cleanEmail = email.trim().toLowerCase();
        const stored2 = getStoredUtms() ?? {};
        try { const v = document.cookie.match(/(?:^|;\s*)_fbc=([^;]*)/)?.[1]; if (v) stored2.fbc = v; } catch { /* ignore */ }
        try { const v = document.cookie.match(/(?:^|;\s*)_fbp=([^;]*)/)?.[1]; if (v) stored2.fbp = v; } catch { /* ignore */ }
        const utm = { utm_source: "quiz", front: "v3", ...stored2 };
        const r = await fetch("/api/preorders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ instagramUsername: sanitizeHandle(handle), email: cleanEmail, planSlug: slug, niche, utm }),
        });
        const data = await r.json() as { orderId?: string; redirectUrl?: string };
        if (r.ok && data.orderId) { finalId = data.orderId; finalUrl = data.redirectUrl ?? null; }
      } catch { /* secure checkout is blocked below */ }
    }

    if (!finalId || !finalUrl) {
      window.alert("We could not start your secure checkout. Please try again.");
      return;
    }
    let url = appendUtmsToUrl(finalUrl);
    try {
      const u = new URL(url);
      u.searchParams.set("template", "9");
      if (finalId) u.searchParams.set("external_reference", finalId);
      url = u.toString();
    } catch { /* use as-is */ }
    track("checkout_redirected_to_perfect_pay", { plan: slug, type: "followers", niche });
    try { (window as { fbq?: (...args: unknown[]) => void }).fbq?.("track", "InitiateCheckout"); } catch { /* ignore */ }
    const finalPrice = niche === "nichado" ? plan.nichadoPrice : plan.price;
    try { localStorage.setItem("vy_checkout_price", String(finalPrice)); } catch { /* ignore */ }
    window.location.href = url;
  }, [orderId, redirectUrl, profileType, profileSize, handle, email, followerPlans, likesPlans, viewsPlans]);

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="quiz-gradient-bg min-h-screen w-full flex flex-col items-center justify-start px-4 py-6 relative overflow-x-hidden">
      <div className="blob-1" /><div className="blob-2" />

      {showProg && (
        <div className="w-full max-w-sm mb-5 z-10 relative">
          <div className="flex justify-between mb-1">
            <span className="text-xs font-semibold text-[#8b5cf6]">InstaPop Quiz</span>
            <span className="text-xs text-muted-foreground">{stepNum} / 4</span>
          </div>
          <div className="h-1.5 w-full bg-white/60 rounded-full overflow-hidden">
            <div className="quiz-progress-bar h-full" style={{ width: `${progress}%` }} />
          </div>
        </div>
      )}

      <div className="w-full max-w-sm z-10 relative">
        {step === "welcome"   && <WelcomeStep onStart={() => goNext("welcome")} />}
        {step === "q1"        && <Q1Step  value={objective}   onChange={setObjective}   onNext={() => goNext("q1")} />}
        {step === "q2"        && <Q2Step  value={profileSize} onChange={setProfileSize} onNext={() => goNext("q2")} objective={objective} />}
        {step === "q3"        && <Q3Step  value={profileType} onChange={setProfileType} onNext={() => goNext("q3")} />}
        {step === "capture"   && (
          <CaptureStep handle={handle} setHandle={setHandle} email={email} setEmail={setEmail}
            error={captureError} onSubmit={handleCaptureSubmit} loading={captureLoading}
            onSkipProfile={captureError.includes("not found") ? handleSkipProfileCheck : undefined} />
        )}
        {step === "analyzing" && <AnalyzingStep handle={handle} onDone={() => setStep("result")} />}
        {step === "result"    && (
          <ResultStep
            handle={handle} igProfile={igProfile}
            profileSize={profileSize ?? "growing"} profileType={profileType ?? "personal"}
            objective={objective ?? "followers"}
            selectedPlanSlug={selectedPlanSlug ?? recommendPlan(profileSize ?? "growing", objective ?? "followers", followerPlans, likesPlans, viewsPlans)}
            onSelectPlan={setSelectedPlanSlug}
            onCheckout={goToCheckout}
            followerPlans={followerPlans}
            likesPlans={likesPlans}
            viewsPlans={viewsPlans}
            onChangeHandle={() => { setIgProfile(null); setOrderId(null); setRedirectUrl(null); setStep("capture"); }}
          />
        )}
      </div>
    </div>
  );
}

// ─── Welcome ──────────────────────────────────────────────────────────────────

const BASE = import.meta.env.BASE_URL as string; // "/quiz/"
const AVATAR_IMGS = ["avatar1.webp","avatar2.webp","avatar3.jpg","avatar4.webp","avatar5.webp"].map((f) => `${BASE}${f}`);

function WelcomeStep({ onStart }: { onStart: () => void }) {
  return (
    <div className="animate-fade-in-up text-center pt-4">
      {/* Logo */}
      <div className="flex items-center justify-center mb-6">
        <img src={`${BASE}instapop-logo.webp`} alt="InstaPop" className="h-14 w-auto" fetchPriority="high" />
      </div>

      {/* Social proof row: stacked real avatars + stars */}
      <div className="flex items-center justify-center gap-2 mb-4 flex-wrap">
        <div className="flex items-center">
          {AVATAR_IMGS.map((src, i) => (
            <img key={i} src={src} alt=""
              className="w-7 h-7 rounded-full border-2 border-white object-cover flex-shrink-0"
              style={{ marginLeft: i === 0 ? 0 : -8, zIndex: i }} />
          ))}
        </div>
        <div className="flex items-center gap-0.5">
          {[...Array(5)].map((_, i) => (
            <svg key={i} width="13" height="13" viewBox="0 0 24 24" fill="#f59e0b" stroke="none">
              <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" />
            </svg>
          ))}
        </div>
        <span className="text-xs font-semibold text-[#1a1025]">4.9</span>
        <span className="text-xs text-muted-foreground whitespace-nowrap">· 12,400+ customers served</span>
      </div>

      <h1 className="text-[1.7rem] font-extrabold text-[#1a1025] leading-tight mb-3">
        Find your perfect<br />
        <span style={{ background: "linear-gradient(135deg,#ec4899,#8b5cf6)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
          Instagram growth plan
        </span>
      </h1>
      <p className="text-muted-foreground text-sm mb-6 max-w-xs mx-auto">
        Answer 4 quick questions and we'll recommend the exact plan for your profile.
      </p>

      <div className="flex items-center justify-center gap-2 mb-6 flex-wrap">
        {["✓ Real followers", "✓ Safe & guaranteed", "✓ Instant start"].map((t) => (
          <span key={t} className="text-xs font-medium text-[#8b5cf6] bg-purple-50 px-2.5 py-1 rounded-full border border-purple-100 whitespace-nowrap">{t}</span>
        ))}
      </div>

      <button onClick={onStart} className="quiz-btn-gradient w-full py-4 rounded-2xl text-base font-bold shadow-lg">
        Take the free quiz →
      </button>
      <p className="text-xs text-muted-foreground mt-2">Takes less than 1 minute</p>
    </div>
  );
}

// ─── Shared option card ───────────────────────────────────────────────────────

function OptionCard<T extends string>({ opt, selected, onPick }: {
  opt: { value: T; emoji: string; label: string; desc: string };
  selected: boolean; onPick: (v: T) => void;
}) {
  return (
    <button onClick={() => onPick(opt.value)}
      className={`quiz-option-card w-full text-left p-3.5 rounded-2xl border-2 bg-white/80 backdrop-blur-sm flex items-center gap-3 shadow-sm ${selected ? "selected" : "border-[#e5e7eb]"}`}
    >
      <span className="text-2xl flex-shrink-0">{opt.emoji}</span>
      <div className="min-w-0 flex-1">
        <div className="font-bold text-[#1a1025] text-sm leading-tight">{opt.label}</div>
        <div className="text-xs text-muted-foreground mt-0.5 leading-tight">{opt.desc}</div>
      </div>
      {selected && (
        <span className="text-pink-500 flex-shrink-0 ml-auto">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </span>
      )}
    </button>
  );
}

// ─── Q1 ───────────────────────────────────────────────────────────────────────

const OBJECTIVES = [
  { value: "followers" as Objective, emoji: "👥", label: "More Followers",  desc: "Grow your audience & reach" },
  { value: "likes"     as Objective, emoji: "❤️",  label: "More Likes",     desc: "Boost your engagement rate" },
  { value: "views"     as Objective, emoji: "👁️",  label: "More Views",     desc: "Increase video & reel views" },
];

function Q1Step({ value, onChange, onNext }: { value: Objective | null; onChange: (v: Objective) => void; onNext: () => void }) {
  function pick(v: Objective) { onChange(v); setTimeout(onNext, 180); }
  return (
    <div className="animate-fade-in-up">
      <h2 className="text-xl font-extrabold text-[#1a1025] mb-1 text-center">What's your main goal?</h2>
      <p className="text-muted-foreground text-xs text-center mb-5">Choose the result you want most</p>
      <div className="flex flex-col gap-2.5">
        {OBJECTIVES.map((o) => <OptionCard key={o.value} opt={o} selected={value === o.value} onPick={pick} />)}
      </div>
    </div>
  );
}

// ─── Q2 ───────────────────────────────────────────────────────────────────────

const SIZES = [
  { value: "growing"     as ProfileSize, emoji: "🌱", label: "Just starting out",  desc: "0 – 1,000 followers" },
  { value: "emerging"    as ProfileSize, emoji: "🚀", label: "Growing fast",        desc: "1,000 – 10,000 followers" },
  { value: "established" as ProfileSize, emoji: "⭐", label: "Well established",    desc: "10,000 – 100,000 followers" },
  { value: "big"         as ProfileSize, emoji: "👑", label: "Already big",         desc: "100,000+ followers" },
];

function Q2Step({ value, onChange, onNext, objective }: { value: ProfileSize | null; onChange: (v: ProfileSize) => void; onNext: () => void; objective: Objective | null }) {
  function pick(v: ProfileSize) { onChange(v); setTimeout(onNext, 180); }
  const word = objective === "likes" ? "likes" : objective === "views" ? "views" : "followers";
  return (
    <div className="animate-fade-in-up">
      <h2 className="text-xl font-extrabold text-[#1a1025] mb-1 text-center">How big is your profile?</h2>
      <p className="text-muted-foreground text-xs text-center mb-5">We'll match the right {word} boost to your size</p>
      <div className="flex flex-col gap-2.5">
        {SIZES.map((s) => <OptionCard key={s.value} opt={s} selected={value === s.value} onPick={pick} />)}
      </div>
    </div>
  );
}

// ─── Q3 ───────────────────────────────────────────────────────────────────────

const TYPES = [
  { value: "creator"  as ProfileType, emoji: "🎨", label: "Creator / Influencer", desc: "Content, lifestyle, fashion…" },
  { value: "business" as ProfileType, emoji: "🏢", label: "Business / Brand",     desc: "Products, services, or company" },
  { value: "personal" as ProfileType, emoji: "😊", label: "Personal Account",     desc: "My own personal profile" },
];

function Q3Step({ value, onChange, onNext }: { value: ProfileType | null; onChange: (v: ProfileType) => void; onNext: () => void }) {
  function pick(v: ProfileType) { onChange(v); setTimeout(onNext, 180); }
  return (
    <div className="animate-fade-in-up">
      <h2 className="text-xl font-extrabold text-[#1a1025] mb-1 text-center">What type of account?</h2>
      <p className="text-muted-foreground text-xs text-center mb-5">We'll personalize your plan based on your niche</p>
      <div className="flex flex-col gap-2.5">
        {TYPES.map((t) => <OptionCard key={t.value} opt={t} selected={value === t.value} onPick={pick} />)}
      </div>
    </div>
  );
}

// ─── Capture ──────────────────────────────────────────────────────────────────

function CaptureStep({ handle, setHandle, email, setEmail, error, onSubmit, loading, onSkipProfile }: {
  handle: string; setHandle: (v: string) => void;
  email: string;  setEmail:  (v: string) => void;
  error: string;  onSubmit: () => void;
  loading?: boolean; onSkipProfile?: () => void;
}) {
  function handleKey(e: React.KeyboardEvent) { if (e.key === "Enter" && !loading) onSubmit(); }
  return (
    <div className="animate-fade-in-up">
      <h2 className="text-xl font-extrabold text-[#1a1025] mb-1 text-center">Almost there!</h2>
      <p className="text-muted-foreground text-xs text-center mb-5">Enter your Instagram to see your personalized plan</p>

      <div className="bg-white/90 backdrop-blur-sm rounded-2xl border border-[#e5e7eb] shadow-md p-4 flex flex-col gap-3.5">
        <div>
          <label className="block text-xs font-semibold text-[#1a1025] mb-1.5">Instagram Username</label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-medium select-none text-sm">@</span>
            <input type="text" value={handle} onChange={(e) => setHandle(e.target.value)} onKeyDown={handleKey}
              placeholder="yourhandle"
              className="w-full pl-7 pr-3 py-3 rounded-xl border border-[#e5e7eb] bg-white text-[#1a1025] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-pink-300 focus:border-pink-400 text-sm transition disabled:opacity-60"
              autoCapitalize="none" autoCorrect="off" spellCheck={false} disabled={loading} />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#1a1025] mb-1.5">Email Address</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={handleKey}
            placeholder="you@example.com"
            className="w-full px-3 py-3 rounded-xl border border-[#e5e7eb] bg-white text-[#1a1025] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-pink-300 focus:border-pink-400 text-sm transition disabled:opacity-60"
            disabled={loading} />
          <p className="text-[10px] text-muted-foreground mt-1">We'll send your order confirmation here</p>
        </div>
        {error && (
          <div className="flex flex-col gap-1">
            <p className="text-xs text-red-500 font-medium">{error}</p>
            {onSkipProfile && (
              <button onClick={onSkipProfile} className="text-xs text-muted-foreground underline self-start hover:text-[#8b5cf6] transition-colors">
                Continue anyway →
              </button>
            )}
          </div>
        )}
        <button onClick={onSubmit} disabled={loading} className="quiz-btn-gradient w-full py-3.5 rounded-xl text-sm font-bold shadow-md disabled:opacity-60">
          {loading ? "Checking…" : "See my personalized plan →"}
        </button>
      </div>
      <p className="text-[11px] text-muted-foreground text-center mt-2.5">🔒 Safe · No password needed · Takes less than 1 minute</p>
    </div>
  );
}

// ─── Analyzing ────────────────────────────────────────────────────────────────

const ANALYSIS_STEPS = [
  "Scanning your Instagram profile...",
  "Analyzing your audience data...",
  "Finding your ideal growth plan...",
  "Preparing your personalized results...",
];

function AnalyzingStep({ handle, onDone }: { handle: string; onDone: () => void }) {
  const [activeStep, setActiveStep] = useState(0);
  const doneCalledRef = useRef(false);
  const stableDone = useCallback(onDone, []);

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    ANALYSIS_STEPS.forEach((_, i) => { timers.push(setTimeout(() => setActiveStep(i), i * 750)); });
    timers.push(setTimeout(() => {
      if (!doneCalledRef.current) { doneCalledRef.current = true; stableDone(); }
    }, ANALYSIS_STEPS.length * 750 + 500));
    return () => timers.forEach(clearTimeout);
  }, [stableDone]);

  return (
    <div className="animate-fade-in-up text-center">
      <div className="flex items-center justify-center mb-6">
        <div className="relative">
          <div className="w-20 h-20 rounded-full flex items-center justify-center" style={{ background: "linear-gradient(135deg,#fce7f3,#ede9fe)" }}>
            <svg className="animate-spin-slow w-14 h-14" viewBox="0 0 64 64" fill="none">
              <circle cx="32" cy="32" r="28" stroke="url(#ag1)" strokeWidth="6" strokeLinecap="round" strokeDasharray="120 60" />
              <defs>
                <linearGradient id="ag1" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#ec4899" /><stop offset="1" stopColor="#8b5cf6" />
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <rect x="2" y="2" width="20" height="20" rx="5" fill="url(#ag2)" />
                <circle cx="12" cy="12" r="4" fill="white" />
                <circle cx="17.5" cy="6.5" r="1.2" fill="white" />
                <defs>
                  <linearGradient id="ag2" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#ec4899" /><stop offset="1" stopColor="#8b5cf6" />
                  </linearGradient>
                </defs>
              </svg>
            </div>
          </div>
        </div>
      </div>
      <h2 className="text-lg font-extrabold text-[#1a1025] mb-1">
        Analyzing{" "}
        <span style={{ background: "linear-gradient(135deg,#ec4899,#8b5cf6)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
          @{handle}
        </span>
      </h2>
      <p className="text-muted-foreground text-xs mb-6">Just a moment while we build your plan…</p>
      <div className="bg-white/90 backdrop-blur-sm rounded-2xl border border-[#e5e7eb] shadow-md p-4 text-left flex flex-col gap-2.5">
        {ANALYSIS_STEPS.map((label, i) => (
          <div key={i} className={`flex items-center gap-3 transition-opacity duration-300 ${i <= activeStep ? "opacity-100" : "opacity-30"}`}>
            {i < activeStep ? (
              <span className="w-4.5 h-4.5 w-[18px] h-[18px] rounded-full flex items-center justify-center flex-shrink-0" style={{ background: "linear-gradient(135deg,#ec4899,#8b5cf6)" }}>
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </span>
            ) : i === activeStep ? (
              <span className="w-[18px] h-[18px] rounded-full border-2 border-pink-400 border-t-transparent animate-spin flex-shrink-0" />
            ) : (
              <span className="w-[18px] h-[18px] rounded-full border-2 border-gray-200 flex-shrink-0" />
            )}
            <span className={`text-xs font-medium ${i <= activeStep ? "text-[#1a1025]" : "text-gray-400"}`}>{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Animated counter ─────────────────────────────────────────────────────────

function AnimatedCounter({ from, to, duration = 2000 }: { from: number; to: number; duration?: number }) {
  const [cur, setCur] = useState(from);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const start = Date.now();
    function tick() {
      const t = Math.min((Date.now() - start) / duration, 1);
      const ease = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      setCur(Math.round(from + (to - from) * ease));
      if (t < 1) rafRef.current = requestAnimationFrame(tick);
    }
    rafRef.current = requestAnimationFrame(tick);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [from, to, duration]);

  return <>{cur.toLocaleString()}</>;
}

// ─── IG Profile Mockup ────────────────────────────────────────────────────────

const PLACEHOLDER_GRADS = [
  "linear-gradient(135deg,#fce7f3,#f9a8d4)",
  "linear-gradient(135deg,#ede9fe,#c4b5fd)",
  "linear-gradient(135deg,#fdf4ff,#e879f9)",
  "linear-gradient(135deg,#e0e7ff,#a5b4fc)",
  "linear-gradient(135deg,#fce7f3,#d8b4fe)",
  "linear-gradient(135deg,#f5f3ff,#818cf8)",
];

function IgProfileMockup({ handle, igProfile, planQty, planType = "followers", onChangeHandle }: {
  handle: string; igProfile: IgProfile | null; planQty: number;
  planType?: "followers" | "likes" | "views"; onChangeHandle?: () => void;
}) {
  const curFollowers  = igProfile?.follower_count ?? 0;
  const nextFollowers = curFollowers + planQty;
  const hasReal       = !!igProfile;
  const photos        = igProfile?.recent_media ?? [];

  const isEngagement = planType === "likes" || planType === "views";

  return (
    <div className="bg-white rounded-2xl border border-[#e5e7eb] shadow-md overflow-hidden">
      {/* Profile header */}
      <div className="flex items-center gap-3 px-3.5 py-3 border-b border-gray-100">
        {/* Avatar */}
        <div className="relative flex-shrink-0">
          <ProfileAvatar handle={handle} picUrl={igProfile?.profile_pic_url} size={52} />
          <div className="absolute inset-0 rounded-full pointer-events-none"
            style={{ padding: 2, background: "linear-gradient(135deg,#f9a8d4,#8b5cf6)", WebkitMask: "radial-gradient(farthest-side,transparent calc(100% - 2.5px),#fff 0)", mask: "radial-gradient(farthest-side,transparent calc(100% - 2.5px),#fff 0)" }} />
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1 min-w-0">
            <span className="font-bold text-[#1a1025] text-sm truncate">@{handle}</span>
            {igProfile?.is_verified && (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="#3b82f6" className="flex-shrink-0">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14.5l-3.5-3.5 1.41-1.41L11 13.67l5.59-5.59L18 9.5l-7 7z"/>
              </svg>
            )}
            {onChangeHandle && (
              <button onClick={onChangeHandle} className="flex-shrink-0 text-[10px] text-muted-foreground hover:text-[#8b5cf6] transition-colors underline leading-none ml-0.5">
                change @
              </button>
            )}
          </div>
          {igProfile?.full_name && (
            <div className="text-[11px] text-muted-foreground truncate leading-tight">{igProfile.full_name}</div>
          )}

          {/* Followers row */}
          {hasReal && (
            isEngagement ? (
              /* likes/views: show static real follower count */
              <div className="flex items-center gap-1.5 mt-1 flex-nowrap min-w-0">
                <span className="text-xs font-bold text-[#1a1025] whitespace-nowrap">{curFollowers.toLocaleString()}</span>
                <span className="text-[10px] text-muted-foreground whitespace-nowrap">followers</span>
              </div>
            ) : (
              /* followers: animated counter going up */
              <div className="flex items-center gap-1.5 mt-1 flex-nowrap min-w-0">
                <span className="text-xs font-bold text-[#1a1025] whitespace-nowrap">{curFollowers.toLocaleString()}</span>
                <span className="text-[10px] text-muted-foreground whitespace-nowrap">followers</span>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0">
                  <polyline points="5 12 12 5 19 12" /><line x1="12" y1="19" x2="12" y2="5" />
                </svg>
                <span className="text-xs font-extrabold text-green-600 whitespace-nowrap">
                  <AnimatedCounter from={curFollowers} to={nextFollowers} duration={2200} />
                </span>
                <span className="text-[10px] text-green-600 font-medium whitespace-nowrap">(+{fmtK(planQty)})</span>
              </div>
            )
          )}
        </div>
      </div>

      {/* Post grid — followers: 3×2, likes/views: 2 large photos with counter */}
      {isEngagement ? (
        <EngagementPhotoGrid photos={photos} planQty={planQty} planType={planType} followerCount={curFollowers} />
      ) : (
        <div className="grid grid-cols-3 gap-px bg-gray-100">
          {Array.from({ length: 6 }, (_, i) => photos[i] ?? null).map((url, i) => (
            <div key={i} className="aspect-square relative overflow-hidden">
              {url ? (
                <img src={proxyImg(url)} alt="" className="w-full h-full object-cover"
                  onError={(e) => {
                    const el = e.currentTarget;
                    el.style.display = "none";
                    const next = el.nextElementSibling as HTMLElement | null;
                    if (next) next.style.display = "block";
                  }}
                />
              ) : null}
              <div className="absolute inset-0" style={{ background: PLACEHOLDER_GRADS[i], display: url ? "none" : "block" }}>
                <div className="w-full h-full flex items-center justify-center opacity-20">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#8b5cf6" strokeWidth="1.5">
                    <rect x="2" y="2" width="20" height="20" rx="3" />
                    <circle cx="12" cy="12" r="4" />
                    <circle cx="17" cy="7" r="1.5" fill="#8b5cf6" />
                  </svg>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function EngagementPhotoGrid({ photos, planQty, planType, followerCount }: {
  photos: string[]; planQty: number; planType: "likes" | "views"; followerCount: number;
}) {
  const isLikes = planType === "likes";
  const photo0  = photos[0] ?? null;
  const photo1  = photos[1] ?? null;

  // Estimate current count from real follower data
  // Likes: ~6% engagement rate; Views: ~15% view rate
  const engRate   = isLikes ? 0.06 : 0.15;
  const curCount  = followerCount > 0 ? Math.round(followerCount * engRate) : Math.round(planQty * 0.08);
  const curCount2 = Math.round(curCount * 0.7); // second photo slightly lower

  return (
    <>
      <div className="grid grid-cols-2 gap-px bg-gray-100">
        {[photo0, photo1].map((url, i) => {
          const current = i === 0 ? curCount : curCount2;
          return (
            <div key={i} className="relative overflow-hidden" style={{ aspectRatio: "1" }}>
              {url ? (
                <img src={proxyImg(url)} alt="" className="w-full h-full object-cover"
                  onError={(e) => {
                    const el = e.currentTarget;
                    el.style.display = "none";
                    const next = el.nextElementSibling as HTMLElement | null;
                    if (next) next.style.display = "block";
                  }}
                />
              ) : null}
              <div className="absolute inset-0 flex items-center justify-center"
                style={{ background: PLACEHOLDER_GRADS[i * 2], display: url ? "none" : "flex" }}>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#8b5cf6" strokeWidth="1.5" className="opacity-20">
                  <rect x="2" y="2" width="20" height="20" rx="3" />
                  <circle cx="12" cy="12" r="4" />
                  <circle cx="17" cy="7" r="1.5" fill="#8b5cf6" />
                </svg>
              </div>

              {/* Counter badge */}
              <div className="absolute bottom-0 left-0 right-0 flex items-center gap-1 px-2 py-1.5"
                style={{ background: "linear-gradient(to top, rgba(0,0,0,0.55), transparent)" }}>
                {isLikes ? (
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="#ef4444" stroke="none">
                    <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                  </svg>
                ) : (
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3" fill="white" stroke="none"/>
                  </svg>
                )}
                <span className="text-white text-[11px] font-bold whitespace-nowrap">
                  <AnimatedCounter from={current} to={current + planQty} duration={2400} />
                </span>
              </div>
            </div>
          );
        })}
      </div>
      {/* Info strip below photos */}
      <div className="bg-purple-50 border-t border-purple-100 px-3 py-2 flex items-center gap-2">
        <span className="text-base flex-shrink-0">{isLikes ? "❤️" : "👁️"}</span>
        <p className="text-[11px] text-purple-700 leading-snug">
          After checkout you'll choose exactly which post receives the {isLikes ? "likes" : "views"}.
        </p>
      </div>
    </>
  );
}

function ProfileAvatar({ handle, picUrl, size }: { handle: string; picUrl?: string; size: number }) {
  const [failed, setFailed] = useState(false);
  if (picUrl && !failed) {
    return (
      <img
        src={proxyProfilePic(picUrl)}
        alt={handle}
        width={size} height={size}
        className="rounded-full object-cover flex-shrink-0"
        style={{ width: size, height: size }}
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <div className="rounded-full flex items-center justify-center font-bold text-white flex-shrink-0"
      style={{ width: size, height: size, background: "linear-gradient(135deg,#ec4899,#8b5cf6)", fontSize: size * 0.38 }}>
      {handle.charAt(0).toUpperCase()}
    </div>
  );
}

// ─── Testimonials + FAQ data ──────────────────────────────────────────────────

const UNS = (id: string) =>
  `https://images.unsplash.com/photo-${id}?w=300&h=300&fit=crop&crop=entropy&auto=format`;

const TESTIMONIALS = [
  {
    name: "Marcos Oliveira", username: "@marcos.digital", role: "Entrepreneur",
    avatar: UNS("1507679799987-c73779587ccf"),
    text: "I bought 10k niche followers and the result was incredible! Engagement exploded, brands contacted me and my revenue tripled in 30 days! Highly recommend! 🚀🔥",
    followers: "+10,000 followers",
  },
  {
    name: "Juliana Freitas", username: "@ju.freitas.official", role: "Content Creator",
    avatar: UNS("1494790108377-be9c29b29330"),
    text: "I didn't believe it would work, but it did! In 24h I received all the followers and Instagram Explore started recommending me to way more people! ✨",
    followers: "+5,000 followers",
  },
  {
    name: "Roberto Santos", username: "@roberto.santos", role: "Business Owner",
    avatar: UNS("1553877522-43269d4ea984"),
    text: "Investment that paid for itself fast! With more niche followers, my business gained credibility and clients started trusting me more. Worth every cent! 💰",
    followers: "+20,000 followers",
  },
];

const FAQ_ITEMS = [
  {
    q: "Will it actually arrive?",
    a: "Yes, it arrives — every single time. We've delivered to over 12,000 creators with a 100% completion rate. Followers start arriving within 24 hours after you complete the order form. If anything goes wrong, you have a 30-day money-back guarantee.",
  },
  {
    q: "Are these real followers or just bots?",
    a: "100% real, active accounts. No bots, no empty profiles, no random letters as usernames. We hand-pick accounts from a network of real people. You can verify yourself — open any new follower's profile after delivery and you'll see real bios, real posts, real activity.",
  },
  {
    q: "Will my Instagram account get banned or shadowbanned?",
    a: "No. We never touch your account. We don't log in, we don't ask for permissions, we don't use any automation that could trigger Instagram's anti-spam system. Followers are added externally through real accounts. Zero risk of ban.",
  },
  {
    q: "What if my followers drop after delivery?",
    a: "We've got you covered. Every plan comes with a 30-day refill guarantee — if any followers drop within 30 days, we replace them for free. Just contact us with your @username and we handle the rest. No questions, no fees.",
  },
  {
    q: "Do I need to give you my Instagram password?",
    a: "Never. We only ask for your @username — that's it. We don't need access to your account, we don't need permissions, we don't connect via Instagram Login. Your account stays 100% yours, always.",
  },
  {
    q: "Is this a subscription? Will I be charged again?",
    a: "No. One-time payment, period. No subscriptions, no recurring charges, no hidden fees. You pay once, get your followers, and you're done. No surprises on your card next month.",
  },
];

function TestimonialsAndFaq() {
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  return (
    <>
      {/* Testimonials */}
      <div className="pt-2">
        <h3 className="text-sm font-extrabold text-[#1a1025] text-center mb-3">What creators are saying</h3>
        <div className="flex flex-col gap-2.5">
          {TESTIMONIALS.map((t) => (
            <div key={t.name} className="bg-white/90 rounded-2xl border border-[#e5e7eb] shadow-sm p-3.5">
              <div className="flex gap-0.5 mb-1.5">
                {[...Array(5)].map((_, i) => (
                  <svg key={i} width="12" height="12" viewBox="0 0 24 24" fill="#f59e0b" stroke="none">
                    <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" />
                  </svg>
                ))}
              </div>
              <p className="text-xs text-[#1a1025] leading-relaxed mb-2">"{t.text}"</p>
              <div className="flex items-center gap-2">
                <img
                  src={t.avatar}
                  alt={t.name}
                  width={28} height={28}
                  loading="lazy"
                  className="rounded-full object-cover flex-shrink-0"
                  style={{ width: 28, height: 28 }}
                />
                <div>
                  <div className="text-xs font-bold text-[#1a1025] leading-none">{t.name}</div>
                  <div className="text-[10px] text-muted-foreground leading-none mt-0.5">{t.role} · {t.followers}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* FAQ */}
      <div>
        <h3 className="text-sm font-extrabold text-[#1a1025] text-center mb-3">Frequently asked questions</h3>
        <div className="flex flex-col gap-1.5">
          {FAQ_ITEMS.map((item, i) => {
            const open = openFaq === i;
            return (
              <div key={i} className="bg-white/90 rounded-xl border border-[#e5e7eb] overflow-hidden">
                <button
                  className="w-full flex items-center justify-between px-3.5 py-3 text-left gap-2"
                  onClick={() => setOpenFaq(open ? null : i)}
                >
                  <span className="text-xs font-semibold text-[#1a1025] leading-snug">❓ {item.q}</span>
                  <span className="text-base text-[#8b5cf6] font-bold flex-shrink-0 ml-1">{open ? "−" : "+"}</span>
                </button>
                {open && (
                  <div className="px-3.5 pb-3 text-xs text-muted-foreground leading-relaxed border-t border-gray-100 pt-2">
                    ✅ {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

// ─── Plan picker ──────────────────────────────────────────────────────────────

function PlanPicker({
  selectedSlug, isNichado, onChange,
  activeTab, onTabChange,
  nicheTab, onNicheTabChange,
  followerPlans, likesPlans, viewsPlans,
}: {
  selectedSlug: string; isNichado: boolean; onChange: (s: string) => void;
  activeTab: "followers" | "likes" | "views";
  onTabChange: (t: "followers" | "likes" | "views") => void;
  nicheTab: "normal" | "niche";
  onNicheTabChange: (t: "normal" | "niche") => void;
  followerPlans: Plan[];
  likesPlans: EngagementPlan[];
  viewsPlans: EngagementPlan[];
}) {
  const TABS: { key: "followers" | "likes" | "views"; label: string; emoji: string }[] = [
    { key: "followers", label: "Followers", emoji: "👥" },
    { key: "likes",     label: "Likes",     emoji: "❤️" },
    { key: "views",     label: "Views",     emoji: "👁️" },
  ];

  const plans = getPlansByType(activeTab, followerPlans, likesPlans, viewsPlans);
  const unit  = activeTab === "followers" ? "followers" : activeTab === "likes" ? "likes" : "views";

  return (
    <div className="flex flex-col gap-2.5">
      {/* Main tabs */}
      <div className="flex rounded-xl overflow-hidden border border-[#e5e7eb] bg-gray-50">
        {TABS.map((tab) => (
          <button key={tab.key} onClick={() => onTabChange(tab.key)}
            className={`flex-1 py-2 text-xs font-bold transition-all flex items-center justify-center gap-1 ${
              activeTab === tab.key ? "text-white" : "text-muted-foreground hover:text-[#8b5cf6]"
            }`}
            style={activeTab === tab.key ? { background: "linear-gradient(135deg,#ec4899,#8b5cf6)" } : {}}
          >
            <span>{tab.emoji}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Normal / Niche-Targeted sub-tabs — only shown for Followers */}
      {activeTab === "followers" && (
        <div className="flex rounded-lg overflow-hidden border border-purple-200 bg-purple-50">
          {(["normal", "niche"] as const).map((t) => (
            <button key={t} onClick={() => onNicheTabChange(t)}
              className={`flex-1 py-1.5 text-[11px] font-bold transition-all ${
                nicheTab === t ? "bg-[#8b5cf6] text-white" : "text-purple-600 hover:bg-purple-100"
              }`}
            >
              {t === "normal" ? "👥 Normal" : "🎯 Niche-Targeted"}
            </button>
          ))}
        </div>
      )}

      {/* Plan rows */}
      {plans.map((plan) => {
        const price    = activeTab === "followers" && "nichadoPrice" in plan && isNichado
          ? (plan as Plan).nichadoPrice
          : plan.price;
        const selected = selectedSlug === plan.slug;
        return (
          <button key={plan.slug} onClick={() => onChange(plan.slug)}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl border-2 transition-all text-left ${selected ? "border-pink-400 bg-gradient-to-r from-pink-50 to-purple-50" : "border-[#e5e7eb] bg-white hover:border-purple-200"}`}
          >
            <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${selected ? "border-pink-500" : "border-gray-300"}`}>
              {selected && <div className="w-2 h-2 rounded-full bg-pink-500" />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-bold text-[#1a1025] text-sm">{plan.name}</span>
                {plan.tag && <span className="text-[10px] font-bold bg-purple-100 text-purple-600 px-1.5 py-0.5 rounded-full whitespace-nowrap">{plan.tag}</span>}
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-muted-foreground">{fmtK(plan.quantity)} {unit}</span>
                {plan.bonus && <span className="text-[10px] font-semibold text-emerald-600">+{fmtK(plan.bonus)} bonus 🎁</span>}
              </div>
            </div>
            <div className="text-right flex-shrink-0">
              <div className={`font-extrabold text-sm ${selected ? "text-pink-600" : "text-[#1a1025]"}`}>${price.toFixed(2)}</div>
              <div className="text-[10px] text-muted-foreground">one-time</div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

// ─── Social Proof Toast ───────────────────────────────────────────────────────

const _NAMES = [
  "Emma","Liam","Mia","Noah","Ava","Logan","Ella","Lucas","Ryan","Chloe",
  "Ethan","Lily","Owen","Zach","Nora","Aiden","Grace","Tyler","Zoey","Dylan",
  "Aria","Caleb","Riley","Jake","Hailey","Cole","Peyton","Kyle","Leah","Chase",
  "Maya","Blake","Morgan","Austin","Claire","Aaron","Hannah","Justin","Natalie","Kevin",
  "Audrey","Carter","Wyatt","Harper","Lily","Zach","Aria","Ella","Logan","Mia",
];

type _ProofEntry = { msg: string; icon: string };

const PROOF_POOL: _ProofEntry[] = (() => {
  const fQty  = ["6K","10K","20K","40K","100K","200K","400K"];
  const lQty  = ["6K","10K","40K","100K"];
  const vQty  = ["10K","40K","100K","200K","500K"];
  const fActs = [
    (n:string,q:string) => `${n} just bought ${q} followers`,
    (n:string,q:string) => `${n} ordered ${q} real followers`,
    (n:string,q:string) => `${n} secured ${q} new followers`,
    (n:string,q:string) => `${n} is growing with ${q} followers`,
    (n:string,q:string) => `${n} started a ${q} followers plan`,
    (n:string,q:string) => `${n} boosted their profile ${q}`,
    (n:string,q:string) => `${n} got ${q} niche followers`,
  ];
  const lActs = [
    (n:string,q:string) => `${n} boosted ${q} likes on a post`,
    (n:string,q:string) => `${n} ordered ${q} likes`,
    (n:string,q:string) => `${n} just got ${q} likes`,
    (n:string,q:string) => `${n} went viral with ${q} likes`,
  ];
  const vActs = [
    (n:string,q:string) => `${n} got ${q} views on their reel`,
    (n:string,q:string) => `${n} boosted ${q} reel views`,
    (n:string,q:string) => `${n} ordered ${q} video views`,
    (n:string,q:string) => `${n} went viral — ${q} views`,
    (n:string,q:string) => `${n} hit ${q} reel views`,
  ];
  const entries: _ProofEntry[] = [];
  // Interleave types every cycle: 4 followers, 3 likes, 3 views per 10
  for (let i = 0; i < 100; i++) {
    const name = _NAMES[i % _NAMES.length];
    const r = i % 10;
    if (r < 4) {
      entries.push({ msg: fActs[i % fActs.length](name, fQty[i % fQty.length]), icon: "👥" });
    } else if (r < 7) {
      entries.push({ msg: lActs[i % lActs.length](name, lQty[i % lQty.length]), icon: "❤️" });
    } else {
      entries.push({ msg: vActs[i % vActs.length](name, vQty[i % vQty.length]), icon: "👁️" });
    }
  }
  // Fisher-Yates shuffle with Math.random
  for (let i = entries.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [entries[i], entries[j]] = [entries[j], entries[i]];
  }
  return entries;
})();

const AGO_LABELS = ["just now","1m ago","2m ago","3m ago","just now","1m ago","2m ago","just now","30s ago","1m ago"];

function SocialProofToast() {
  const [enabled, setEnabled]  = useState<boolean | null>(null);
  const [visible,  setVisible]  = useState(false);
  const [leaving,  setLeaving]  = useState(false);
  const [idx,      setIdx]      = useState(0);
  const [agoIdx,   setAgoIdx]   = useState(0);

  useEffect(() => {
    fetch("/api/features")
      .then(r => r.json() as Promise<{ quizSocialProofToast?: boolean }>)
      .then(d => setEnabled(d.quizSocialProofToast !== false))
      .catch(() => setEnabled(true));
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const show = setTimeout(() => setVisible(true), 2500);
    const tick = setInterval(() => {
      setLeaving(true);
      setTimeout(() => {
        setVisible(false);
        setLeaving(false);
        setIdx(i  => (i  + 1) % PROOF_POOL.length);
        setAgoIdx(a => (a + 1) % AGO_LABELS.length);
        setTimeout(() => setVisible(true), 250);
      }, 340);
    }, 5500);
    return () => { clearTimeout(show); clearInterval(tick); };
  }, [enabled]);

  if (!enabled || !visible) return null;
  const proof = PROOF_POOL[idx];
  return createPortal(
    <div className={`fixed bottom-5 left-3 z-50 pointer-events-none flex items-center gap-1.5 bg-white border border-gray-100 shadow-lg rounded-full pl-2.5 pr-3 py-1.5 whitespace-nowrap ${leaving ? "animate-toast-out" : "animate-toast-in"}`}>
      <span className="text-sm leading-none">{proof.icon}</span>
      <span className="text-[11px] font-semibold text-gray-800 leading-none">{proof.msg}</span>
      <span className="text-[10px] text-gray-400 leading-none">· {AGO_LABELS[agoIdx]}</span>
    </div>,
    document.body
  );
}

// ─── Result ───────────────────────────────────────────────────────────────────

function ResultStep({ handle, igProfile, profileSize, profileType, objective, selectedPlanSlug, onSelectPlan, onCheckout, onChangeHandle, followerPlans, likesPlans, viewsPlans }: {
  handle: string; igProfile: IgProfile | null;
  profileSize: ProfileSize; profileType: ProfileType; objective: Objective;
  selectedPlanSlug: string; onSelectPlan: (s: string) => void;
  onCheckout: (slug: string, postLink?: string, niche?: "nichado" | "aleatorio") => Promise<void>; onChangeHandle: () => void;
  followerPlans: Plan[];
  likesPlans: EngagementPlan[];
  viewsPlans: EngagementPlan[];
}) {
  const [isGoingToCheckout, setIsGoingToCheckout] = useState(false);
  const [planType, setPlanType]                   = useState<"followers" | "likes" | "views">(objective);
  const [showPostModal, setShowPostModal]         = useState(false);
  const [postLink, setPostLink]                   = useState("");
  const [postLinkError, setPostLinkError]         = useState("");
  const [nicheTab, setNicheTab]                   = useState<"normal" | "niche">(() =>
    profileType === "creator" || profileType === "business" ? "niche" : "normal"
  );

  const isNichado = nicheTab === "niche";
  const urgency   = useRef(Math.floor(Math.random() * 8) + 3).current;

  // Resolve the selected plan from any pool
  const plan       = findPlanBySlug(selectedPlanSlug, followerPlans, likesPlans, viewsPlans)
    ?? findPlanBySlug(recommendPlan(profileSize, planType, followerPlans, likesPlans, viewsPlans), followerPlans, likesPlans, viewsPlans)!;
  const finalPrice = ("nichadoPrice" in plan && isNichado && planType === "followers")
    ? (plan as Plan).nichadoPrice
    : plan.price;

  const unit = planType === "likes" ? "likes" : planType === "views" ? "views" : "followers";

  const goalCopy: Record<Objective, string> = {
    followers: "grow your audience",
    likes:     "boost your engagement",
    views:     "increase your reach",
  };

  function handleTabChange(newType: "followers" | "likes" | "views") {
    setPlanType(newType);
    const rec = recommendPlan(profileSize, newType, followerPlans, likesPlans, viewsPlans);
    onSelectPlan(rec);
  }

  useEffect(() => {
    document.body.style.overflow = showPostModal ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [showPostModal]);

  const currentNiche: "nichado" | "aleatorio" = isNichado ? "nichado" : "aleatorio";

  async function handleCheckout() {
    // For likes/views, show post-link modal first
    if (planType === "likes" || planType === "views") {
      setPostLink("");
      setPostLinkError("");
      setShowPostModal(true);
      return;
    }
    setIsGoingToCheckout(true);
    await onCheckout(selectedPlanSlug, undefined, currentNiche);
    setIsGoingToCheckout(false);
  }

  async function handlePostModalConfirm() {
    const trimmed = postLink.trim();
    if (!trimmed) { setPostLinkError("Please paste the post link."); return; }
    const isIgUrl = /instagram\.com\/(p|reel|tv)\//i.test(trimmed);
    if (!isIgUrl) { setPostLinkError("Please enter a valid Instagram post or reel link."); return; }
    setShowPostModal(false);
    setIsGoingToCheckout(true);
    await onCheckout(selectedPlanSlug, trimmed);
    setIsGoingToCheckout(false);
  }

  return (
    <div className="animate-fade-in-up flex flex-col gap-3.5 pb-4">
      <SocialProofToast />
      {/* Badge */}
      <div className="text-center">
        <span className="inline-block bg-gradient-to-r from-pink-100 to-purple-100 text-[#8b5cf6] text-[11px] font-bold uppercase tracking-widest px-3 py-1 rounded-full border border-purple-200">
          ✨ Your personalized plan is ready
        </span>
      </div>

      {/* IG mockup — switches between followers / likes / views layout */}
      <IgProfileMockup handle={handle} igProfile={igProfile} planQty={plan.quantity} planType={planType} onChangeHandle={onChangeHandle} />

      {/* Headline */}
      <div>
        <h2 className="text-lg font-extrabold text-[#1a1025] leading-snug">
          {isNichado && planType === "followers"
            ? <>Niche-targeted{" "}<span style={{ background: "linear-gradient(135deg,#ec4899,#8b5cf6)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>{plan.name}</span> plan picked for you</>
            : <><span style={{ background: "linear-gradient(135deg,#ec4899,#8b5cf6)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>{plan.name}</span> plan picked for you</>
          }
        </h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Sized to {goalCopy[planType]} for a {profileType} account
        </p>
      </div>

      {/* Plan summary card */}
      <div className="bg-white/90 rounded-2xl border-2 shadow-md overflow-hidden" style={{ borderColor: "#ec4899" }}>
        <div className="flex items-center justify-between px-4 py-2" style={{ background: "linear-gradient(135deg,#ec4899,#8b5cf6)" }}>
          <span className="text-white text-sm font-bold">
            {plan.name}{isNichado && planType === "followers" ? " — Niche-Targeted" : " Plan"}
          </span>
          {plan.tag && <span className="bg-white/25 text-white text-[11px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap">{plan.tag}</span>}
        </div>
        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="text-lg font-extrabold text-[#1a1025] whitespace-nowrap">{fmtK(plan.quantity)} {unit}</span>
              {plan.bonus && (
                <span className="text-[11px] font-bold text-emerald-600 whitespace-nowrap">+{fmtK(plan.bonus)} free bonus 🎁</span>
              )}
            </div>
            <div className="text-[11px] text-muted-foreground mt-0.5 leading-tight">
              Real · {planType === "followers" ? "Gradual delivery" : "Instant delivery"} · 30-day guarantee
            </div>
          </div>
          <div className="text-right flex-shrink-0">
            <div className="text-xl font-extrabold text-[#1a1025]">${finalPrice.toFixed(2)}</div>
            <div className="text-[11px] text-muted-foreground">one-time</div>
          </div>
        </div>
      </div>

      {/* Urgency */}
      <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
        <span className="text-base flex-shrink-0">⚡</span>
        <span className="text-xs text-amber-800 font-medium">
          Only <strong>{urgency} spots</strong> left at this price today
        </span>
      </div>

      {/* CTA */}
      <button onClick={handleCheckout} disabled={isGoingToCheckout}
        className="quiz-btn-gradient quiz-btn-checkout w-full py-4 rounded-2xl text-base font-bold disabled:opacity-70 whitespace-nowrap">
        {isGoingToCheckout ? "Loading checkout…" : `Get ${fmtK(plan.quantity)} ${unit} — $${finalPrice.toFixed(2)}`}
      </button>
      <img src="/quiz/payment-logos.png" alt="Powered by Stripe · MasterCard · Visa · American Express" className="w-[90%] object-contain mx-auto opacity-80 -mt-1" />

      {/* Plan picker — always visible */}
      <div className="flex flex-col gap-2.5">
        <p className="text-[11px] text-muted-foreground text-center">
          {planType === "followers"
            ? "All plans: real followers, gradual delivery & 30-day guarantee"
            : planType === "likes"
            ? "All plans: real likes, instant delivery & 30-day guarantee"
            : "All plans: real views, instant delivery & 30-day guarantee"}
        </p>
        <PlanPicker
          selectedSlug={selectedPlanSlug}
          isNichado={isNichado}
          onChange={onSelectPlan}
          activeTab={planType}
          onTabChange={handleTabChange}
          nicheTab={nicheTab}
          onNicheTabChange={setNicheTab}
          followerPlans={followerPlans}
          likesPlans={likesPlans}
          viewsPlans={viewsPlans}
        />
        <button onClick={handleCheckout} disabled={isGoingToCheckout}
          className="quiz-btn-gradient quiz-btn-checkout w-full py-3.5 rounded-2xl text-sm font-bold disabled:opacity-70 mt-1">
          {isGoingToCheckout ? "Loading checkout…" : `Continue with ${plan.name} — $${finalPrice.toFixed(2)}`}
        </button>
        <img src="/quiz/payment-logos.png" alt="Powered by Stripe · MasterCard · Visa · American Express" className="w-[90%] object-contain mx-auto opacity-80 mt-0.5" />
      </div>

      {/* Trust row */}
      <div className="flex items-center justify-center gap-3 flex-wrap">
        {["🔒 Secure checkout", "💳 All cards", "✓ Instant start"].map((t) => (
          <span key={t} className="text-[11px] text-muted-foreground whitespace-nowrap">{t}</span>
        ))}
      </div>

      {/* Testimonials + FAQ */}
      <TestimonialsAndFaq />

      {/* Change handle */}
      <div className="text-center pt-1 pb-2">
        <button onClick={onChangeHandle} className="text-xs text-muted-foreground hover:text-[#8b5cf6] transition-colors">
          Not @{handle}? Change Instagram account →
        </button>
      </div>

      {/* Post-link modal for likes/views checkout */}
      {showPostModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(0,0,0,0.55)" }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowPostModal(false); }}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-5 flex flex-col gap-4 animate-fade-in-up">
            {/* Header */}
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-[#1a1025]">
                  Which post gets the {planType === "likes" ? "likes" : "views"}?
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                  Paste the link of the Instagram post or reel you want to boost.
                </p>
              </div>
              <button onClick={() => setShowPostModal(false)}
                className="text-gray-400 hover:text-gray-600 flex-shrink-0 mt-0.5">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>

            {/* Input */}
            <div>
              <label className="block text-xs font-semibold text-[#1a1025] mb-1.5">Post or Reel URL</label>
              <input
                type="url"
                value={postLink}
                onChange={(e) => { setPostLink(e.target.value); setPostLinkError(""); }}
                onKeyDown={(e) => { if (e.key === "Enter") void handlePostModalConfirm(); }}
                placeholder="https://www.instagram.com/p/..."
                autoFocus
                className="w-full px-3 py-2.5 rounded-xl border border-[#e5e7eb] bg-white text-[#1a1025] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-pink-300 focus:border-pink-400 text-sm transition"
              />
              {postLinkError && <p className="text-xs text-red-500 mt-1 font-medium">{postLinkError}</p>}
              <p className="text-[10px] text-muted-foreground mt-1">
                Example: instagram.com/p/ABC123 or instagram.com/reel/XYZ
              </p>
            </div>

            {/* Actions */}
            <button onClick={() => void handlePostModalConfirm()} disabled={isGoingToCheckout}
              className="quiz-btn-gradient w-full py-3.5 rounded-xl text-sm font-bold shadow-md disabled:opacity-70">
              {isGoingToCheckout ? "Loading checkout…" : `Continue to checkout →`}
            </button>
            <button onClick={() => setShowPostModal(false)}
              className="text-center text-xs text-muted-foreground hover:text-[#8b5cf6] transition-colors">
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
