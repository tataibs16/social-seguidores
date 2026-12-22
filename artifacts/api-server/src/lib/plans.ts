import {
  getCheckoutOfferHistory,
  getPlanConfig,
  type FrontType,
} from "@workspace/db/plan-config-store";

// Canonical list of follower quantities we sell. The backend MUST validate
// the requested quantity against this set so a malicious client can't ask
// us to fulfil 1,000,000 followers when they paid for 2,000.
export const ALLOWED_QUANTITIES = new Set<number>([
  2000, 6000, 10000, 20000, 40000, 100000, 200000, 400000, 1000000,
]);

export function isAllowedQuantity(q: number): boolean {
  return ALLOWED_QUANTITIES.has(q);
}

// Plan registry — the single source of truth for slug → price/name/quantity
// and the Perfect Pay checkout URLs (regular + nichado pricing tier).
//
// IMPORTANT: when prices or links change, update App.tsx `plans` array AND
// OrderForm.tsx `UPSELL_PLANS` to match. The frontend mirrors this data so
// it can render cards offline; the backend uses this registry for the
// authoritative `redirectUrl` returned by POST /api/preorders.
export interface PlanEntry {
  slug: string;
  /** Customer-facing name (e.g. "Starter") */
  name: string;
  /** Total followers delivered (with bonus included) */
  quantity: number;
  /** Price in USD */
  price: number;
  /** Checkout URL for "aleatorio" tier (general followers) */
  checkoutLink: string;
  /** Checkout URL for "nichado" tier (niche-targeted, higher price) */
  nichadoCheckoutLink: string;
}

