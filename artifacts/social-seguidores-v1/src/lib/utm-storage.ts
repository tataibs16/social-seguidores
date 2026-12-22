// UTM storage — single source of truth for all UTM capture, persistence and propagation.
//
// RULES:
//   1. URL params → REPLACE stored UTMs entirely (fresh ad click clears old session data).
//   2. No URL params → keep stored UTMs (returning visitor / SPA navigation).
//   3. Organic fallback (source=organic, medium=direct) only when no utm_source after 1/2.
//   4. `src` always receives the funnel ID (unless URL carries a real src from the ad).
//   5. `utm_content` receives the funnel ID only when no real campaign content exists.
//
// Storage: localStorage (primary, survives reloads) + sessionStorage (mirror for compat).
// All functions are silent — UTM tracking must never break UX.

const UTM_KEY = "vy_utm";

const TRACKED_PARAMS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "src",
  "fbclid",
  "gclid",
  "front",
] as const;

// Only true campaign signals trigger the REPLACE strategy in captureUtmsFromUrl.
// Internal funnel params (front, src) must never replace real campaign data when
// they appear alone in a shared/bookmarked URL.
const CAMPAIGN_PARAMS = [
  "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content",
  "fbclid", "gclid",
] as const;

export type UtmRecord = Record<string, string>;

function safeLocal(): Storage | null {
  try { return typeof window !== "undefined" ? window.localStorage : null; } catch { return null; }
}

function safeSession(): Storage | null {
  try { return typeof window !== "undefined" ? window.sessionStorage : null; } catch { return null; }
}

export function getStoredUtms(): UtmRecord | null {
  for (const store of [safeLocal(), safeSession()]) {
    try {
      if (!store) continue;
      const raw = store.getItem(UTM_KEY);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") continue;
      const out: UtmRecord = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === "string" && v.length > 0) out[k] = v;
      }
      if (Object.keys(out).length > 0) return out;
    } catch { /* ignore */ }
  }
  return null;
}

function persistUtms(utm: UtmRecord): void {
  if (!utm || Object.keys(utm).length === 0) return;
  const json = JSON.stringify(utm);
  for (const store of [safeLocal(), safeSession()]) {
    try { store?.setItem(UTM_KEY, json); } catch { /* ignore */ }
  }
}

function hasUnresolvedMacro(v: string): boolean {
  return /\{\{[^}]+\}\}/.test(v);
}

// Rescues UTMs that the Replit proxy dropped when redirecting GET / → /v1/.
// The proxy sends a 302 to /v1/ without query params, but browsers include the
// full original URL in the Referer header on the follow-up request.  The server
// reads that Referer, extracts UTM params, and sets a short-lived cookie
// `vy_utm_ref`.  This function reads that cookie and merges the rescued params
// into storage — only for keys that captureUtmsFromUrl() did NOT already set.
// Must be called AFTER captureUtmsFromUrl() so URL params always win.
export function captureUtmsFromReferrerCookie(): void {
  try {
    if (typeof document === "undefined") return;
    const match = document.cookie.match(/(?:^|;\s*)vy_utm_ref=([^;]*)/);
    if (!match) return;
    const raw = decodeURIComponent(match[1]);
    const params = new URLSearchParams(raw);
    const found: UtmRecord = {};
    for (const k of TRACKED_PARAMS) {
      const v = params.get(k);
      if (v && !hasUnresolvedMacro(v)) found[k] = v;
    }
    if (Object.keys(found).length === 0) return;
    // Merge: existing stored UTMs (set by captureUtmsFromUrl) win over cookie.
    const existing = getStoredUtms() ?? {};
    const merged: UtmRecord = { ...found, ...existing };
    persistUtms(merged);
    // Consume the cookie so it is only applied once.
    document.cookie = "vy_utm_ref=; Path=/; Max-Age=0; SameSite=Lax";
  } catch { /* ignore */ }
}

// Reads UTMs from the current page URL.
// REPLACE fires only when at least one CAMPAIGN param is present in the URL —
//   a true ad-click signal. Internal params (front, src) alone must NOT trigger
//   REPLACE because injected or shared URLs like /v1/?front=v1 would otherwise
//   wipe out real Facebook campaign data stored from a previous page load.
// If nothing is in the URL → keeps stored UTMs (SPA navigation, returning visitor).
// Unresolved ad-platform macros ({{campaign.name}} etc.) are silently dropped.
export function captureUtmsFromUrl(): void {
  try {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const campaign: UtmRecord = {};
    for (const k of CAMPAIGN_PARAMS) {
      const v = params.get(k);
      if (v && !hasUnresolvedMacro(v)) campaign[k] = v;
    }
    const internal: UtmRecord = {};
    for (const k of ["front", "src"] as const) {
      const v = params.get(k);
      if (v && !hasUnresolvedMacro(v)) internal[k] = v;
    }
    if (Object.keys(campaign).length > 0) {
      // Fresh ad click: REPLACE everything with new campaign data + any internal params.
      persistUtms({ ...campaign, ...internal });
    } else if (Object.keys(internal).length > 0) {
      // Only internal params: merge into existing storage, do not replace.
      const existing = getStoredUtms() ?? {};
      persistUtms({ ...existing, ...internal });
    }
    // No tracked params at all → leave storage untouched.
  } catch { /* ignore */ }
}

