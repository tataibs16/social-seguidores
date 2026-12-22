import { useState, useEffect } from "react";
import { track } from "../lib/tracking";
import { usePageTracking } from "../hooks/use-page-tracking";
import { upsellCheckoutUrl, appendUtmsToPath } from "../lib/utm-storage";
import { detectAndSetLang, t, appendLangToPath } from "../lib/lang";

const YES_LINK_BASE = "https://global.frendz.com.br/kowzpgdqm6";
const NO_LINK_BASE = "/obrigado";

function getFakeAlerts() {
  return [
    { user: "@mike_fitness92", action: t("account flagged by Instagram", "cuenta marcada por Instagram"), time: t("12s ago", "hace 12s") },
    { user: "@travel.with.lisa", action: t("reach dropped 87% after delivery", "alcance bajó 87% tras la entrega"), time: t("34s ago", "hace 34s") },
    { user: "@danielcooks", action: t("account temporarily suspended", "cuenta suspendida temporalmente"), time: t("1m ago", "hace 1m") },
    { user: "@growth.studios", action: t("shadowbanned after follower spike", "shadowban tras aumento de seguidores"), time: t("2m ago", "hace 2m") },
    { user: "@alexcreator_", action: t("account flagged by Instagram", "cuenta marcada por Instagram"), time: t("3m ago", "hace 3m") },
    { user: "@karla.lifestyle", action: t("posting blocked for 48 hours", "publicaciones bloqueadas por 48 horas"), time: t("4m ago", "hace 4m") },
  ];
}