export const PLAN_REGISTRY: Record<string, PlanEntry> = {
  "2k":   { slug: "2k",   name: "Starter",     quantity: 2000,   price: 14.90,  checkoutLink: "https://go.centerpag.com/PPU38CQB5DL", nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQB5E0" },
  "6k":   { slug: "6k",   name: "Growth",      quantity: 6000,   price: 29.90,  checkoutLink: "https://go.centerpag.com/PPU38CQB5DP", nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQB5E2" },
  "10k":  { slug: "10k",  name: "Pro",         quantity: 10000,  price: 39.90,  checkoutLink: "https://go.centerpag.com/PPU38CQB5DQ", nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQB5E3" },
  "20k":  { slug: "20k",  name: "Authority",   quantity: 20000,  price: 69.90,  checkoutLink: "https://go.centerpag.com/PPU38CQB5DR", nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQB5E5" },
  "40k":  { slug: "40k",  name: "Influencer",  quantity: 40000,  price: 119.90, checkoutLink: "https://go.centerpag.com/PPU38CQB383",  nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQB5E6" },
  "100k": { slug: "100k", name: "Scale",       quantity: 100000, price: 199.90, checkoutLink: "https://go.centerpag.com/PPU38CQB5DS", nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQB5E8" },
  "200k": { slug: "200k", name: "Dominance",   quantity: 200000, price: 299.90, checkoutLink: "https://go.centerpag.com/PPU38CQB5DT", nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQB5EA" },
  "400k": { slug: "400k", name: "Ultimate",    quantity: 400000,  price: 499.90,  checkoutLink: "https://go.centerpag.com/PPU38CQB5DU", nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQB5EB" },
  "1M":   { slug: "1M",   name: "DEFINITIVE",  quantity: 1000000, price: 999.90,  checkoutLink: "https://go.centerpag.com/PPU38CQC361", nichadoCheckoutLink: "https://go.centerpag.com/PPU38CQC365" },
};

export function getPlanBySlug(slug: string): PlanEntry | null {
  return PLAN_REGISTRY[slug] ?? null;
}

export interface ResolvedCheckoutPlan {
  slug: string;
  name: string;
  quantity: number;
  price: number;
  checkoutLink: string;
  frontType: CheckoutFront;
}

export type CheckoutFront = "normal" | "niche" | "likes" | "views" | "upsell02";

type CheckoutFallback = Omit<ResolvedCheckoutPlan, "frontType">;

const ENGAGEMENT_FALLBACKS: Record<Exclude<CheckoutFront, "normal" | "niche">, Record<string, CheckoutFallback>> = {
  likes: {
    "likes-6k": { slug: "likes-6k", name: "Known", quantity: 6_000, price: 27.90, checkoutLink: "https://go.centerpag.com/PPU38CQC8RF" },
    "likes-10k": { slug: "likes-10k", name: "Small Influencer", quantity: 10_000, price: 37.90, checkoutLink: "https://go.centerpag.com/PPU38CQC8RH" },
    "likes-40k": { slug: "likes-40k", name: "Local Celebrity", quantity: 40_000, price: 117.90, checkoutLink: "https://go.centerpag.com/PPU38CQC8RI" },
    "likes-100k": { slug: "likes-100k", name: "Digital Influencer", quantity: 100_000, price: 297.90, checkoutLink: "https://go.centerpag.com/PPU38CQC8RD" },
  },
  views: {
    "views-6k": { slug: "views-6k", name: "Commercial Actor", quantity: 6_000, price: 27.90, checkoutLink: "https://go.centerpag.com/PPU38CQC8UQ" },
    "views-10k": { slug: "views-10k", name: "Promoter", quantity: 10_000, price: 37.90, checkoutLink: "https://go.centerpag.com/PPU38CQC90A" },
    "views-40k": { slug: "views-40k", name: "Famous", quantity: 40_000, price: 117.90, checkoutLink: "https://go.centerpag.com/PPU38CQC90F" },
    "views-100k": { slug: "views-100k", name: "PopStar", quantity: 100_000, price: 297.90, checkoutLink: "https://go.centerpag.com/PPU38CQC90I" },
  },
  upsell02: {
    "upsell02-20k": { slug: "upsell02-20k", name: "Authority", quantity: 20_000, price: 34.95, checkoutLink: "https://go.centerpag.com/PPU38CQB37P" },
    "upsell02-100k": { slug: "upsell02-100k", name: "Scale", quantity: 100_000, price: 99.95, checkoutLink: "https://go.centerpag.com/PPU38CQB5F9" },
    "upsell02-200k": { slug: "upsell02-200k", name: "Dominance", quantity: 200_000, price: 149.95, checkoutLink: "https://go.centerpag.com/PPU38CQB5FA" },
    "upsell02-400k": { slug: "upsell02-400k", name: "Ultimate", quantity: 400_000, price: 249.95, checkoutLink: "https://go.centerpag.com/PPU38CQB5FB" },
  },
};

function parseConfiguredPrice(raw: string | undefined, fallback: number): number {
  const value = Number(raw?.replace(/[^0-9.]/g, ""));
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function resolveConfiguredCheckoutLink(raw: string | undefined, fallback: string): string {
  const candidate = raw?.trim();
  if (!candidate) return fallback;
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === "https:" ? candidate : fallback;
  } catch {
    return fallback;
  }
}

function fallbackFor(frontType: CheckoutFront, slug: string): CheckoutFallback | null {
  if (frontType === "normal" || frontType === "niche") {
    const follower = getPlanBySlug(slug);
    if (!follower) return null;
    return {
      slug: follower.slug,
      name: follower.name,
      quantity: follower.quantity,
      price: frontType === "niche" ? nichadoPrice(follower.price) : follower.price,
      checkoutLink: frontType === "niche" ? follower.nichadoCheckoutLink : follower.checkoutLink,
    };
  }
  return ENGAGEMENT_FALLBACKS[frontType][slug] ?? null;
}

function configFrontFor(frontType: CheckoutFront): FrontType {
  return frontType === "niche" ? "niche" : frontType;
}

export function checkoutCodeFromUrl(value: string): string | null {
  try {
    const url = new URL(value);
    const code = url.pathname.split("/").filter(Boolean).pop()?.trim().toLowerCase();
    return code || null;
  } catch {
    return null;
  }
}

export function checkoutCodeFromWebhook(body: Record<string, unknown>): string | null {
  const plan = body.plan as Record<string, unknown> | undefined;
  const raw = typeof plan?.code === "string" ? plan.code.trim() : "";
  if (!raw) return null;
  try {
    const fromUrl = checkoutCodeFromUrl(raw);
    if (fromUrl) return fromUrl;
  } catch {
    // A provider code is normally not a complete URL.
  }
  const tail = raw.split("/").filter(Boolean).pop()?.trim().toLowerCase();
  return tail || null;
}

/**
 * Resolve the checkout details from the saved Admin configuration while
 * preserving the canonical plan slug and sold quantity from PLAN_REGISTRY.
 * The registry remains the fallback whenever configuration is unavailable or
 * malformed, so a broken Admin entry cannot block an otherwise valid checkout.
 */
export async function resolveCheckoutPlan(
  slug: string,
  frontType: CheckoutFront,
): Promise<ResolvedCheckoutPlan | null> {
  const fallback = fallbackFor(frontType, slug);
  if (!fallback) return null;

  try {
    const configuredPlans = await getPlanConfig(configFrontFor(frontType));
    const configured = configuredPlans.find((plan) => plan.slug === slug);
    if (!configured) {
      return { ...fallback, frontType };
    }

    return {
      slug: fallback.slug,
      name: configured.name.trim() || fallback.name,
      quantity: fallback.quantity,
      price: parseConfiguredPrice(configured.price, fallback.price),
      checkoutLink: resolveConfiguredCheckoutLink(configured.checkoutLink, fallback.checkoutLink),
      frontType,
    };
  } catch {
    return { ...fallback, frontType };
  }
}

/**
 * Resolve a provider checkout code using the same central configuration that
 * generated checkout redirects. Legacy fallback codes remain recognised when
 * an old checkout completes after the Admin configuration changes.
 */
export async function resolveCheckoutPlanFromWebhook(
  body: Record<string, unknown>,
): Promise<ResolvedCheckoutPlan | null> {
  const receivedCode = checkoutCodeFromWebhook(body);
  if (!receivedCode) return null;

  const fronts: CheckoutFront[] = ["normal", "niche", "likes", "views", "upsell02"];
  for (const frontType of fronts) {
    const fallbacks = frontType === "normal" || frontType === "niche"
      ? Object.keys(PLAN_REGISTRY)
      : Object.keys(ENGAGEMENT_FALLBACKS[frontType]);
    for (const slug of fallbacks) {
      const plan = await resolveCheckoutPlan(slug, frontType);
      if (!plan) continue;
      const configuredCode = checkoutCodeFromUrl(plan.checkoutLink);
      const fallbackCode = checkoutCodeFromUrl(fallbackFor(frontType, slug)?.checkoutLink ?? "");
      if (receivedCode === configuredCode || receivedCode === fallbackCode) return plan;
    }
  }
  // A checkout can be changed in the Admin while customers still have the old
  // page open. Resolve those versioned offer snapshots after current offers,
  // so their original checkout code and price remain valid for the webhook.
  const history = await getCheckoutOfferHistory();
  for (const entry of history) {
    const code = checkoutCodeFromUrl(entry.checkoutLink);
    if (code !== receivedCode) continue;
    return {
      slug: entry.slug,
      name: entry.name,
      quantity: entry.quantity,
      price: entry.price,
      checkoutLink: entry.checkoutLink,
      frontType: entry.frontType,
    };
  }
  return null;
}

export function isAllowedCheckoutSlug(slug: string, frontType: CheckoutFront): boolean {
  return fallbackFor(frontType, slug) !== null;
}

export function isAllowedSlug(slug: string): boolean {
  return Object.prototype.hasOwnProperty.call(PLAN_REGISTRY, slug);
}

/** 1.5× pricing helper for "nichado" (niche-targeted) plans. */
export function nichadoPrice(basePrice: number): number {
  return Math.round(basePrice * 1.5 * 100) / 100;
}
