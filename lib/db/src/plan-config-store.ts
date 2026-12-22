import { db } from "./index";
import { kvStoreTable } from "./schema/kv";
import { eq } from "drizzle-orm";

export interface PlanConfigEntry {
  name: string;
  /** Plan slug used in orders (e.g. "10k"). Links display config to dispatch. */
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
  /** Actual total quantity sent to Peakerr (followers + bonus). Overrides the hardcoded map in peakerr-dispatch. */
  peakerrTotal: number;
  /** Base delivery quantity sent to Peakerr before the separate delivery bonus. */
  peakerrDelivery?: number;
  /** Additional delivery bonus sent to Peakerr. */
  peakerrBonus?: number;
}

export type FrontType = "normal" | "niche" | "likes" | "views" | "upsell02";

export interface CheckoutOfferHistoryEntry {
  frontType: FrontType;
  slug: string;
  name: string;
  quantity: number;
  price: number;
  checkoutLink: string;
}

const DEFAULT_NORMAL: PlanConfigEntry[] = [
  { name: "Starter",    slug: "2k",   followers: "1,000",   bonus: "1,000",  total: "2,000",     peakerrTotal: 2_000,     peakerrDelivery: 2_000,     peakerrBonus: 0,      adjText: "", oldPrice: "$28.90",    price: "$14.90",  wasPrice: "$7.90", couponSoldOut: true,  couponLabel: "",                    features: ["100% real followers", "Instant delivery", "No password required", "100% safe & secure"], buttonText: "", checkoutLink: "https://go.centerpag.com/PPU38CQB5DL", hidden: true,  isPopular: false, bestOffer: false, isComparison: false, up5Plans: [], up6Plans: [], upsell02Plans: [] },
  { name: "Growth",     slug: "6k",   followers: "3,000",   bonus: "3,000",  total: "6,000",     peakerrTotal: 6_000,     peakerrDelivery: 6_000,     peakerrBonus: 0,      adjText: "", oldPrice: "$59.90",    price: "$29.90",  wasPrice: "$14.90", couponSoldOut: true,  couponLabel: "",                    features: ["100% real followers", "Instant delivery", "No password required", "100% safe & secure"], buttonText: "", checkoutLink: "https://go.centerpag.com/PPU38CQB5DP", hidden: false, isPopular: false, bestOffer: false, isComparison: false, up5Plans: [], up6Plans: [], upsell02Plans: [] },
  { name: "Pro",        slug: "10k",  followers: "5,000",   bonus: "500",    total: "10,000",    peakerrTotal: 10_500,    peakerrDelivery: 10_000,    peakerrBonus: 500,    adjText: "", oldPrice: "$79.90",    price: "$39.90",  wasPrice: "",       couponSoldOut: false, couponLabel: "8 COUPONS LEFT",      features: ["100% real followers", "Instant delivery", "Replacement guarantee", "No password required", "100% safe & secure"], buttonText: "", checkoutLink: "https://go.centerpag.com/PPU38CQB5DQ", hidden: false, isPopular: false, bestOffer: false, isComparison: true,  up5Plans: [], up6Plans: [], upsell02Plans: [] },
  { name: "Authority",  slug: "20k",  followers: "10,000",  bonus: "1,000",  total: "20,000",    peakerrTotal: 21_000,    peakerrDelivery: 20_000,    peakerrBonus: 1_000,  adjText: "", oldPrice: "$139.90",   price: "$69.90",  wasPrice: "",       couponSoldOut: false, couponLabel: "5 COUPONS LEFT",      features: ["100% real followers", "Instant delivery", "Replacement guarantee", "No password required", "100% safe & secure"], buttonText: "", checkoutLink: "https://go.centerpag.com/PPU38CQB5DR", hidden: false, isPopular: true,  bestOffer: false, isComparison: false, up5Plans: [], up6Plans: [], upsell02Plans: [] },
  { name: "Influencer", slug: "40k",  followers: "20,000",  bonus: "2,500",  total: "40,000",    peakerrTotal: 42_500,    peakerrDelivery: 40_000,    peakerrBonus: 2_500,  adjText: "", oldPrice: "$239.90",   price: "$119.90", wasPrice: "",       couponSoldOut: false, couponLabel: "ONLY 3 COUPONS LEFT", features: ["100% real followers", "Instant delivery", "Replacement guarantee", "No password required", "100% safe & secure"], buttonText: "", checkoutLink: "https://go.centerpag.com/PPU38CQB383",  hidden: false, isPopular: false, bestOffer: false, isComparison: false, up5Plans: [], up6Plans: [], upsell02Plans: [] },
  { name: "Scale",      slug: "100k", followers: "50,000",  bonus: "5,000",  total: "100,000",   peakerrTotal: 105_000,   peakerrDelivery: 100_000,   peakerrBonus: 5_000,  adjText: "", oldPrice: "$399.90",   price: "$199.90", wasPrice: "",       couponSoldOut: false, couponLabel: "ONLY 2 COUPONS LEFT", features: ["100% real followers", "Instant delivery", "Replacement guarantee", "No password required", "100% safe & secure"], buttonText: "", checkoutLink: "https://go.centerpag.com/PPU38CQB5DS", hidden: false, isPopular: false, bestOffer: true,  isComparison: false, up5Plans: [], up6Plans: [], upsell02Plans: [] },
  { name: "Dominance",  slug: "200k", followers: "100,000", bonus: "15,000", total: "200,000",   peakerrTotal: 215_000,   peakerrDelivery: 200_000,   peakerrBonus: 15_000, adjText: "", oldPrice: "$599.90",   price: "$299.90", wasPrice: "",       couponSoldOut: false, couponLabel: "LAST COUPON LEFT",    features: ["100% real followers", "Instant delivery", "Replacement guarantee", "No password required", "100% safe & secure"], buttonText: "", checkoutLink: "https://go.centerpag.com/PPU38CQB5DT", hidden: false, isPopular: false, bestOffer: false, isComparison: false, up5Plans: [], up6Plans: [], upsell02Plans: [] },
  { name: "Ultimate",   slug: "400k", followers: "200,000", bonus: "25,000", total: "400,000",   peakerrTotal: 425_000,   peakerrDelivery: 400_000,   peakerrBonus: 25_000, adjText: "", oldPrice: "$999.90",   price: "$499.90", wasPrice: "",       couponSoldOut: false, couponLabel: "LAST COUPON LEFT",    features: ["100% real followers", "Instant delivery", "Replacement guarantee", "No password required", "100% safe & secure"], buttonText: "", checkoutLink: "https://go.centerpag.com/PPU38CQB5DU", hidden: false, isPopular: false, bestOffer: false, isComparison: false, up5Plans: [], up6Plans: [], upsell02Plans: [] },
  { name: "DEFINITIVE", slug: "1M",   followers: "500,000", bonus: "50,000", total: "1,000,000", peakerrTotal: 1_050_000, peakerrDelivery: 1_000_000, peakerrBonus: 50_000, adjText: "", oldPrice: "$1,999.90", price: "$999.90", wasPrice: "",       couponSoldOut: false, couponLabel: "LAST COUPON LEFT",    features: ["100% real followers", "Instant delivery", "Replacement guarantee", "No password required", "100% safe & secure"], buttonText: "", checkoutLink: "https://go.centerpag.com/PPU38CQC361", hidden: false, isPopular: false, bestOffer: false, isComparison: false, up5Plans: [], up6Plans: [], upsell02Plans: [] },
];

