import { useEffect, useState } from "react";
import { track } from "../lib/tracking";
import { usePageTracking } from "../hooks/use-page-tracking";
import { upsellCheckoutUrl } from "../lib/utm-storage";
import { detectAndSetLang, t as tr } from "../lib/lang";

const YES_LINK = "https://go.centerpag.com/PLACEHOLDER_UP4";
const PRICE = "$19.90";

function fmt(s: number) {
  const m = Math.floor(s / 60);
  const sc = s % 60;
  return `${String(m).padStart(2, "0")}:${String(sc).padStart(2, "0")}`;
}

export default function Up4() {
  usePageTracking();
  const [seconds, setSeconds] = useState(9 * 60 + 59);

  useEffect(() => { detectAndSetLang(); }, []);
  useEffect(() => { track("up4_viewed"); }, []);
  useEffect(() => {
    const iv = setInterval(() => setSeconds((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(iv);
  }, []);

  return (
    <div className="flash flash-page" style={{ minHeight: "100vh", background: "#0a0a14", color: "#fff", fontFamily: "'Inter', sans-serif" }}>

      {/* Top urgency banner */}
      <div style={{
        background: "linear-gradient(90deg, #1e3a5f, #1d4ed8)",
        color: "#fff",
        textAlign: "center",
        padding: "10px 16px",
        fontSize: 13,
        fontWeight: 700,
        letterSpacing: 0.5,
        position: "sticky",
        top: 0,
        zIndex: 100,
      }}>
        ⏳ {tr("OFFER EXPIRES IN:", "OFERTA EXPIRA EN:")} {fmt(seconds)} — {tr("One-time add-on for your order", "Complemento único para tu pedido")}
      </div>

      <div style={{ maxWidth: 620, margin: "0 auto", padding: "40px 20px 60px" }}>

        {/* Badge */}
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 24 }}>
          <span style={{
            background: "rgba(59,130,246,0.15)",
            border: "1px solid rgba(59,130,246,0.4)",
            color: "#93c5fd",
            borderRadius: 20,
            padding: "5px 14px",
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: 1,
          }}>
            🔒 {tr("FOLLOWER RETENTION GUARANTEE", "GARANTÍA DE RETENCIÓN DE SEGUIDORES")}
          </span>
        </div>

        {/* Headline */}
        <h1 style={{ textAlign: "center", fontSize: "clamp(26px, 6vw, 40px)", fontWeight: 900, lineHeight: 1.2, marginBottom: 16 }}>
          {tr("Your followers arrived.", "Tus seguidores llegaron.")}{" "}
          <span style={{ background: "linear-gradient(90deg, #f97316, #ef4444)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            {tr("Will they stay?", "¿Se quedarán?")}
          </span>
        </h1>

        {/* Sub */}
        <p style={{ textAlign: "center", color: "rgba(255,255,255,0.55)", fontSize: 15, lineHeight: 1.7, marginBottom: 36 }}>
          {tr(
            "Instagram's algorithm is ruthless. When it detects a sudden spike in followers — even if they're 100% real — it quietly removes them within days. Most people don't even notice until it's too late.",
            "El algoritmo de Instagram es implacable. Cuando detecta un aumento repentino de seguidores — incluso si son 100% reales — los elimina silenciosamente en días. La mayoría no lo nota hasta que es demasiado tarde.",
          )}
        </p>

        {/* The hidden problem */}
        <div style={{
          background: "rgba(239,68,68,0.07)",
          border: "1px solid rgba(239,68,68,0.2)",
          borderRadius: 16,
          padding: "24px",
          marginBottom: 20,
        }}>
          <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 16, color: "#fca5a5" }}>
            🚨 {tr("Why Instagram removes your followers", "Por qué Instagram elimina tus seguidores")}
          </div>

          {[
            {
              icon: "📈",
              title: tr("Unnatural growth speed", "Velocidad de crecimiento antinatural"),
              desc: tr(
                "When 5,000 followers arrive in 24h, Instagram's AI flags it as suspicious — even if every single profile is real and active.",
                "Cuando 5,000 seguidores llegan en 24h, la IA de Instagram lo marca como sospechoso — incluso si cada perfil es real y activo.",
              ),
            },
            {
              icon: "🔍",
              title: tr("Pattern detection", "Detección de patrones"),
              desc: tr(
                "The algorithm compares your growth curve to millions of organic accounts. Any sudden spike triggers an automatic review.",
                "El algoritmo compara tu curva de crecimiento con millones de cuentas orgánicas. Cualquier pico repentino activa una revisión automática.",
              ),
            },
            {
              icon: "🗑️",
              title: tr("Silent removal", "Eliminación silenciosa"),
              desc: tr(
                "Instagram doesn't warn you. It quietly removes followers it considers 'suspicious' — and your count drops with no explanation.",
                "Instagram no te avisa. Elimina silenciosamente los seguidores que considera 'sospechosos' — y tu contador baja sin explicación.",
              ),
            },
          ].map((item, i) => (
            <div key={i} style={{
              display: "flex",
              gap: 14,
              alignItems: "flex-start",
              marginBottom: i < 2 ? 16 : 0,
              padding: "14px",
              background: "rgba(0,0,0,0.2)",
              borderRadius: 10,
            }}>
              <span style={{ fontSize: 22, flexShrink: 0, lineHeight: 1 }}>{item.icon}</span>
              <div>
                <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4, color: "#fca5a5" }}>{item.title}</div>
                <div style={{ fontSize: 13, color: "rgba(255,255,255,0.5)", lineHeight: 1.6 }}>{item.desc}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Stat callout */}
        <div style={{
          background: "rgba(251,191,36,0.08)",
          border: "1px solid rgba(251,191,36,0.25)",
          borderRadius: 12,
          padding: "16px 20px",
          marginBottom: 20,
          display: "flex",
          gap: 14,
          alignItems: "center",
        }}>
          <span style={{ fontSize: 28, flexShrink: 0 }}>⚠️</span>
          <p style={{ margin: 0, fontSize: 13, color: "rgba(255,255,255,0.65)", lineHeight: 1.6 }}>
            <strong style={{ color: "#fbbf24" }}>
              {tr(
                "Without retention protection, up to 20–30% of followers can disappear within the first 7 days.",
                "Sin protección de retención, hasta el 20–30% de los seguidores puede desaparecer en los primeros 7 días.",
              )}
            </strong>{" "}
            {tr(
              "This is not a bug — it's Instagram's anti-spam system doing exactly what it was designed to do.",
              "Esto no es un error — es el sistema anti-spam de Instagram haciendo exactamente lo que fue diseñado para hacer.",
            )}
          </p>
        </div>

        {/* The solution */}
        <div style={{
          background: "rgba(16,185,129,0.07)",
          border: "1px solid rgba(16,185,129,0.25)",
          borderRadius: 16,
          padding: "24px",
          marginBottom: 28,
        }}>
          <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 16, color: "#34d399" }}>
            ✅ {tr("What the Retention Guarantee covers", "Qué cubre la Garantía de Retención")}
          </div>
          {[
            tr("30-day monitoring of your follower count after delivery", "Monitoreo de 30 días de tu conteo de seguidores después de la entrega"),
            tr("If any followers drop within 30 days, we replace them free of charge", "Si algún seguidor cae en 30 días, lo reemplazamos sin costo adicional"),
            tr("Replacement delivered gradually so Instagram doesn't flag it again", "Reemplazo entregado gradualmente para que Instagram no lo detecte de nuevo"),
            tr("No need to place a new order, no questions asked", "No necesitas hacer un nuevo pedido, sin preguntas"),
            tr("Valid for the full quantity of your order", "Válido para la cantidad completa de tu pedido"),
          ].map((item, i) => (
            <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 10, fontSize: 13, color: "rgba(255,255,255,0.65)" }}>
              <span style={{ color: "#34d399", flexShrink: 0, marginTop: 1, fontWeight: 700 }}>✓</span>
              {item}
            </div>
          ))}
        </div>

        {/* CTA card */}
        <div style={{
          background: "linear-gradient(135deg, rgba(29,78,216,0.15), rgba(99,102,241,0.15))",
          border: "1px solid rgba(99,102,241,0.35)",
          borderRadius: 20,
          padding: "32px 24px",
          textAlign: "center",
        }}>
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: 1.2, color: "rgba(255,255,255,0.4)", marginBottom: 12 }}>
            🔒 {tr("ADD TO YOUR ORDER — ONE TIME ONLY", "AÑADIR A TU PEDIDO — SOLO UNA VEZ")}
          </div>

          <div style={{ marginBottom: 6 }}>
            <span style={{
              fontSize: 56,
              fontWeight: 900,
              background: "linear-gradient(90deg, #60a5fa, #818cf8)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              lineHeight: 1.1,
            }}>
              {PRICE}
            </span>
          </div>

          <div style={{ color: "rgba(255,255,255,0.35)", fontSize: 12, marginBottom: 24 }}>
            {tr("One-time · 30-day coverage · Covers your entire order", "Una sola vez · Cobertura de 30 días · Cubre todo tu pedido")}
          </div>

          <a
            href={upsellCheckoutUrl(YES_LINK)}
            onClick={() => {
              track("up4_accepted");
              try { (window as { fbq?: (...args: unknown[]) => void }).fbq?.("track", "InitiateCheckout"); } catch { /* ignore */ }
            }}
            style={{
              display: "block",
              background: "linear-gradient(90deg, #1d4ed8, #4f46e5)",
              color: "#fff",
              borderRadius: 14,
              padding: "20px 24px",
              fontWeight: 800,
              fontSize: 16,
              textDecoration: "none",
              letterSpacing: 0.3,
              boxShadow: "0 4px 28px rgba(99,102,241,0.45)",
              marginBottom: 14,
              transition: "opacity .2s",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.9")}
            onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
          >
            🔒 {tr("YES — GUARANTEE MY FOLLOWERS STAY", "SÍ — GARANTIZAR QUE MIS SEGUIDORES SE QUEDEN")} — {PRICE}
          </a>

          <a
            href="/obrigado"
            onClick={() => track("up4_declined")}
            style={{
              display: "block",
              color: "rgba(255,255,255,0.25)",
              fontSize: 12,
              textDecoration: "none",
              padding: "8px",
              transition: "color .2s",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.color = "rgba(255,255,255,0.5)")}
            onMouseLeave={(e) => (e.currentTarget.style.color = "rgba(255,255,255,0.25)")}
          >
            {tr(
              "No thanks — I'll risk losing my followers",
              "No gracias — arriesgaré perder mis seguidores",
            )}
          </a>

          <p style={{ color: "rgba(255,255,255,0.3)", fontSize: 11, marginTop: 8, marginBottom: 0 }}>
            🔐 {tr("Secure checkout · Instant activation · Cancel anytime", "Pago seguro · Activación instantánea · Cancela cuando quieras")}
          </p>
        </div>

        {/* Footer */}
        <p style={{ textAlign: "center", color: "rgba(255,255,255,0.15)", fontSize: 11, marginTop: 32 }}>
          Insta Flash · {tr("Follower Retention Guarantee · 30-day coverage", "Garantía de Retención · Cobertura de 30 días")}
        </p>

      </div>
    </div>
  );
}
