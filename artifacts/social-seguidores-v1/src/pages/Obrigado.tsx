import { useEffect, useState, useRef } from "react";
import { track } from "../lib/tracking";
import { usePageTracking } from "../hooks/use-page-tracking";
import { detectAndSetLang, t } from "../lib/lang";

const FILA_INICIAL = 156;
const HORAS_ESTIMADAS = 15;

export default function Obrigado() {
  usePageTracking();
  useEffect(() => {
    detectAndSetLang();
    track("obrigado_viewed");

    // Fire purchase pixels using price saved before the PerfectPay redirect.
    try {
      const priceRaw = localStorage.getItem("vy_checkout_price");
      if (!priceRaw) return; // no pending purchase — page refreshed or direct visit
      const value = parseFloat(priceRaw);
      const currency = "USD";
      localStorage.removeItem("vy_checkout_price"); // remove before firing to avoid double-fire on error

      // Facebook Pixel — Purchase (inline script, always ready)
      (window as { fbq?: (...a: unknown[]) => void }).fbq?.("track", "Purchase", {
        value,
        currency,
        content_type: "product",
      });


    } catch { /* ignore */ }
  }, []);

  const [fila, setFila] = useState(FILA_INICIAL);
  const [horas, setHoras] = useState(HORAS_ESTIMADAS);
  const [minutos, setMinutos] = useState(0);
  const [segundos, setSegundos] = useState(0);
  const totalSegundos = useRef(HORAS_ESTIMADAS * 3600);

  useEffect(() => {
    const iv = setInterval(() => {
      totalSegundos.current = Math.max(0, totalSegundos.current - 1);
      const tSec = totalSegundos.current;
      setHoras(Math.floor(tSec / 3600));
      setMinutos(Math.floor((tSec % 3600) / 60));
      setSegundos(tSec % 60);
    }, 1000);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    const iv = setInterval(() => {
      setFila(f => (f > 1 ? f - 1 : f));
    }, 30000);
    return () => clearInterval(iv);
  }, []);

  const pad = (n: number) => String(n).padStart(2, "0");
  const progresso = Math.round(((FILA_INICIAL - fila) / FILA_INICIAL) * 100);

  return (
    <div style={{
      minHeight: "100vh",
      background: "linear-gradient(135deg, #0a0a1a 0%, #12001f 50%, #0a0a1a 100%)",
      fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      padding: "24px 16px",
      color: "#fff",
    }}>

      <div style={{ position: "fixed", top: 0, left: 0, width: "100%", height: "100%", pointerEvents: "none", overflow: "hidden", zIndex: 0 }}>
        {["🎉","✨","🎊","⭐","💫","🎉","✨","🎊"].map((e, i) => (
          <span key={i} style={{
            position: "absolute",
            top: `${[10,25,60,80,15,45,70,35][i]}%`,
            left: `${(i / 8) * 100}%`,
            fontSize: `${20 + i * 4}px`,
            opacity: 0.12,
            animation: `float ${3 + i * 0.5}s ease-in-out infinite alternate`,
          }}>{e}</span>
        ))}
      </div>

      <div style={{ position: "relative", zIndex: 1, maxWidth: 560, width: "100%", display: "flex", flexDirection: "column", gap: 20 }}>

        <div style={{ textAlign: "center" }}>
          <img src={`${import.meta.env.BASE_URL}instapop-logo.webp`} alt="Instapop" style={{ height: 54, width: "auto", display: "inline-block" }} />
        </div>

        <div style={{
          background: "rgba(255,255,255,0.05)",
          border: "1px solid rgba(255,255,255,0.12)",
          borderRadius: 24,
          padding: "36px 28px",
          textAlign: "center",
          backdropFilter: "blur(16px)",
          boxShadow: "0 0 60px rgba(139,92,246,0.15)",
        }}>
          <div style={{
            width: 84, height: 84, borderRadius: "50%",
            background: "linear-gradient(135deg, #22c55e, #16a34a)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 38, margin: "0 auto 20px",
            boxShadow: "0 0 40px rgba(34,197,94,0.4)",
          }}>✅</div>

          <div style={{
            display: "inline-block",
            background: "rgba(34,197,94,0.15)",
            border: "1px solid rgba(34,197,94,0.4)",
            borderRadius: 999,
            padding: "6px 20px",
            fontSize: 13, fontWeight: 700, color: "#4ade80",
            letterSpacing: "0.05em", marginBottom: 18,
          }}>🎉 {t("ORDER APPROVED", "PEDIDO APROBADO")}</div>

          <h1 style={{ fontSize: "clamp(26px, 5vw, 36px)", fontWeight: 900, lineHeight: 1.25, marginBottom: 12 }}>
            {t("Congratulations! Your order", "¡Felicitaciones! Tu pedido")}<br />
            <span style={{ background: "linear-gradient(90deg, #a855f7, #EC4899)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
              {t("has been confirmed ✨", "ha sido confirmado ✨")}
            </span>
          </h1>

          <p style={{ fontSize: 15, color: "rgba(255,255,255,0.7)", lineHeight: 1.7, marginBottom: 0 }}>
            {t(
              "Thank you for your purchase! Your followers will be delivered within",
              "¡Gracias por tu compra! Tus seguidores serán entregados en"
            )}{" "}
            <strong style={{ color: "#fff" }}>48 {t("hours", "horas")}</strong>.
          </p>
        </div>

        <div style={{
          background: "rgba(139,92,246,0.08)",
          border: "1px solid rgba(139,92,246,0.35)",
          borderRadius: 20,
          padding: "24px 24px",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
            <span style={{ fontSize: 22 }}>📋</span>
            <h2 style={{ fontSize: 16, fontWeight: 800, color: "#e9d5ff" }}>{t("Processing queue", "Cola de procesamiento")}</h2>
            <span style={{
              marginLeft: "auto",
              background: "rgba(139,92,246,0.25)",
              border: "1px solid rgba(139,92,246,0.5)",
              borderRadius: 999,
              padding: "3px 12px",
              fontSize: 12, fontWeight: 700, color: "#c4b5fd",
            }}>{t("LIVE", "EN VIVO")}</span>
          </div>

          <div style={{ display: "flex", gap: 12, marginBottom: 18 }}>
            <div style={{ flex: 1, background: "rgba(0,0,0,0.3)", borderRadius: 14, padding: "16px 14px", textAlign: "center" }}>
              <div style={{ fontSize: 11, color: "rgba(255,255,255,0.45)", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 6 }}>
                {t("Accounts in queue", "Cuentas en cola")}
              </div>
              <div style={{ fontSize: 36, fontWeight: 900, color: "#c4b5fd", lineHeight: 1 }}>{fila}</div>
              <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", marginTop: 4 }}>{t("ahead of you", "antes que tú")}</div>
            </div>

            <div style={{ flex: 1, background: "rgba(0,0,0,0.3)", borderRadius: 14, padding: "16px 14px", textAlign: "center" }}>
              <div style={{ fontSize: 11, color: "rgba(255,255,255,0.45)", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 6 }}>
                {t("Estimated start in", "Inicio estimado en")}
              </div>
              <div style={{ display: "flex", justifyContent: "center", alignItems: "baseline", gap: 2, lineHeight: 1 }}>
                <span style={{ fontSize: 30, fontWeight: 900, color: "#f9a8d4" }}>{pad(horas)}</span>
                <span style={{ fontSize: 16, color: "rgba(255,255,255,0.4)", margin: "0 2px" }}>:</span>
                <span style={{ fontSize: 30, fontWeight: 900, color: "#f9a8d4" }}>{pad(minutos)}</span>
                <span style={{ fontSize: 16, color: "rgba(255,255,255,0.4)", margin: "0 2px" }}>:</span>
                <span style={{ fontSize: 30, fontWeight: 900, color: "#f9a8d4" }}>{pad(segundos)}</span>
              </div>
              <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", marginTop: 4 }}>{t("h · min · sec", "h · min · seg")}</div>
            </div>
          </div>

          <div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "rgba(255,255,255,0.5)", marginBottom: 8 }}>
              <span>{t("Queue position", "Posición en la cola")}</span>
              <span>{fila} {t("accounts remaining", "cuentas restantes")}</span>
            </div>
            <div style={{ height: 10, background: "rgba(255,255,255,0.08)", borderRadius: 99, overflow: "hidden" }}>
              <div style={{
                height: "100%", width: `${Math.max(2, progresso)}%`,
                background: "linear-gradient(90deg, #a855f7, #EC4899)",
                borderRadius: 99, transition: "width 1s ease",
                boxShadow: "0 0 10px rgba(139,92,246,0.6)",
              }} />
            </div>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", marginTop: 6, textAlign: "right" }}>
              {t("Queue advances automatically", "La cola avanza automáticamente")}
            </div>
          </div>
        </div>

        <div style={{
          background: "rgba(139,92,246,0.08)",
          border: "1px solid rgba(139,92,246,0.25)",
          borderRadius: 16, padding: "20px 22px",
          display: "flex", gap: 14, alignItems: "flex-start",
        }}>
          <span style={{ fontSize: 24, flexShrink: 0 }}>⏳</span>
          <div>
            <div style={{ fontWeight: 800, fontSize: 14, color: "#e9d5ff", marginBottom: 5 }}>
              {t("Why does delivery take up to 48 hours?", "¿Por qué la entrega tarda hasta 48 horas?")}
            </div>
            <p style={{ fontSize: 13, color: "rgba(255,255,255,0.65)", lineHeight: 1.7, margin: 0 }}>
              {t(
                "We add followers in a",
                "Añadimos seguidores de forma"
              )}{" "}
              <strong style={{ color: "#c4b5fd" }}>{t("gradual and natural way", "gradual y natural")}</strong>{" "}
              {t("so Instagram", "para que Instagram")}{" "}
              <strong style={{ color: "#c4b5fd" }}>{t("doesn't detect suspicious spikes", "no detecte picos sospechosos")}</strong>{" "}
              {t("and flag your account. It's all for your protection! 🔒", "ni marque tu cuenta. ¡Todo es para tu protección! 🔒")}
            </p>
          </div>
        </div>

        <div style={{
          background: "rgba(234,179,8,0.08)",
          border: "1px solid rgba(234,179,8,0.3)",
          borderRadius: 16, padding: "18px 22px",
          display: "flex", gap: 14, alignItems: "flex-start",
        }}>
          <span style={{ fontSize: 22, flexShrink: 0 }}>💡</span>
          <div>
            <div style={{ fontWeight: 800, fontSize: 14, color: "#fde68a", marginBottom: 4 }}>
              {t("Important tip", "Consejo importante")}
            </div>
            <p style={{ fontSize: 13, color: "rgba(255,255,255,0.65)", lineHeight: 1.6, margin: 0 }}>
              <strong style={{ color: "#fde68a" }}>{t("Do not switch your profile to private", "No cambies tu perfil a privado")}</strong>{" "}
              {t(
                "and keep the same @ you used at checkout throughout the entire delivery period.",
                "y mantén el mismo @ que usaste al pagar durante todo el período de entrega."
              )}
            </p>
          </div>
        </div>

        <div style={{
          background: "rgba(255,255,255,0.03)",
          border: "1px solid rgba(255,255,255,0.08)",
          borderRadius: 16, padding: "18px 22px",
          display: "flex", gap: 14, alignItems: "center",
        }}>
          <span style={{ fontSize: 26, flexShrink: 0 }}>🛡️</span>
          <div>
            <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 2 }}>
              {t("Refill guarantee included", "Garantía de recarga incluida")}
            </div>
            <p style={{ fontSize: 13, color: "rgba(255,255,255,0.6)", margin: 0 }}>
              {t(
                "If any followers drop within the next 30 days, we'll refill them for free.",
                "Si pierdes seguidores en los próximos 30 días, los reponemos gratis."
              )}
            </p>
          </div>
        </div>

        <div style={{ textAlign: "center", fontSize: 12, color: "rgba(255,255,255,0.25)", paddingBottom: 8 }}>
          Follow-me · {t("Secure purchase", "Compra segura")} · {t("24/7 support available", "Soporte disponible 24/7")}
        </div>
      </div>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        @keyframes float {
          from { transform: translateY(0px) rotate(0deg); }
          to { transform: translateY(-20px) rotate(10deg); }
        }
      `}</style>
    </div>
  );
}