const DEFAULT_NICHE: PlanConfigEntry[] = [
  { ...DEFAULT_NORMAL[0], checkoutLink: "https://go.centerpag.com/PPU38CQB5E0" },
  { ...DEFAULT_NORMAL[1], checkoutLink: "https://go.centerpag.com/PPU38CQB5E2" },
  { ...DEFAULT_NORMAL[2], checkoutLink: "https://go.centerpag.com/PPU38CQB5E3" },
  { ...DEFAULT_NORMAL[3], checkoutLink: "https://go.centerpag.com/PPU38CQB5E5" },
  { ...DEFAULT_NORMAL[4], checkoutLink: "https://go.centerpag.com/PPU38CQB5E6" },
  { ...DEFAULT_NORMAL[5], price: "$299.85", oldPrice: "$599.85", checkoutLink: "https://go.centerpag.com/PPU38CQB5E8" },
  { ...DEFAULT_NORMAL[6], price: "$449.85", oldPrice: "$899.85", checkoutLink: "https://go.centerpag.com/PPU38CQB5EA" },
  { ...DEFAULT_NORMAL[7], price: "$749.85", oldPrice: "$1,499.85", checkoutLink: "https://go.centerpag.com/PPU38CQB5EB" },
  { ...DEFAULT_NORMAL[8], price: "$1,499.85", oldPrice: "$2,999.85", checkoutLink: "https://go.centerpag.com/PPU38CQC365" },
];