export default function Upsell01() {
  usePageTracking();
  const [seconds, setSeconds] = useState(14 * 60 + 47);
  const [alertIndex, setAlertIndex] = useState(0);
  const [showAlert, setShowAlert] = useState(true);
  const [pulse, setPulse] = useState(true);
  const [showConfirm, setShowConfirm] = useState(false);
  const [scared, setScared] = useState(false);

  useEffect(() => {
    detectAndSetLang();
    track("upsell01_viewed");
  }, []);

  useEffect(() => {
    let triggered = false;
    const onMouseLeave = (e: MouseEvent) => {
      if (triggered) return;
      if (e.clientY <= 5) {
        triggered = true;
        window.location.href = appendLangToPath(appendUtmsToPath("/obrigado"));
      }
    };
    document.addEventListener("mouseleave", onMouseLeave);
    return () => document.removeEventListener("mouseleave", onMouseLeave);
  }, []);

  useEffect(() => {
    const iv = setInterval(() => setSeconds(s => s > 0 ? s - 1 : 0), 1000);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    const iv = setInterval(() => {
      setShowAlert(false);
      setTimeout(() => {
        setAlertIndex(i => (i + 1) % 6);
        setShowAlert(true);
      }, 400);
    }, 4000);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    const iv = setInterval(() => setPulse(p => !p), 700);
    return () => clearInterval(iv);
  }, []);

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  const isUrgent = seconds < 120;
  const alerts = getFakeAlerts();
  const alert = alerts[alertIndex];

  return (
    <div style={{
      minHeight: "100vh",
      background: "#eef1fe",
      fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
      color: "#fff",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      padding: "0 16px 48px",
    }}>

      <div style={{
        width: "100%",
        background: pulse ? "#b3291e" : "#b3291e",
        textAlign: "center",
        padding: "13px 16px",
        fontSize: 13, fontWeight: 900, letterSpacing: "0.05em", color: "#fff",
        transition: "background 0.3s",
        display: "flex", alignItems: "center", justifyContent: "center", gap: 10,
        flexWrap: "wrap" as const,
      }}>
        <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: "50%", background: pulse ? "#fff" : "rgba(14,23,38,0.10)", transition: "background 0.3s", flexShrink: 0 }} />
        ⚠️ {t("YOUR ACCOUNT IS UNPROTECTED — DELIVERY STARTS IN", "TU CUENTA ESTÁ DESPROTEGIDA — LA ENTREGA INICIA EN")} {mm}:{ss}
        <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: "50%", background: pulse ? "#fff" : "rgba(14,23,38,0.10)", transition: "background 0.3s", flexShrink: 0 }} />
      </div>

      <div style={{
        width: "100%",
        background: "rgba(179,41,30,0.1)",
        borderBottom: "1px solid rgba(179,41,30,0.2)",
        padding: "10px 20px",
        display: "flex", alignItems: "center", gap: 10,
        fontSize: 13, color: "#55617a",
        opacity: showAlert ? 1 : 0, transition: "opacity 0.4s",
        justifyContent: "center", flexWrap: "wrap" as const,
      }}>
        <span style={{ color: "#b3291e", fontSize: 16, flexShrink: 0 }}>🔴</span>
        <strong style={{ color: "#1e3ad6" }}>{alert.user}</strong>
        <span>{alert.action}</span>
        <span style={{ color: "#646d7d", fontSize: 12 }}>· {alert.time}</span>
      </div>

      <div style={{ maxWidth: 620, width: "100%", display: "flex", flexDirection: "column", gap: 24, paddingTop: 28 }}>

        <div style={{ textAlign: "center" }}>
          <img src={`${import.meta.env.BASE_URL}instapop-logo.webp`} alt="Instapop" style={{ height: 52, width: "auto", display: "inline-block" }} />
          <p style={{ fontSize: 12, color: "#646d7d", marginTop: 4 }}>
            {t("Account Protection · One-Time Offer", "Protección de Cuenta · Oferta Única")}
          </p>
        </div>

        <div style={{
          background: isUrgent ? "rgba(179,41,30,0.12)" : "rgba(138,82,7,0.08)",
          border: `1px solid ${isUrgent ? "rgba(179,41,30,0.4)" : "rgba(138,82,7,0.35)"}`,
          borderRadius: 18, padding: "18px 24px",
          display: "flex", alignItems: "center", justifyContent: "space-between",
          flexWrap: "wrap" as const, gap: 12,
        }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 800, color: isUrgent ? "#ccd5fb" : "#f0dcb4", letterSpacing: "0.06em", marginBottom: 4 }}>
              🔒 {t("OFFER EXPIRES IN", "LA OFERTA VENCE EN")}
            </div>
            <div style={{ fontSize: 13, color: "#646d7d", lineHeight: 1.5 }}>
              {t("This protection offer won't be shown again after delivery starts", "Esta oferta de protección no se mostrará nuevamente tras el inicio de la entrega")}
            </div>
          </div>
          <div style={{
            background: isUrgent ? "rgba(179,41,30,0.2)" : "rgba(138,82,7,0.15)",
            border: `1px solid ${isUrgent ? "rgba(179,41,30,0.5)" : "rgba(138,82,7,0.4)"}`,
            borderRadius: 12, padding: "10px 20px", textAlign: "center", minWidth: 110,
          }}>
            <div style={{ fontSize: 28, fontWeight: 900, fontFamily: "monospace", color: isUrgent ? "#b3291e" : "#f0dcb4", letterSpacing: "0.1em" }}>
              {mm}:{ss}
            </div>
            <div style={{ fontSize: 11, color: "#646d7d", marginTop: 2, fontWeight: 700 }}>
              {t("MINUTES LEFT", "MINUTOS RESTANTES")}
            </div>
          </div>
        </div>

        <div style={{
          background: "rgba(179,41,30,0.08)",
          border: "1px solid rgba(179,41,30,0.3)",
          borderRadius: 18, padding: "20px 24px",
          display: "flex", alignItems: "center", gap: 16,
        }}>
          <div style={{
            width: 52, height: 52, borderRadius: "50%", flexShrink: 0,
            background: "rgba(179,41,30,0.15)",
            border: `2px solid ${pulse ? "#b3291e" : "rgba(179,41,30,0.4)"}`,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 24, transition: "border-color 0.3s",
            boxShadow: pulse ? "0 0 16px rgba(179,41,30,0.4)" : "none",
          }}>⚠️</div>
          <div>
            <div style={{ fontWeight: 900, fontSize: 15, color: "#1e3ad6", marginBottom: 4 }}>
              {t("Your account is currently UNPROTECTED", "Tu cuenta está actualmente DESPROTEGIDA")}
            </div>
            <div style={{ fontSize: 13, color: "#55617a", lineHeight: 1.6 }}>
              {t(
                "Followers are queued and will start arriving soon. Without the Account Shield, Instagram's detection system will flag the spike in real time.",
                "Los seguidores están en cola y llegarán pronto. Sin el Escudo de Cuenta, el sistema de detección de Instagram marcará el aumento en tiempo real."
              )}
            </div>
          </div>
        </div>

        <div style={{ textAlign: "center" }}>
          <span style={{
            display: "inline-block",
            background: "rgba(138,82,7,0.12)",
            border: "1px solid rgba(138,82,7,0.35)",
            borderRadius: 999, padding: "5px 18px",
            fontSize: 11, fontWeight: 800, color: "#8a5207", letterSpacing: "0.07em", marginBottom: 16,
          }}>🔒 {t("ONE-TIME OFFER — WON'T APPEAR AGAIN", "OFERTA ÚNICA — NO APARECERÁ DE NUEVO")}</span>

          <h1 style={{ fontSize: 28, fontWeight: 900, lineHeight: 1.25, marginBottom: 12 }}>
            {t("Activate the Shield", "Activa el Escudo")}{" "}
            <span style={{ color: "#1e3ad6" }}>{t("Before", "Antes de que")}</span><br />
            <span style={{ background: "#b3291e", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
              {t("Your Followers Start Arriving", "Lleguen tus Seguidores")}
            </span>
          </h1>
          <p style={{ fontSize: 14, color: "#55617a", lineHeight: 1.8, maxWidth: 500, margin: "0 auto" }}>
            {t(
              "Every unprotected order triggers Instagram's detection. Accounts without the shield experience shadowbans, reach drops, and suspensions within 24–72 hours of delivery.",
              "Cada pedido sin protección activa la detección de Instagram. Las cuentas sin escudo sufren shadowban, caída de alcance y suspensiones en 24–72 horas tras la entrega."
            )}
          </p>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div style={{ background: "rgba(179,41,30,0.07)", border: "1px solid rgba(179,41,30,0.22)", borderRadius: 18, padding: "20px 18px" }}>
            <div style={{ fontWeight: 900, fontSize: 13, color: "#1e3ad6", marginBottom: 14, letterSpacing: "0.04em" }}>❌ {t("WITHOUT SHIELD", "SIN ESCUDO")}</div>
            {[
              t("Instant follower spike", "Aumento repentino de seguidores"),
              t("Algorithm flags account", "El algoritmo marca la cuenta"),
              t("Shadowban in 24–72h", "Shadowban en 24–72h"),
              t("Reach drops 60–90%", "El alcance cae 60–90%"),
              t("Possible suspension", "Posible suspensión"),
            ].map((r, i) => (
              <div key={i} style={{ fontSize: 12.5, color: "#55617a", marginBottom: 8, display: "flex", gap: 7, lineHeight: 1.5 }}>
                <span style={{ color: "#b3291e", flexShrink: 0 }}>✗</span>{r}
              </div>
            ))}
          </div>
          <div style={{ background: "rgba(11,130,87,0.07)", border: "1px solid rgba(11,130,87,0.22)", borderRadius: 18, padding: "20px 18px" }}>
            <div style={{ fontWeight: 900, fontSize: 13, color: "#0b7a52", marginBottom: 14, letterSpacing: "0.04em" }}>✅ {t("WITH SHIELD", "CON ESCUDO")}</div>
            {[
              t("Gradual natural delivery", "Entrega gradual y natural"),
              t("Algorithm stays calm", "El algoritmo se mantiene tranquilo"),
              t("Zero flags or warnings", "Sin alertas ni advertencias"),
              t("Reach stays intact", "El alcance se mantiene intacto"),
              t("Account 100% safe", "Cuenta 100% segura"),
            ].map((r, i) => (
              <div key={i} style={{ fontSize: 12.5, color: "#55617a", marginBottom: 8, display: "flex", gap: 7, lineHeight: 1.5 }}>
                <span style={{ color: "#0b8257", flexShrink: 0 }}>✓</span>{r}
              </div>
            ))}
          </div>
        </div>

        <div style={{ background: "rgba(35,64,224,0.06)", border: "1px solid rgba(35,64,224,0.2)", borderRadius: 20, padding: "24px 24px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
            <div style={{ width: 40, height: 40, borderRadius: "50%", background: "#ccd5fb", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, boxShadow: "0 0 16px rgba(35,64,224,0.4)", flexShrink: 0 }}>🛡️</div>
            <div>
              <div style={{ fontWeight: 900, fontSize: 16 }}>{t("Account Shield Protection", "Protección Escudo de Cuenta")}</div>
              <div style={{ fontSize: 12, color: "#646d7d" }}>
                {t("Activates instantly · Covers your full order", "Se activa al instante · Cubre todo tu pedido")}
              </div>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {[
              { icon: "🚀", title: t("Smart Gradual Delivery", "Entrega Gradual Inteligente"), desc: t("Followers drip in naturally, avoiding detection", "Los seguidores llegan de forma natural, evitando la detección") },
              { icon: "📊", title: t("Engagement Warm-Up", "Precalentamiento de Engagement"), desc: t("Simulates organic activity around your account", "Simula actividad orgánica alrededor de tu cuenta") },
              { icon: "🔍", title: t("Algorithm Bypass", "Evasión del Algoritmo"), desc: t("Timed to avoid Instagram's monitoring windows", "Sincronizado para evitar las ventanas de monitoreo de Instagram") },
              { icon: "♻️", title: t("Safe Zone Guarantee", "Garantía de Zona Segura"), desc: t("If flagged anyway, we re-deliver for free", "Si igual es marcada, re-entregamos gratis") },
            ].map((f, i) => (
              <div key={i} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                <div style={{ width: 34, height: 34, borderRadius: 10, background: "rgba(35,64,224,0.15)", border: "1px solid rgba(35,64,224,0.25)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, flexShrink: 0 }}>{f.icon}</div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 13.5, marginBottom: 2 }}>{f.title}</div>
                  <div style={{ fontSize: 12.5, color: "#646d7d", lineHeight: 1.5 }}>{f.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", gap: 10 }}>
          {[
            { num: "98.7%", label: t("Accounts protected", "Cuentas protegidas") },
            { num: "12,400+", label: t("Orders secured", "Pedidos asegurados") },
            { num: "0", label: t("Bans with shield", "Baneos con escudo") },
          ].map((s, i) => (
            <div key={i} style={{ flex: 1, textAlign: "center", background: "rgba(14,23,38,0.04)", border: "1px solid rgba(14,23,38,0.04)", borderRadius: 14, padding: "14px 6px" }}>
              <div style={{ fontSize: 18, fontWeight: 900, background: "#ccd5fb", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>{s.num}</div>
              <div style={{ fontSize: 11, color: "#646d7d", marginTop: 4, fontWeight: 700 }}>{s.label}</div>
            </div>
          ))}
        </div>

        <div style={{ background: "rgba(14,23,38,0.04)", border: "1px solid rgba(35,64,224,0.3)", borderRadius: 24, padding: "30px 28px", textAlign: "center", boxShadow: "0 0 60px rgba(35,64,224,0.08)" }}>
          <div style={{ fontSize: 12, color: "#646d7d", fontWeight: 800, letterSpacing: "0.06em", marginBottom: 10 }}>
            {t("ADD ACCOUNT SHIELD TO YOUR ORDER", "AÑADE EL ESCUDO DE CUENTA A TU PEDIDO")}
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, marginBottom: 4 }}>
            <span style={{ fontSize: 20, color: "#646d7d", textDecoration: "line-through", fontWeight: 700 }}>$57.00</span>
            <span style={{ fontSize: 44, fontWeight: 900, background: "#ccd5fb", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", lineHeight: 1 }}>$27</span>
          </div>
          <div style={{ fontSize: 12, color: "#646d7d", marginBottom: 24 }}>
            {t("One-time payment · No subscription · Instant activation", "Pago único · Sin suscripción · Activación instantánea")}
          </div>

          <a
            href={upsellCheckoutUrl(YES_LINK_BASE)}
            onClick={(e) => { e.preventDefault(); track("upsell01_accepted", { variant: "primary_cta" }); window.location.href = upsellCheckoutUrl(YES_LINK_BASE); }}
            style={{ display: "block", textDecoration: "none", marginBottom: 8 }}
          >
            <div style={{
              background: "#0b8257",
              borderRadius: 16, padding: "20px 24px",
              fontSize: 17, fontWeight: 900, color: "#fff", cursor: "pointer",
              boxShadow: "0 6px 30px rgba(11,122,82,0.45)",
              letterSpacing: "0.01em",
              animation: "greenPulse 2s infinite",
            }}>
              🛡️ {t("Yes! Activate Account Shield — $27", "¡Sí! Activar Escudo de Cuenta — $27")}
            </div>
          </a>
          <div style={{ fontSize: 12, color: "#646d7d", marginBottom: 22 }}>
            🔒 {t("256-bit SSL · Secure checkout · Cancel anytime", "SSL 256-bit · Pago seguro · Cancela cuando quieras")}
          </div>

          {!showConfirm ? (
            <button
              onClick={() => { track("upsell01_skip_clicked"); setShowConfirm(true); setScared(false); }}
              style={{
                background: "rgba(179,41,30,0.08)",
                border: "2px solid rgba(179,41,30,0.6)",
                borderRadius: "50px",
                fontSize: "0.97rem",
                color: "#b3291e",
                cursor: "pointer",
                fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
                fontWeight: 700,
                padding: "13px 36px",
                width: "100%",
                transition: "all 0.2s",
                letterSpacing: "0.2px",
              }}
              onMouseOver={e => { e.currentTarget.style.borderColor = "rgba(179,41,30,0.9)"; e.currentTarget.style.color = "#b3291e"; e.currentTarget.style.background = "rgba(179,41,30,0.15)"; }}
              onMouseOut={e => { e.currentTarget.style.borderColor = "rgba(179,41,30,0.6)"; e.currentTarget.style.color = "#f3c7c2"; e.currentTarget.style.background = "rgba(179,41,30,0.08)"; }}
            >
              {t("No thanks, I'll skip protection →", "No gracias, saltaré la protección →")}
            </button>
          ) : (
            <div style={{ background: "rgba(179,41,30,0.12)", border: "1px solid rgba(179,41,30,0.35)", borderRadius: 16, padding: "20px", textAlign: "left" }}>
              <div style={{ fontWeight: 900, fontSize: 14, color: "#1e3ad6", marginBottom: 10 }}>
                ⚠️ {t("Are you sure? Read before skipping:", "¿Estás seguro? Lee antes de saltar:")}
              </div>
              <div style={{ fontSize: 13, color: "#55617a", lineHeight: 1.75, marginBottom: 16 }}>
                {t(
                  "Without the Account Shield, your followers will be delivered all at once. Instagram's system detects spikes like this and may",
                  "Sin el Escudo de Cuenta, tus seguidores serán entregados de golpe. El sistema de Instagram detecta picos así y puede"
                )}{" "}
                <strong style={{ color: "#1e3ad6" }}>{t("shadowban, limit, or suspend", "hacer shadowban, limitar o suspender")}</strong>{" "}
                {t(
                  "your account within 24–72 hours. This offer disappears when you leave this page.",
                  "tu cuenta en 24–72 horas. Esta oferta desaparece cuando abandonas esta página."
                )}
              </div>
              <a
                href={upsellCheckoutUrl(YES_LINK_BASE)}
                onClick={(e) => { e.preventDefault(); track("upsell01_accepted", { variant: "scary_confirm" }); window.location.href = upsellCheckoutUrl(YES_LINK_BASE); }}
                style={{ display: "block", textDecoration: "none", marginBottom: 10 }}
              >
                <div style={{ background: "#ccd5fb", borderRadius: 12, padding: "14px", fontSize: 14, fontWeight: 900, color: "#fff", cursor: "pointer", textAlign: "center" }}>
                  🛡️ {t("OK, protect my account — $27", "Ok, proteger mi cuenta — $27")}
                </div>
              </a>
              <a
                href={appendLangToPath(appendUtmsToPath(NO_LINK_BASE))}
                style={{ display: "block", fontSize: 12, color: "#646d7d", textDecoration: "none", textAlign: "center", cursor: "pointer", fontWeight: 600 }}
                onClick={() => { track("upsell01_skipped"); setScared(true); }}
              >
                {t("I understand the risk, skip protection anyway", "Entiendo el riesgo, saltar la protección de todas formas")}
              </a>
              {scared && (
                <div style={{ marginTop: 12, fontSize: 12, color: "#1e3ad6", fontWeight: 700, textAlign: "center" }}>
                  ⚠️ {t("Your account will be delivered without protection. Good luck. 😬", "Tu cuenta será entregada sin protección. Buena suerte. 😬")}
                </div>
              )}
            </div>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {[
            { name: "Sarah M.", handle: "@sarahfitness", text: t("Got the shield and my account stayed completely safe. Friends who skipped it had their reach drop by 80% after buying followers.", "Activé el escudo y mi cuenta estuvo completamente segura. Amigos que lo saltaron vieron su alcance caer 80% tras comprar seguidores.") },
            { name: "James T.", handle: "@jamestravels", text: t("Best $27 I ever spent. My account grew smoothly with zero issues. Totally worth it for the peace of mind.", "Los mejores $27 que gasté. Mi cuenta creció sin problemas. Totalmente vale la pena por la tranquilidad.") },
          ].map((testimonial, i) => (
            <div key={i} style={{ background: "rgba(14,23,38,0.04)", border: "1px solid rgba(14,23,38,0.04)", borderRadius: 16, padding: "16px 18px" }}>
              <div style={{ display: "flex", gap: 2, marginBottom: 8 }}>{[...Array(5)].map((_, j) => <span key={j} style={{ color: "#8a5207", fontSize: 13 }}>★</span>)}</div>
              <p style={{ fontSize: 13, color: "#55617a", lineHeight: 1.7, marginBottom: 8 }}>"{testimonial.text}"</p>
              <div style={{ fontSize: 12.5, fontWeight: 800 }}>{testimonial.name} <span style={{ color: "#646d7d", fontWeight: 600 }}>{testimonial.handle}</span></div>
            </div>
          ))}
        </div>

        <div style={{ textAlign: "center", fontSize: 11, color: "#646d7d" }}>
          Instapop · {t("Account Protection · Available 24/7", "Protección de Cuenta · Disponible 24/7")}
        </div>
      </div>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        @keyframes greenPulse {
          0%, 100% { box-shadow: 0 6px 30px rgba(11,122,82,0.45); }
          50% { box-shadow: 0 6px 40px rgba(11,122,82,0.75); }
        }
      `}</style>
    </div>
  );
}
