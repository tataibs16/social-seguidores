// Util pra disparar eventos do client. Tracking nunca pode quebrar UX.
// UTMs são gerenciadas pelo módulo utm-storage (persistente em localStorage).

import { captureUtmsFromUrl as captureUtms, getStoredUtms } from "./utm-storage";

const SESSION_KEY = "vy_session_id";

function getOrCreateSessionId(): string {
  try {
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return `nostore-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }
}

// Re-exporta pra preservar a API pública usada por main.tsx etc.
export const captureUtmsFromUrl = captureUtms;

export function track(eventType: string, properties: Record<string, unknown> = {}): void {
  try {
    const utm = getStoredUtms() ?? undefined;

    // Para page_view, inclui a URL bruta capturada ANTES das injeções (armazenada em sessionStorage
    // pelo main.tsx antes de qualquer captureUtmsFromUrl/injectFunnelUtm) para diagnóstico real.
    let finalProperties = properties;
    if (eventType === "page_view") {
      let rawUrlSearch: string | null = null;
      try { rawUrlSearch = sessionStorage.getItem("vy_raw_url_search"); } catch { /* ignore */ }
      const rawParams = new URLSearchParams(rawUrlSearch ?? "");
      const UTM_URL_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "gclid", "src"];
      const utmInUrl = UTM_URL_KEYS.some((k) => rawParams.has(k));
      finalProperties = { ...properties, utmInUrl, rawUrl: rawUrlSearch || "(empty)" };
    }

    const body = JSON.stringify({
      sessionId: getOrCreateSessionId(),
      eventType,
      route: window.location.pathname,
      properties: finalProperties,
      utm,
    });

    void fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch (err) {
    if (typeof console !== "undefined") console.warn("Tracking failed:", err);
  }
}