const DEFAULT_LIKES: PlanConfigEntry[] = [
  { name: "Known",            slug: "likes-6k",   followers: "6,000",   bonus: "500",   total: "6,000",   peakerrTotal: 6_500,   peakerrDelivery: 6_000,   peakerrBonus: 500,    adjText: "", oldPrice: "$55.80",  price: "$27.90",  wasPrice: "", couponSoldOut: false, couponLabel: "12 COUPONS LEFT", features: ["100% real accounts", "Instant delivery", "No password required", "100% safe & secure"], buttonText: "", checkoutLink: "https://go.centerpag.com/PPU38CQC8RF", hidden: false, isPopular: false, bestOffer: false, isComparison: false, up5Plans: [], up6Plans: [], upsell02Plans: [] },
  { name: "Small Influencer", slug: "likes-10k",  followers: "10,000",  bonus: "1,000", total: "10,000",  peakerrTotal: 11_000,  peakerrDelivery: 10_000,  peakerrBonus: 1_000,  adjText: "", oldPrice: "$75.80",  price: "$37.90",  wasPrice: "", couponSoldOut: false, couponLabel: "5 COUPONS LEFT",  features: ["100% real accounts", "Instant delivery", "No password required", "100% safe & secure"], buttonText: "", checkoutLink: "https://go.centerpag.com/PPU38CQC8RH", hidden: false, isPopular: true,  bestOffer: false, isComparison: false, up5Plans: [], up6Plans: [], upsell02Plans: [] },
  { name: "Local Celebrity",  slug: "likes-40k",  followers: "40,000",  bonus: "4,000", total: "40,000",  peakerrTotal: 44_000,  peakerrDelivery: 40_000,  peakerrBonus: 4_000,  adjText: "", oldPrice: "$235.80", price: "$117.90", wasPrice: "", couponSoldOut: false, couponLabel: "8 COUPONS LEFT",  features: ["100% real accounts", "Instant delivery", "No password required", "100% safe & secure"], buttonText: "", checkoutLink: "https://go.centerpag.com/PPU38CQC8RI", hidden: false, isPopular: false, bestOffer: false, isComparison: false, up5Plans: [], up6Plans: [], upsell02Plans: [] },
  { name: "Digital Influencer", slug: "likes-100k", followers: "100,000", bonus: "10,000", total: "100,000", peakerrTotal: 110_000, peakerrDelivery: 100_000, peakerrBonus: 10_000, adjText: "", oldPrice: "$595.80", price: "$297.90", wasPrice: "", couponSoldOut: false, couponLabel: "3 COUPONS LEFT", features: ["100% real accounts", "Instant delivery", "No password required", "100% safe & secure"], buttonText: "", checkoutLink: "https://go.centerpag.com/PPU38CQC8RD", hidden: false, isPopular: false, bestOffer: false, isComparison: false, up5Plans: [], up6Plans: [], upsell02Plans: [] },
];

const DEFAULT_VIEWS: PlanConfigEntry[] = [
  { name: "Commercial Actor", slug: "views-6k",   followers: "6,000",   bonus: "600",   total: "6,000",   peakerrTotal: 6_600,   peakerrDelivery: 6_000,   peakerrBonus: 600,    adjText: "", oldPrice: "$55.80",  price: "$27.90",  wasPrice: "", couponSoldOut: false, couponLabel: "11 COUPONS LEFT", features: ["Works with Reels & videos", "Instant delivery", "No password required", "100% safe & secure"], buttonText: "", checkoutLink: "https://go.centerpag.com/PPU38CQC8UQ", hidden: false, isPopular: false, bestOffer: false, isComparison: false, up5Plans: [], up6Plans: [], upsell02Plans: [] },
  { name: "Promoter",         slug: "views-10k",  followers: "10,000",  bonus: "1,000", total: "10,000",  peakerrTotal: 11_000,  peakerrDelivery: 10_000,  peakerrBonus: 1_000,  adjText: "", oldPrice: "$75.80",  price: "$37.90",  wasPrice: "", couponSoldOut: false, couponLabel: "5 COUPONS LEFT",  features: ["Works with Reels & videos", "Instant delivery", "No password required", "100% safe & secure"], buttonText: "", checkoutLink: "https://go.centerpag.com/PPU38CQC90A", hidden: false, isPopular: true,  bestOffer: false, isComparison: false, up5Plans: [], up6Plans: [], upsell02Plans: [] },
  { name: "Famous",           slug: "views-40k",  followers: "40,000",  bonus: "4,000", total: "40,000",  peakerrTotal: 44_000,  peakerrDelivery: 40_000,  peakerrBonus: 4_000,  adjText: "", oldPrice: "$235.80", price: "$117.90", wasPrice: "", couponSoldOut: false, couponLabel: "7 COUPONS LEFT",  features: ["Works with Reels & videos", "Instant delivery", "No password required", "100% safe & secure"], buttonText: "", checkoutLink: "https://go.centerpag.com/PPU38CQC90F", hidden: false, isPopular: false, bestOffer: false, isComparison: false, up5Plans: [], up6Plans: [], upsell02Plans: [] },
  { name: "PopStar",          slug: "views-100k", followers: "100,000", bonus: "10,000", total: "100,000", peakerrTotal: 110_000, peakerrDelivery: 100_000, peakerrBonus: 10_000, adjText: "", oldPrice: "$595.80", price: "$297.90", wasPrice: "", couponSoldOut: false, couponLabel: "3 COUPONS LEFT", features: ["Works with Reels & videos", "Instant delivery", "No password required", "100% safe & secure"], buttonText: "", checkoutLink: "https://go.centerpag.com/PPU38CQC90I", hidden: false, isPopular: false, bestOffer: false, isComparison: false, up5Plans: [], up6Plans: [], upsell02Plans: [] },
];

