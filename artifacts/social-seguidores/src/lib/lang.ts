export type Lang = "en" | "es";

const STORAGE_KEY = "vy_lang";

function safeStorage(): Storage | null {
  try { return typeof window !== "undefined" ? window.sessionStorage : null; } catch { return null; }
}

export function detectAndSetLang(): Lang {
  const params = new URLSearchParams(window.location.search);
  const paramLang = params.get("lang");

  if (paramLang === "es" || paramLang === "en") {
    const l = paramLang as Lang;
    safeStorage()?.setItem(STORAGE_KEY, l);
    return l;
  }

  const stored = safeStorage()?.getItem(STORAGE_KEY) as Lang | null;
  if (stored === "es" || stored === "en") {
    const url = new URL(window.location.href);
    url.searchParams.set("lang", stored);
    window.history.replaceState(null, "", url.toString());
    return stored;
  }

  const device = (
    navigator.language ||
    (navigator.languages && navigator.languages[0]) ||
    "en"
  ).toLowerCase();
  const lang: Lang = device.startsWith("es") ? "es" : "en";

  safeStorage()?.setItem(STORAGE_KEY, lang);
  const url = new URL(window.location.href);
  url.searchParams.set("lang", lang);
  window.history.replaceState(null, "", url.toString());

  return lang;
}

export function getLang(): Lang {
  const params = new URLSearchParams(window.location.search);
  const p = params.get("lang");
  if (p === "es" || p === "en") return p;
  const s = safeStorage()?.getItem(STORAGE_KEY) as Lang | null;
  if (s === "es" || s === "en") return s;
  return "en";
}

export function t(en: string, es: string): string {
  return getLang() === "es" ? es : en;
}

export function appendLangToPath(path: string): string {
  try {
    const lang = getLang();
    const hashIdx = path.indexOf("#");
    const hash = hashIdx >= 0 ? path.slice(hashIdx) : "";
    const noHash = hashIdx >= 0 ? path.slice(0, hashIdx) : path;
    const qIdx = noHash.indexOf("?");
    const base = qIdx >= 0 ? noHash.slice(0, qIdx) : noHash;
    const existingQs = qIdx >= 0 ? noHash.slice(qIdx + 1) : "";
    const params = new URLSearchParams(existingQs);
    params.set("lang", lang);
    return `${base}?${params.toString()}${hash}`;
  } catch {
    return path;
  }
}