// Adds utm_source + utm_medium when no source has been captured.
// Must be called AFTER captureUtmsFromUrl().
// If fbclid was captured from the URL → visitor came via a Facebook ad click;
// label as facebook/cpc instead of organic so PerfectPay reflects the real source.
export function injectOrganicFallback(): void {
  try {
    if (typeof window === "undefined") return;
    const existing = getStoredUtms() ?? {};
    if (existing.utm_source) return;
    if (existing.fbclid) {
      persistUtms({ ...existing, utm_source: "facebook", utm_medium: "cpc" });
      return;
    }
    persistUtms({ ...existing, utm_source: "organic", utm_medium: "direct" });
  } catch { /* ignore */ }
}

// Stamps front=<frontId> in both the address bar and storage.
export function injectFrontParam(frontId: string): void {
  try {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("front") !== frontId) {
      url.searchParams.set("front", frontId);
      window.history.replaceState(null, "", url.toString());
    }
    const existing = getStoredUtms() ?? {};
    persistUtms({ ...existing, front: frontId });
  } catch { /* ignore */ }
}

// Stamps funnel identification into storage:
//   • `src` always receives the funnel ID (unless URL already carries a real src value).
//   • `utm_content` receives the funnel ID only when no real campaign content exists —
//     i.e. when the ad platform did not set utm_content to an ad name.
export function injectFunnelUtm(funnelId: string): void {
  try {
    if (typeof window === "undefined") return;
    const urlParams = new URLSearchParams(window.location.search);
    const existing = getStoredUtms() ?? {};
    const updates: UtmRecord = {};

    // src: always stamp funnel ID unless the URL already has a real src.
    if (!urlParams.get("src")) {
      updates.src = funnelId;
    }

    // utm_content: stamp funnel ID only when no real campaign value is present.
    // "Real" means: (a) non-macro value in the current URL, or
    //               (b) a stored value that doesn't start with "funil"
    //                   (i.e. set by an ad click, not by a previous injectFunnelUtm call).
    const urlContent = urlParams.get("utm_content");
    const hasRealContent =
      (!!urlContent && !hasUnresolvedMacro(urlContent)) ||
      (!!existing.utm_content && !existing.utm_content.startsWith("funil"));
    if (!hasRealContent) {
      updates.utm_content = funnelId;
      // Do NOT write utm_content to the address bar. A URL like /v1/?utm_content=funilv1
      // shared or bookmarked by an organic visitor would trigger REPLACE in
      // captureUtmsFromUrl for the next person, poisoning their campaign attribution.
      // Storage-only is sufficient — appendUtmsToUrl sends it to the checkout link.
    }

    if (Object.keys(updates).length > 0) {
      persistUtms({ ...existing, ...updates });
    }
  } catch { /* ignore */ }
}

// Appends stored UTMs to an external URL (e.g. PerfectPay checkout).
// Does not overwrite params already present in the base URL.
export function appendUtmsToUrl(baseUrl: string): string {
  try {
    const utm = getStoredUtms();
    if (!utm) return baseUrl;
    const url = new URL(baseUrl, typeof window !== "undefined" ? window.location.origin : undefined);
    for (const [k, v] of Object.entries(utm)) {
      if (!url.searchParams.has(k)) url.searchParams.set(k, v);
    }
    return url.toString();
  } catch { return baseUrl; }
}

// Appends stored UTMs to an internal SPA path (preserves hash and existing query params).
export function appendUtmsToPath(path: string): string {
  try {
    const utm = getStoredUtms();
    if (!utm || Object.keys(utm).length === 0) return path;
    const hashIdx = path.indexOf("#");
    const hash = hashIdx >= 0 ? path.slice(hashIdx) : "";
    const noHash = hashIdx >= 0 ? path.slice(0, hashIdx) : path;
    const qIdx = noHash.indexOf("?");
    const base = qIdx >= 0 ? noHash.slice(0, qIdx) : noHash;
    const existingQs = qIdx >= 0 ? noHash.slice(qIdx + 1) : "";
    const params = new URLSearchParams(existingQs);
    for (const [k, v] of Object.entries(utm)) {
      if (!params.has(k)) params.set(k, v);
    }
    const qs = params.toString();
    return `${base}${qs ? "?" + qs : ""}${hash}`;
  } catch { return path; }
}

// Builds the checkout URL for upsell pages (adds obp=1 + upsell=true + UTMs + template).
export function upsellCheckoutUrl(baseUrl: string): string {
  try {
    const sep = baseUrl.includes("?") ? "&" : "?";
    const withObp = baseUrl + sep + "obp=1";
    const withUtms = appendUtmsToUrl(withObp);
    const url = new URL(withUtms, typeof window !== "undefined" ? window.location.origin : undefined);
    url.searchParams.set("template", "9");
    url.searchParams.set("upsell", "true");
    try {
      const name = typeof window !== "undefined" ? sessionStorage.getItem("instapop_customer_name") : null;
      if (name) url.searchParams.set("name", name);
    } catch { /* ignore */ }
    return url.toString();
  } catch { return baseUrl; }
}