const UPSELL02_FEATURES = ["🎯 Niche-targeted followers", "3x more engagement guaranteed", "Delivery in up to 24h", "Qualified & active audience", "Refill guarantee", "No password required"];
const DEFAULT_UPSELL02: PlanConfigEntry[] = [
  { ...DEFAULT_NICHE[3], slug: "upsell02-20k",  oldPrice: "$69.90",  price: "$34.95", checkoutLink: "https://go.centerpag.com/PPU38CQB37P", hidden: false, isPopular: false, bestOffer: false, features: UPSELL02_FEATURES },
  { ...DEFAULT_NICHE[5], slug: "upsell02-100k", oldPrice: "$199.90", price: "$99.95", checkoutLink: "https://go.centerpag.com/PPU38CQB5F9", hidden: false, isPopular: true,  bestOffer: false, features: UPSELL02_FEATURES },
  { ...DEFAULT_NICHE[6], slug: "upsell02-200k", oldPrice: "$299.90", price: "$149.95", checkoutLink: "https://go.centerpag.com/PPU38CQB5FA", hidden: false, isPopular: false, bestOffer: true,  features: UPSELL02_FEATURES },
  { ...DEFAULT_NICHE[7], slug: "upsell02-400k", oldPrice: "$499.90", price: "$249.95", checkoutLink: "https://go.centerpag.com/PPU38CQB5FB", hidden: false, isPopular: false, bestOffer: false, features: UPSELL02_FEATURES },
];

const KV_KEY: Record<FrontType, string> = {
  normal: "plan_config:normal",
  niche: "plan_config:niche",
  likes: "plan_config:likes",
  views: "plan_config:views",
  upsell02: "plan_config:upsell02",
};
const CHECKOUT_HISTORY_KEY = "plan_checkout_history";

export const PLAN_CONFIG_DEFAULTS: Record<FrontType, PlanConfigEntry[]> = {
  normal: DEFAULT_NORMAL,
  niche: DEFAULT_NICHE,
  likes: DEFAULT_LIKES,
  views: DEFAULT_VIEWS,
  upsell02: DEFAULT_UPSELL02,
};

