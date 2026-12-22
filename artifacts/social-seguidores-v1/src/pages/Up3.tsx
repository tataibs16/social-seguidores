import { useEffect } from "react";
import { track } from "../lib/tracking";
import { usePageTracking } from "../hooks/use-page-tracking";
import { upsellCheckoutUrl } from "../lib/utm-storage";
import { detectAndSetLang, t as tr } from "../lib/lang";
import banImg from "@assets/528898_fc6f3fd942f3416dad318826f17fad36~mv2_1777669720008.avif";
import protectedImg from "@assets/images_1777670723391.png";

const YES_LINK = "https://go.centerpag.com/PPU38CQBBMG";
const PRICE = "$29.90";


export default function Up3() {
  usePageTracking();
  useEffect(() => { detectAndSetLang(); }, []);
  useEffect(() => { track("up3_viewed"); }, []);

  return (
    <div style={{ minHeight: "100vh", background: "#0d0b1e", color: "#fff", fontFamily: "'Inter', sans-serif" }}>

      {/* Wait banner */}
      <div style={{ background: "#dc2626", textAlign: "center", padding: "18px 16px 14px" }}>
        <div style={{ fontSize: "clamp(15px,4vw,20px)", fontWeight: 900, color: "#fef08a", letterSpacing: .4, lineHeight: 1.25, marginBottom: 6 }}>
          WAIT! YOUR PURCHASE IS NOT COMPLETE YET...
        </div>
        <div style={{ fontSize: 13, color: "rgba(255,255,255,0.88)", fontWeight: 500 }}>
          Do not press "back", do not reload or close this page.
        </div>
      </div>

      {/* Steps */}
      <div style={{ background: "#0d0d0d", padding: "16px 14px 4px", display: "flex", gap: 8, justifyContent: "center", flexWrap: "nowrap" }}>
        <div style={{ background: "#14532d", border: "2px solid #16a34a", borderRadius: 10, padding: "10px 10px", textAlign: "center", flex: "1 1 0", minWidth: 0 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#86efac", letterSpacing: .8, marginBottom: 4 }}>✓ STEP 1</div>
          <div style={{ fontSize: 11, fontWeight: 800, color: "#fff", lineHeight: 1.3 }}>YOU HAVE NEW FOLLOWERS</div>
        </div>
        <div style={{ background: "rgba(220,38,38,0.12)", border: "2px solid #dc2626", borderRadius: 10, padding: "10px 10px", textAlign: "center", flex: "1 1 0", minWidth: 0 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#fca5a5", letterSpacing: .8, marginBottom: 4 }}>✓ STEP 2</div>
          <div style={{ fontSize: 11, fontWeight: 800, color: "#fff", lineHeight: 1.3 }}>PROTECT YOUR ACCOUNT AGAINST BANNING</div>
        </div>
        <div style={{ background: "transparent", border: "2px solid rgba(255,255,255,0.18)", borderRadius: 10, padding: "10px 10px", textAlign: "center", flex: "1 1 0", minWidth: 0 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "rgba(255,255,255,0.35)", letterSpacing: .8, marginBottom: 4 }}>✓ STEP 3</div>
          <div style={{ fontSize: 11, fontWeight: 800, color: "rgba(255,255,255,0.35)", lineHeight: 1.3 }}>PURCHASE COMPLETE</div>
        </div>
      </div>

      {/* Warning above one-time notice */}
      <div style={{ background: "#0d0d0d", textAlign: "center", padding: "10px 16px 4px" }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: "#fca5a5" }}>
          ⚠️ This step is very important to prevent Instagram from taking down your account
        </span>
      </div>

      {/* One-time access warning */}
      <div style={{ background: "#0d0d0d", textAlign: "center", padding: "6px 16px 14px" }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: "#fff" }}>You only get access to this page once!</span>
      </div>

      <div style={{ maxWidth: 620, margin: "0 auto", padding: "40px 20px 60px" }}>

        {/* Badge */}
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 24 }}>
          <span style={{
            background: "rgba(239,68,68,0.15)",
            border: "1px solid rgba(239,68,68,0.4)",
            color: "#fca5a5",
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
          <span style={{ background: "linear-gradient(90deg, #a78bfa, #EC4899)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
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
                background: "#1a1a2e",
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
                  color: "#ef4444",
                  textShadow: "0 0 20px rgba(239,68,68,0.8)",
                  lineHeight: 1,
                }}>✕</div>
              </div>
            </div>
            <span style={{
              background: "rgba(239,68,68,0.15)",
              border: "1px solid rgba(239,68,68,0.3)",
              color: "#f87171",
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
                background: "#1a1a2e",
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
              color: "#34d399",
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
          <div style={{ color: "#f87171", fontWeight: 700, fontSize: 14, marginBottom: 12 }}>
            ⚠️ {tr("What happens without protection", "Qué pasa sin protección")}
          </div>
          {[
            tr("Instagram detects unusual follower growth and flags your account", "Instagram detecta un crecimiento inusual de seguidores y marca tu cuenta"),
            tr("Your account gets restricted, shadowbanned or permanently deleted", "Tu cuenta queda restringida, shadowbanned o eliminada permanentemente"),
            tr("You lose all your posts, followers and years of work", "Pierdes todas tus publicaciones, seguidores y años de trabajo"),
            tr("No way to recover — Instagram rarely restores banned accounts", "Sin forma de recuperarla — Instagram rara vez restaura cuentas suspendidas"),
          ].map((item, i) => (
            <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 8, fontSize: 13, color: "rgba(255,255,255,0.65)" }}>
              <span style={{ color: "#f87171", flexShrink: 0, marginTop: 1 }}>✗</span>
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
          <div style={{ color: "#34d399", fontWeight: 700, fontSize: 14, marginBottom: 12 }}>
            🛡️ {tr("What our protection does", "Qué hace nuestra protección")}
          </div>
          {[
            tr("Gradual follower delivery to avoid Instagram's spam detection", "Entrega gradual de seguidores para evitar la detección de spam de Instagram"),
            tr("Accounts are filtered so only safe profiles follow you", "Las cuentas son filtradas para que solo perfiles seguros te sigan"),
            tr("Your account stays under the radar — zero risk of ban", "Tu cuenta permanece bajo el radar — cero riesgo de suspensión"),
            tr("If anything happens, your order is re-delivered for free", "Si algo ocurre, tu pedido se re-entrega gratis"),
          ].map((item, i) => (
            <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 8, fontSize: 13, color: "rgba(255,255,255,0.65)" }}>
              <span style={{ color: "#34d399", flexShrink: 0, marginTop: 1 }}>✓</span>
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
            background: "linear-gradient(90deg, #a78bfa, #EC4899)",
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
              background: "linear-gradient(90deg, #7c3aed, #EC4899)",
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
          Follow-me · {tr("Account Protection · Available 24/7", "Protección de Cuenta · Disponible 24/7")}
        </p>
      </div>
    </div>
  );
}
