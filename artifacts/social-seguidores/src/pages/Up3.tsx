import { useEffect, useState } from "react";
import { track } from "../lib/tracking";
import { usePageTracking } from "../hooks/use-page-tracking";
import { upsellCheckoutUrl } from "../lib/utm-storage";
import { detectAndSetLang, t as tr } from "../lib/lang";
import banImg from "@assets/528898_fc6f3fd942f3416dad318826f17fad36~mv2_1777669720008.avif";
import protectedImg from "@assets/images_1777670723391.png";

const YES_LINK = "https://go.centerpag.com/PPU38CQBBMG";
const PRICE = "$29.90";

function fmt(s: number) {
  const m = Math.floor(s / 60);
  const sc = s % 60;
  return `${String(m).padStart(2, "0")}:${String(sc).padStart(2, "0")}`;
}

export default function Up3() {
  usePageTracking();
  const [seconds, setSeconds] = useState(4 * 60 + 59);

  useEffect(() => { detectAndSetLang(); }, []);
  useEffect(() => { track("up3_viewed"); }, []);
  useEffect(() => {
    const iv = setInterval(() => setSeconds((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(iv);
  }, []);

  return (
    <div style={{ minHeight: "100vh", background: "#eef1fe", color: "#fff", fontFamily: "'Inter', sans-serif" }}>

      {/* Top banner */}
      <div style={{
        background: "linear-gradient(90deg, #fdecea, #b3291e)",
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
        ⚠️ {tr("INSTAGRAM ACCOUNT AT RISK — Protection expires in:", "CUENTA EN RIESGO — La protección expira en:")} {fmt(seconds)}
      </div>

      <div style={{ maxWidth: 620, margin: "0 auto", padding: "40px 20px 60px" }}>

        {/* Badge */}
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 24 }}>
          <span style={{
            background: "rgba(239,68,68,0.15)",
            border: "1px solid rgba(239,68,68,0.4)",
            color: "#ccd5fb",
            borderRadius: 20,
            padding: "5px 14px",
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: 1,
          }}>
            🛡️ {tr("ACCOUNT PROTECTION SHIELD", "ESCUDO DE PROTECCIÓN DE CUENTA")}
          </span>
        </div>

        {/* Title */}
        <h1 style={{ textAlign: "center", fontSize: "clamp(28px, 6vw, 42px)", fontWeight: 800, lineHeight: 1.2, marginBottom: 16 }}>
          {tr("Protect your", "Protege tu")}{" "}
          <span style={{ background: "linear-gradient(90deg, #ccd5fb, #2340e0)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            Instagram
          </span>
          <br />
          {tr("Account", "Cuenta")}
        </h1>

        {/* Subtitle */}
        <p style={{ textAlign: "center", color: "rgba(255,255,255,0.55)", fontSize: 15, lineHeight: 1.6, marginBottom: 36 }}>
          {tr(
            "Instagram has been banning accounts for any reason — especially after a sudden spike in followers. One wrong move and your account is gone forever.",
            "Instagram ha estado suspendiendo cuentas por cualquier razón — especialmente tras un aumento repentino de seguidores. Un movimiento equivocado y tu cuenta desaparece para siempre.",
          )}
        </p>

        {/* Phone mockup section */}
        <div style={{ display: "flex", gap: 24, alignItems: "center", justifyContent: "center", marginBottom: 36, flexWrap: "wrap" }}>

          {/* Without protection */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
            <div style={{ position: "relative" }}>
              {/* Phone frame */}
              <div style={{
                background: "#eef1fe",
                border: "2px solid rgba(239,68,68,0.4)",
                borderRadius: 24,
                padding: 8,
                width: 160,
                boxShadow: "0 0 24px rgba(239,68,68,0.2)",
              }}>
                <img
                  src={banImg}
                  alt="Instagram ban screen"
                  style={{ width: "100%", borderRadius: 18, display: "block", filter: "brightness(0.7)" }}
                />
              </div>
              {/* Big X overlay */}
              <div style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                pointerEvents: "none",
              }}>
                <div style={{
                  fontSize: 64,
                  fontWeight: 900,
                  color: "#b3291e",
                  textShadow: "0 0 20px rgba(239,68,68,0.8)",
                  lineHeight: 1,
                }}>✕</div>
              </div>
            </div>
            <span style={{
              background: "rgba(239,68,68,0.15)",
              border: "1px solid rgba(239,68,68,0.3)",
              color: "#f3c7c2",
              fontSize: 11,
              fontWeight: 700,
              padding: "4px 12px",
              borderRadius: 20,
              letterSpacing: 0.5,
            }}>
              {tr("WITHOUT PROTECTION", "SIN PROTECCIÓN")}
            </span>
          </div>

          {/* Arrow */}
          <div style={{ fontSize: 28, color: "rgba(255,255,255,0.2)", fontWeight: 300 }}>→</div>

          {/* With protection */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
            <div style={{ position: "relative" }}>
              {/* Phone frame */}
              <div style={{
                background: "#eef1fe",
                border: "2px solid rgba(16,185,129,0.5)",
                borderRadius: 24,
                padding: 8,
                width: 160,
                boxShadow: "0 0 24px rgba(16,185,129,0.2)",
              }}>
                <img
                  src={protectedImg}
                  alt="Instagram Advanced Protection"
                  style={{ width: "100%", borderRadius: 18, display: "block" }}
                />
              </div>
            </div>
            <span style={{
              background: "rgba(16,185,129,0.15)",
              border: "1px solid rgba(16,185,129,0.3)",
              color: "#0b8257",
              fontSize: 11,
              fontWeight: 700,
              padding: "4px 12px",
              borderRadius: 20,
              letterSpacing: 0.5,
            }}>
              {tr("WITH PROTECTION", "CON PROTECCIÓN")}
            </span>
          </div>
        </div>

        {/* Risk warning card */}
        <div style={{
          background: "rgba(239,68,68,0.07)",
          border: "1px solid rgba(239,68,68,0.25)",
          borderRadius: 14,
          padding: "20px 24px",
          marginBottom: 16,
        }}>
          <div style={{ color: "#f3c7c2", fontWeight: 700, fontSize: 14, marginBottom: 12 }}>
            ⚠️ {tr("What happens without protection", "Qué pasa sin protección")}
          </div>
          {[
            tr("Instagram detects unusual follower growth and flags your account", "Instagram detecta un crecimiento inusual de seguidores y marca tu cuenta"),
            tr("Your account gets restricted, shadowbanned or permanently deleted", "Tu cuenta queda restringida, shadowbanned o eliminada permanentemente"),
            tr("You lose all your posts, followers and years of work", "Pierdes todas tus publicaciones, seguidores y años de trabajo"),
            tr("No way to recover — Instagram rarely restores banned accounts", "Sin forma de recuperarla — Instagram rara vez restaura cuentas suspendidas"),
          ].map((item, i) => (
            <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 8, fontSize: 13, color: "rgba(255,255,255,0.65)" }}>
              <span style={{ color: "#f3c7c2", flexShrink: 0, marginTop: 1 }}>✗</span>
              {item}
            </div>
          ))}
        </div>

        {/* Protection benefits card */}
        <div style={{
          background: "rgba(16,185,129,0.07)",
          border: "1px solid rgba(16,185,129,0.25)",
          borderRadius: 14,
          padding: "20px 24px",
          marginBottom: 24,
        }}>
          <div style={{ color: "#0b8257", fontWeight: 700, fontSize: 14, marginBottom: 12 }}>
            🛡️ {tr("What our protection does", "Qué hace nuestra protección")}
          </div>
          {[
            tr("Gradual follower delivery to avoid Instagram's spam detection", "Entrega gradual de seguidores para evitar la detección de spam de Instagram"),
            tr("Accounts are filtered so only safe profiles follow you", "Las cuentas son filtradas para que solo perfiles seguros te sigan"),
            tr("Your account stays under the radar — zero risk of ban", "Tu cuenta permanece bajo el radar — cero riesgo de suspensión"),
            tr("If anything happens, your order is re-delivered for free", "Si algo ocurre, tu pedido se re-entrega gratis"),
          ].map((item, i) => (
            <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 8, fontSize: 13, color: "rgba(255,255,255,0.65)" }}>
              <span style={{ color: "#0b8257", flexShrink: 0, marginTop: 1 }}>✓</span>
              {item}
            </div>
          ))}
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
            🛡️ {tr("ACTIVATE ACCOUNT PROTECTION", "ACTIVAR PROTECCIÓN DE CUENTA")}
          </div>

          <div style={{
            fontSize: 52,
            fontWeight: 900,
            background: "linear-gradient(90deg, #ccd5fb, #2340e0)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            lineHeight: 1.1,
            marginBottom: 6,
          }}>
            {PRICE}
          </div>

          <div style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, marginBottom: 20 }}>
            {tr("One-time · Covers your entire order", "Una sola vez · Cubre todo tu pedido")}
          </div>

          <a
            href={upsellCheckoutUrl(YES_LINK)}
            onClick={() => { track("up3_accepted"); try { (window as { fbq?: (...args: unknown[]) => void }).fbq?.("track", "InitiateCheckout"); } catch { /* ignore */ } }}
            style={{
              display: "block",
              background: "linear-gradient(90deg, #2340e0, #2340e0)",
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
            🛡️ {tr("PROTECT MY ACCOUNT", "PROTEGER MI CUENTA")} — {PRICE}
          </a>

          <p style={{ color: "rgba(255,255,255,0.3)", fontSize: 12, margin: 0 }}>
            🔒 {tr(
              "Instant activation · Your account stays safe · One-time payment",
              "Activación instantánea · Tu cuenta permanece segura · Pago único",
            )}
          </p>
        </div>

        {/* Footer */}
        <p style={{ textAlign: "center", color: "rgba(255,255,255,0.2)", fontSize: 12, marginTop: 32 }}>
          InstaPop · {tr("Account Protection · Available 24/7", "Protección de Cuenta · Disponible 24/7")}
        </p>
      </div>
    </div>
  );
}