export async function getPlanConfig(frontType: FrontType): Promise<PlanConfigEntry[]> {
  const key = KV_KEY[frontType];
  const rows = await db.select().from(kvStoreTable).where(eq(kvStoreTable.key, key));
  if (rows.length === 0) return PLAN_CONFIG_DEFAULTS[frontType];
  try {
    const parsed = JSON.parse(rows[0].value) as PlanConfigEntry[];
    if (!Array.isArray(parsed)) return PLAN_CONFIG_DEFAULTS[frontType];
    // Ensure new fields have defaults for backward compat with older stored configs
    return (parsed as Partial<PlanConfigEntry>[]).map((p, i) => {
      const def = PLAN_CONFIG_DEFAULTS[frontType][i];
      const legacyTotal = p.peakerrTotal ?? def?.peakerrTotal ?? 0;
      const usesDefaultSplit =
        p.peakerrDelivery == null &&
        p.peakerrBonus == null &&
        def?.peakerrDelivery != null &&
        legacyTotal === def.peakerrTotal;
      const hasSavedBonus = typeof p.peakerrBonus === "number" && Number.isFinite(p.peakerrBonus);
      const peakerrDelivery: number = p.peakerrDelivery
        ?? (usesDefaultSplit
          ? (def?.peakerrDelivery ?? legacyTotal)
          : (hasSavedBonus ? Math.max(0, legacyTotal - (p.peakerrBonus ?? 0)) : legacyTotal));
      const peakerrBonus: number = p.peakerrBonus
        ?? (usesDefaultSplit ? (def?.peakerrBonus ?? 0) : 0);
      return {
        ...p,
        slug: p.slug ?? def?.slug ?? "",
        peakerrDelivery,
        peakerrBonus,
        peakerrTotal: peakerrDelivery + peakerrBonus,
        up5Plans: p.up5Plans ?? [],
        up6Plans: p.up6Plans ?? [],
        upsell02Plans: p.upsell02Plans ?? [],
      };
    }) as PlanConfigEntry[];
  } catch {
    return PLAN_CONFIG_DEFAULTS[frontType];
  }
}

function parseMoney(value: string): number | null {
  const parsed = Number(value.replace(/[^0-9.]/g, ""));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function isSecureUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * The Admin may edit marketing and delivery values, but the canonical slugs
 * are routing identities used by checkout, webhooks, and fulfillment. Keeping
 * the set and order immutable prevents an offer edit from silently creating a
 * card the server cannot resolve.
 */
export function validatePlanConfig(
  frontType: FrontType,
  plans: unknown,
): { ok: true; plans: PlanConfigEntry[] } | { ok: false; error: string } {
  if (!Array.isArray(plans)) return { ok: false, error: "plans must be an array" };
  const defaults = PLAN_CONFIG_DEFAULTS[frontType];
  if (plans.length !== defaults.length) {
    return { ok: false, error: `This offer front requires exactly ${defaults.length} stable plans` };
  }

  const normalized: PlanConfigEntry[] = [];
  const checkoutLinks = new Set<string>();
  for (let index = 0; index < plans.length; index += 1) {
    const raw = plans[index];
    const fallback = defaults[index];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { ok: false, error: `Plan ${index + 1} is invalid` };
    }
    const entry = raw as Partial<PlanConfigEntry>;
    if (entry.slug !== fallback.slug) {
      return { ok: false, error: `Plan slug "${fallback.slug}" is a stable system identifier and cannot be changed` };
    }
    if (
      typeof entry.name !== "string" ||
      !entry.name.trim() ||
      entry.name.trim().length > 120 ||
      typeof entry.price !== "string" ||
      parseMoney(entry.price) === null ||
      typeof entry.checkoutLink !== "string" ||
      !isSecureUrl(entry.checkoutLink.trim())
    ) {
      return { ok: false, error: `Plan "${fallback.slug}" needs a name, a positive price, and a valid HTTPS checkout link` };
    }

    const delivery = Number(entry.peakerrDelivery ?? entry.peakerrTotal);
    const bonus = Number(entry.peakerrBonus ?? 0);
    if (
      !Number.isInteger(delivery) ||
      !Number.isInteger(bonus) ||
      delivery <= 0 ||
      bonus < 0 ||
      delivery + bonus > 2_000_000
    ) {
      return { ok: false, error: `Plan "${fallback.slug}" has an invalid Peakerr delivery or bonus` };
    }
    const checkoutLink = entry.checkoutLink.trim();
    if (checkoutLinks.has(checkoutLink)) {
      return { ok: false, error: "Each plan in a front must use a different checkout link" };
    }
    checkoutLinks.add(checkoutLink);

    normalized.push({
      ...fallback,
      ...entry,
      name: entry.name.trim(),
      slug: fallback.slug,
      price: entry.price.trim(),
      checkoutLink,
      followers: typeof entry.followers === "string" ? entry.followers : fallback.followers,
      bonus: typeof entry.bonus === "string" ? entry.bonus : fallback.bonus,
      total: typeof entry.total === "string" ? entry.total : fallback.total,
      adjText: typeof entry.adjText === "string" ? entry.adjText : fallback.adjText,
      oldPrice: typeof entry.oldPrice === "string" ? entry.oldPrice : fallback.oldPrice,
      wasPrice: typeof entry.wasPrice === "string" ? entry.wasPrice : fallback.wasPrice,
      couponSoldOut: typeof entry.couponSoldOut === "boolean" ? entry.couponSoldOut : fallback.couponSoldOut,
      couponLabel: typeof entry.couponLabel === "string" ? entry.couponLabel : fallback.couponLabel,
      features: Array.isArray(entry.features) ? entry.features.filter((item): item is string => typeof item === "string").slice(0, 12) : fallback.features,
      buttonText: typeof entry.buttonText === "string" ? entry.buttonText : fallback.buttonText,
      hidden: typeof entry.hidden === "boolean" ? entry.hidden : fallback.hidden,
      isPopular: typeof entry.isPopular === "boolean" ? entry.isPopular : fallback.isPopular,
      bestOffer: typeof entry.bestOffer === "boolean" ? entry.bestOffer : fallback.bestOffer,
      isComparison: typeof entry.isComparison === "boolean" ? entry.isComparison : fallback.isComparison,
      up5Plans: Array.isArray(entry.up5Plans) ? entry.up5Plans.filter((item): item is string => typeof item === "string") : [],
      up6Plans: Array.isArray(entry.up6Plans) ? entry.up6Plans.filter((item): item is string => typeof item === "string") : [],
      upsell02Plans: Array.isArray(entry.upsell02Plans) ? entry.upsell02Plans.filter((item): item is string => typeof item === "string") : [],
      peakerrDelivery: delivery,
      peakerrBonus: bonus,
      peakerrTotal: delivery + bonus,
    });
  }
  return { ok: true, plans: normalized };
}

