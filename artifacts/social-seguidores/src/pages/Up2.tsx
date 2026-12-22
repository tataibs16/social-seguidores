import { useEffect, useState } from "react";
import { track } from "../lib/tracking";
import { usePageTracking } from "../hooks/use-page-tracking";
import { upsellCheckoutUrl } from "../lib/utm-storage";
import { detectAndSetLang, t as tr } from "../lib/lang";

const YES_LINK = "https://go.centerpag.com/PPU38CQBBL4";

function fmt(s: number) {
  const m = Math.floor(s / 60);
  const sc = s % 60;
  return `${String(m).padStart(2, "0")}:${String(sc).padStart(2, "0")}`;
}

export default function Up2() {
  usePageTracking();
  const [seconds, setSeconds] = useState(4 * 60 + 40);

  useEffect(() => { detectAndSetLang(); }, []);
  useEffect(() => { track("up2_viewed"); }, []);
  useEffect(() => {
    const iv = setInterval(() => setSeconds((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(iv);
  }, []);

  return (
    <div className="flash flash-page" style={{ minHeight: "100vh", background: "#0d0b1e", color: "#fff", fontFamily: "'Inter', sans-serif" }}>

      {/* Top banner */}
      <div style={{
        background: "linear-gradient(90deg, #6d28d9, #7c3aed)",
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
        🔒 {tr("INSTAGRAM VERIFICATION REQUIRED", "VERIFICACIÓN DE INSTAGRAM REQUERIDA")} — {tr("Time left:", "Tiempo restante:")} {fmt(seconds)}
      </div>

      <div style={{ maxWidth: 600, margin: "0 auto", padding: "40px 20px 60px" }}>

        {/* Badge */}
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 24 }}>
          <span style={{
            background: "rgba(139,92,246,0.15)",
            border: "1px solid rgba(139,92,246,0.4)",
            color: "#a78bfa",
            borderRadius: 20,
            padding: "5px 14px",
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: 1,
          }}>
            ✅ {tr("ONE-TIME ACCOUNT VERIFICATION", "VERIFICACIÓN ÚNICA DE CUENTA")}
          </span>
        </div>

        {/* Title */}
        <h1 style={{ textAlign: "center", fontSize: "clamp(28px, 6vw, 42px)", fontWeight: 800, lineHeight: 1.2, marginBottom: 16 }}>
          {tr("Confirm your", "Confirma que tu")}{" "}
          <span style={{ background: "linear-gradient(90deg, #a78bfa, #ec4899)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            Instagram
          </span>
          <br />
          {tr("is really", "realmente es")}{" "}
          <span style={{ background: "linear-gradient(90deg, #ec4899, #f97316)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            {tr("yours", "tuyo")}
          </span>
        </h1>

        {/* Subtitle */}
        <p style={{ textAlign: "center", color: "rgba(255,255,255,0.55)", fontSize: 15, lineHeight: 1.6, marginBottom: 32 }}>
          {tr(
            "Many people were entering other people's Instagram accounts. To protect every customer, we now require a quick ownership check.",
            "Muchas personas estaban ingresando cuentas de Instagram ajenas. Para proteger a cada cliente, ahora requerimos una verificación rápida de propiedad.",
          )}
        </p>

        {/* Refundable fee card */}
        <div style={{
          background: "rgba(16,185,129,0.07)",
          border: "1px solid rgba(16,185,129,0.3)",
          borderRadius: 14,
          padding: "20px 24px",
          marginBottom: 20,
          textAlign: "center",
        }}>
          <div style={{ color: "#34d399", fontWeight: 700, fontSize: 15, marginBottom: 8 }}>
            💚 {tr("100% Refundable Verification Fee", "Tarifa de Verificación 100% Reembolsable")}
          </div>
          <p style={{ color: "rgba(255,255,255,0.65)", fontSize: 14, lineHeight: 1.6, margin: 0 }}>
            {tr("We charge a", "Cobramos una tarifa de")}{" "}
            <strong style={{ color: "#fff" }}>$29.90</strong>{" "}
            {tr(
              "fee to confirm the account belongs to you — and the full amount is",
              "para confirmar que la cuenta te pertenece — y el monto total es",
            )}{" "}
            <strong style={{ color: "#34d399" }}>
              {tr("credited back to your account", "acreditado de vuelta en tu cuenta")}
            </strong>{" "}
            {tr("the moment ownership is confirmed.", "en el momento en que se confirma la propiedad.")}
          </p>
        </div>

        {/* Comparison grid */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 20 }}>
          {/* Without verification */}
          <div style={{
            background: "rgba(239,68,68,0.07)",
            border: "1px solid rgba(239,68,68,0.25)",
            borderRadius: 14,
            padding: "18px 16px",
          }}>
            <div style={{ color: "#f87171", fontWeight: 700, fontSize: 12, letterSpacing: 0.8, marginBottom: 14 }}>
              ✗ {tr("WITHOUT VERIFICATION", "SIN VERIFICACIÓN")}
            </div>
            {[
              tr("Anyone could submit your @username", "Cualquiera puede enviar tu @usuario"),
              tr("Followers sent to the wrong account", "Seguidores enviados a la cuenta equivocada"),
              tr("No way to prove the account is yours", "Sin forma de probar que la cuenta es tuya"),
              tr("Refunds and refills become impossible", "Reembolsos y recargas se vuelven imposibles"),
              tr("Real owners get scammed by strangers", "Los dueños reales son estafados por extraños"),
            ].map((item, i) => (
              <div key={i} style={{ display: "flex", gap: 8, alignItems: "flex-start", marginBottom: 8, fontSize: 13, color: "rgba(255,255,255,0.65)" }}>
                <span style={{ color: "#f87171", flexShrink: 0 }}>✗</span>
                {item}
              </div>
            ))}
          </div>

          {/* With verification */}
          <div style={{
            background: "rgba(16,185,129,0.07)",
            border: "1px solid rgba(16,185,129,0.25)",
            borderRadius: 14,
            padding: "18px 16px",
          }}>
            <div style={{ color: "#34d399", fontWeight: 700, fontSize: 12, letterSpacing: 0.8, marginBottom: 14 }}>
              ✓ {tr("WITH VERIFICATION", "CON VERIFICACIÓN")}
            </div>
            {[
              tr("Account ownership is confirmed", "Se confirma la propiedad de la cuenta"),
              tr("Followers go to the right Instagram", "Los seguidores van al Instagram correcto"),
              tr("Full refund + refill protection", "Reembolso completo + protección de recarga"),
              tr("Order is locked to you only", "El pedido está bloqueado solo para ti"),
              tr("$29.90 returned right after confirmation", "$29.90 devuelto justo después de la confirmación"),
            ].map((item, i) => (
              <div key={i} style={{ display: "flex", gap: 8, alignItems: "flex-start", marginBottom: 8, fontSize: 13, color: "rgba(255,255,255,0.65)" }}>
                <span style={{ color: "#34d399", flexShrink: 0 }}>✓</span>
                {item}
              </div>
            ))}
          </div>
        </div>

        {/* How it works */}
        <div style={{
          background: "rgba(99,102,241,0.08)",
          border: "1px solid rgba(99,102,241,0.2)",
          borderRadius: 14,
          padding: "20px 24px",
          marginBottom: 28,
        }}>
          <div style={{ color: "#818cf8", fontWeight: 700, fontSize: 14, marginBottom: 10 }}>
            🔵 {tr("How verification works", "Cómo funciona la verificación")}
          </div>
          <p style={{ color: "rgba(255,255,255,0.6)", fontSize: 14, lineHeight: 1.7, margin: 0 }}>
            {tr(
              "We charge a small",
              "Cobramos una pequeña tarifa de",
            )}{" "}
            <strong style={{ color: "#fff" }}>$29.90</strong>{" "}
            {tr(
              "fee and run an automated ownership check against your @username. As soon as the account is confirmed as yours, the full",
              "y ejecutamos una verificación automática de propiedad contra tu @usuario. Tan pronto como la cuenta sea confirmada como tuya, el total de",
            )}{" "}
            <strong style={{ color: "#fff" }}>$29.90 {tr("is refunded", "es reembolsado")}</strong>{" "}
            {tr(
              "and your order is released for delivery — usually in under 5 minutes.",
              "y tu pedido se libera para entrega — generalmente en menos de 5 minutos.",
            )}
          </p>
        </div>

        {/* CTA card */}
        <div style={{
          background: "rgba(139,92,246,0.1)",
          border: "1px solid rgba(139,92,246,0.3)",
          borderRadius: 16,
          padding: "28px 24px",
          textAlign: "center",
        }}>
          <div style={{ color: "rgba(255,255,255,0.5)", fontSize: 11, fontWeight: 700, letterSpacing: 1.2, marginBottom: 12 }}>
            🔒 {tr("CONFIRM INSTAGRAM OWNERSHIP", "CONFIRMAR PROPIEDAD DE INSTAGRAM")}
          </div>

          <div style={{
            fontSize: 52,
            fontWeight: 900,
            background: "linear-gradient(90deg, #a78bfa, #ec4899)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            lineHeight: 1.1,
            marginBottom: 8,
          }}>
            $29.90
          </div>

          <div style={{ color: "#34d399", fontSize: 13, fontWeight: 600, marginBottom: 20 }}>
            ✅ {tr("100% refunded after confirmation", "100% reembolsado tras la confirmación")}
          </div>

          <a
            href={upsellCheckoutUrl(YES_LINK)}
            onClick={() => { track("up2_accepted"); try { (window as { fbq?: (...args: unknown[]) => void }).fbq?.("track", "InitiateCheckout"); } catch { /* ignore */ } }}
            style={{
              display: "block",
              background: "linear-gradient(90deg, #7c3aed, #ec4899)",
              color: "#fff",
              borderRadius: 12,
              padding: "18px 24px",
              fontWeight: 800,
              fontSize: 16,
              textDecoration: "none",
              letterSpacing: 0.5,
              boxShadow: "0 4px 24px rgba(139,92,246,0.4)",
              transition: "opacity .2s",
              marginBottom: 12,
            }}
            onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.9")}
            onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
          >
            🔒 {tr("CONFIRM MY INSTAGRAM — $29.90", "CONFIRMAR MI INSTAGRAM — $29.90")}
          </a>

          <p style={{ color: "rgba(255,255,255,0.35)", fontSize: 12, margin: 0 }}>
            ✅ {tr(
              "Fully refundable · Instant verification · Order released right after",
              "Totalmente reembolsable · Verificación instantánea · Pedido liberado justo después",
            )}
          </p>
        </div>

        {/* Footer */}
        <p style={{ textAlign: "center", color: "rgba(255,255,255,0.2)", fontSize: 12, marginTop: 32 }}>
          Insta Flash · {tr("Account Verification · Available 24/7", "Verificación de Cuenta · Disponible 24/7")}
        </p>
      </div>

      <style>{`
        @media (max-width: 480px) {
          .up2-compare { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  );
}