export async function getCheckoutOfferHistory(): Promise<CheckoutOfferHistoryEntry[]> {
  const rows = await db.select().from(kvStoreTable).where(eq(kvStoreTable.key, CHECKOUT_HISTORY_KEY));
  if (rows.length === 0) return [];
  try {
    const parsed = JSON.parse(rows[0].value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is CheckoutOfferHistoryEntry =>
      entry &&
      typeof entry === "object" &&
      ["normal", "niche", "likes", "views", "upsell02"].includes((entry as CheckoutOfferHistoryEntry).frontType) &&
      typeof (entry as CheckoutOfferHistoryEntry).slug === "string" &&
      typeof (entry as CheckoutOfferHistoryEntry).name === "string" &&
      typeof (entry as CheckoutOfferHistoryEntry).quantity === "number" &&
      typeof (entry as CheckoutOfferHistoryEntry).price === "number" &&
      typeof (entry as CheckoutOfferHistoryEntry).checkoutLink === "string",
    );
  } catch {
    return [];
  }
}

export async function setPlanConfig(frontType: FrontType, plans: PlanConfigEntry[]): Promise<void> {
  const key = KV_KEY[frontType];
  const previous = await getPlanConfig(frontType);
  const history = await getCheckoutOfferHistory();
  const nextHistory = [...history];
  for (const oldPlan of previous) {
    const nextPlan = plans.find((plan) => plan.slug === oldPlan.slug);
    if (!nextPlan || (oldPlan.checkoutLink === nextPlan.checkoutLink && oldPlan.price === nextPlan.price)) continue;
    const oldPrice = parseMoney(oldPlan.price);
    if (oldPrice === null) continue;
    const duplicate = nextHistory.some((entry) =>
      entry.frontType === frontType &&
      entry.slug === oldPlan.slug &&
      entry.checkoutLink === oldPlan.checkoutLink &&
      entry.price === oldPrice,
    );
    if (!duplicate) {
      nextHistory.push({
        frontType,
        slug: oldPlan.slug,
        name: oldPlan.name,
        quantity: oldPlan.peakerrDelivery ?? oldPlan.peakerrTotal,
        price: oldPrice,
        checkoutLink: oldPlan.checkoutLink,
      });
    }
  }
  await db
    .insert(kvStoreTable)
    .values({ key, value: JSON.stringify(plans) })
    .onConflictDoUpdate({
      target: kvStoreTable.key,
      set: { value: JSON.stringify(plans), updatedAt: new Date() },
    });
  // Keep only a bounded, durable history. It lets a legitimate payment from a
  // checkout link replaced in the Admin continue to validate correctly.
  await db
    .insert(kvStoreTable)
    .values({ key: CHECKOUT_HISTORY_KEY, value: JSON.stringify(nextHistory.slice(-200)) })
    .onConflictDoUpdate({
      target: kvStoreTable.key,
      set: { value: JSON.stringify(nextHistory.slice(-200)), updatedAt: new Date() },
    });
}
