import { useState, useEffect } from "react";
import { usePageTracking } from "../hooks/use-page-tracking";
import { detectAndSetLang, t } from "../lib/lang";

type Step = "form" | "searching" | "confirm" | "done";

function getReasons() {
  return [
    t("Followers were not delivered", "Los seguidores no fueron entregados"),
    t("Delivery took longer than expected", "La entrega tardó más de lo esperado"),
    t("Quality did not meet my expectations", "La calidad no cumplió mis expectativas"),
    t("I changed my mind", "Cambié de opinión"),
    t("I was charged incorrectly", "Me cobraron incorrectamente"),
    t("Other reason", "Otro motivo"),
  ];
}

function randomOrderId() {
  return "VYR-" + Math.random().toString(36).slice(2, 8).toUpperCase();
}

const S: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: "linear-gradient(135deg, #0a0a1a 0%, #12001f 50%, #0a0a1a 100%)",
    fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: "32px 16px",
    color: "#fff",
  },
  wrap: { maxWidth: 500, width: "100%", display: "flex", flexDirection: "column", gap: 20 },
  card: {
    background: "rgba(255,255,255,0.05)",
    border: "1px solid rgba(255,255,255,0.12)",
    borderRadius: 24,
    padding: "36px 32px",
    backdropFilter: "blur(16px)",
    boxShadow: "0 0 60px rgba(139,92,246,0.1)",
  },
  label: {
    fontSize: 12, fontWeight: 800, color: "rgba(255,255,255,0.45)",
    marginBottom: 8, display: "block", letterSpacing: "0.07em",
    textTransform: "uppercase" as const,
  },
  input: {
    width: "100%", background: "rgba(255,255,255,0.06)",
    border: "1px solid rgba(255,255,255,0.13)", borderRadius: 14,
    padding: "14px 18px", color: "#fff", fontSize: 15,
    fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    outline: "none", boxSizing: "border-box" as const,
    marginBottom: 20, transition: "border-color 0.2s",
  },
  select: {
    width: "100%", background: "rgba(20,5,40,0.97)",
    border: "1px solid rgba(255,255,255,0.13)", borderRadius: 14,
    padding: "14px 18px", color: "#fff", fontSize: 15,
    fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    outline: "none", boxSizing: "border-box" as const,
    marginBottom: 28, appearance: "none" as const,
  },
  btnPrimary: {
    width: "100%", background: "linear-gradient(90deg, #a855f7, #EC4899)",
    border: "none", borderRadius: 14, padding: "17px", color: "#fff",
    fontSize: 16, fontWeight: 900, cursor: "pointer", letterSpacing: "0.01em",
    boxShadow: "0 4px 24px rgba(139,92,246,0.45)",
  },
  btnOutline: {
    width: "100%", background: "transparent",
    border: "1px solid rgba(255,255,255,0.15)", borderRadius: 14,
    padding: "14px", color: "rgba(255,255,255,0.5)",
    fontSize: 14, fontWeight: 700, cursor: "pointer", marginTop: 10,
  },
  btnRed: {
    width: "100%", background: "linear-gradient(90deg, #dc2626, #ef4444)",
    border: "none", borderRadius: 14, padding: "17px", color: "#fff",
    fontSize: 16, fontWeight: 900, cursor: "pointer",
    boxShadow: "0 4px 20px rgba(220,38,38,0.35)", marginBottom: 10,
  },
  tag: {
    display: "inline-block", borderRadius: 999, padding: "5px 16px",
    fontSize: 11, fontWeight: 800, letterSpacing: "0.07em",
    marginBottom: 20, textTransform: "uppercase" as const,
  },
};

export default function Refund() {
  usePageTracking();
  const reasons = getReasons();
  const [step, setStep] = useState<Step>("form");
  const [email, setEmail] = useState("");
  const [instagram, setInstagram] = useState("");
  const [reason, setReason] = useState(reasons[0]);
  const [error, setError] = useState("");
  const [dots, setDots] = useState(".");
  const [progress, setProgress] = useState(0);
  const [orderId] = useState(() => randomOrderId());

  useEffect(() => { detectAndSetLang(); }, []);

  useEffect(() => {
    if (step !== "searching") return;
    const dotsIv = setInterval(() => setDots(d => d.length >= 3 ? "." : d + "."), 400);
    const progIv = setInterval(() => {
      setProgress(p => {
        if (p >= 100) { clearInterval(progIv); return 100; }
        return p + Math.random() * 16 + 5;
      });
    }, 280);
    const timer = setTimeout(() => setStep("confirm"), 3000);
    return () => { clearInterval(dotsIv); clearInterval(progIv); clearTimeout(timer); };
  }, [step]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !instagram.trim()) {
      setError(t("Please fill in your email and Instagram handle to continue.", "Por favor completa tu email y usuario de Instagram para continuar."));
      return;
    }
    if (!/\S+@\S+\.\S+/.test(email)) {
      setError(t("Please enter a valid email address.", "Por favor ingresa un email válido."));
      return;
    }
    setError("");
    setProgress(0);
    setStep("searching");
  };

  const ig = instagram.trim().replace(/^@/, "");

  return (
    <div style={S.page}>
      <div style={S.wrap}>

        <div style={{ textAlign: "center", marginBottom: 4 }}>
          <img src={`${import.meta.env.BASE_URL}instapop-logo.webp`} alt="Instapop" style={{ height: 54, width: "auto", display: "inline-block" }} />
          <p style={{ fontSize: 12, color: "rgba(255,255,255,0.3)", marginTop: 5, letterSpacing: "0.03em" }}>
            {t("Refund Center · 24/7 Support", "Centro de Reembolsos · Soporte 24/7")}
          </p>
        </div>

        {step === "form" && (
          <div style={S.card}>
            <span style={{ ...S.tag, background: "rgba(139,92,246,0.15)", border: "1px solid rgba(139,92,246,0.35)", color: "#c4b5fd" }}>
              🛡️ {t("Money-Back Guarantee", "Garantía de Devolución")}
            </span>
            <h1 style={{ fontSize: 22, fontWeight: 900, marginBottom: 8, lineHeight: 1.3 }}>
              {t("Request a Refund", "Solicitar un Reembolso")}
            </h1>
            <p style={{ fontSize: 14, color: "rgba(255,255,255,0.5)", marginBottom: 28, lineHeight: 1.75 }}>
              {t(
                "Fill in the details below. We'll locate your order and process your refund quickly and securely.",
                "Completa los datos a continuación. Localizaremos tu pedido y procesaremos tu reembolso de forma rápida y segura."
              )}
            </p>

            <form onSubmit={handleSubmit}>
              <label style={S.label}>{t("Email used at checkout", "Email utilizado en el pago")}</label>
              <input
                style={S.input}
                type="email"
                placeholder="your@email.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                autoComplete="email"
              />

              <label style={S.label}>{t("Instagram Username", "Usuario de Instagram")}</label>
              <input
                style={S.input}
                type="text"
                placeholder="@yourinstagram"
                value={instagram}
                onChange={e => setInstagram(e.target.value)}
              />

              <label style={S.label}>{t("Reason for refund", "Motivo del reembolso")}</label>
              <select style={S.select} value={reason} onChange={e => setReason(e.target.value)}>
                {reasons.map(r => <option key={r} value={r}>{r}</option>)}
              </select>

              {error && (
                <div style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)", borderRadius: 12, padding: "11px 16px", fontSize: 13, color: "#fca5a5", marginBottom: 18, lineHeight: 1.5 }}>
                  ⚠️ {error}
                </div>
              )}

              <button type="submit" style={S.btnPrimary}>
                🔍 {t("Find My Order", "Buscar mi Pedido")}
              </button>
            </form>

            <div style={{ display: "flex", justifyContent: "center", gap: 18, marginTop: 22, flexWrap: "wrap" as const }}>
              {[
                t("🔒 100% Secure", "🔒 100% Seguro"),
                t("⚡ Fast Process", "⚡ Proceso Rápido"),
                t("✅ Real Guarantee", "✅ Garantía Real"),
              ].map(b => (
                <span key={b} style={{ fontSize: 11, color: "rgba(255,255,255,0.28)", fontWeight: 700 }}>{b}</span>
              ))}
            </div>
          </div>
        )}

        {step === "searching" && (
          <div style={{ ...S.card, textAlign: "center" }}>
            <div style={{ fontSize: 44, marginBottom: 18 }}>🔍</div>
            <h2 style={{ fontSize: 21, fontWeight: 900, marginBottom: 10 }}>
              {t("Looking up your order", "Buscando tu pedido")}{dots}
            </h2>
            <p style={{ fontSize: 14, color: "rgba(255,255,255,0.45)", marginBottom: 28, lineHeight: 1.7 }}>
              {t("Searching for", "Buscando")} <strong style={{ color: "#c4b5fd" }}>@{ig}</strong> {t("in our system. Just a moment.", "en nuestro sistema. Un momento.")}
            </p>

            <div style={{ background: "rgba(255,255,255,0.06)", borderRadius: 99, height: 7, overflow: "hidden", marginBottom: 24 }}>
              <div style={{
                height: "100%", width: `${Math.min(progress, 100)}%`,
                background: "linear-gradient(90deg, #a855f7, #EC4899)",
                borderRadius: 99, transition: "width 0.3s ease",
                boxShadow: "0 0 10px rgba(139,92,246,0.5)",
              }} />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 12, textAlign: "left" }}>
              {[
                { label: t("Verifying email address", "Verificando dirección de email"), done: progress > 22 },
                { label: t("Locating account", "Localizando cuenta") + " @" + ig, done: progress > 55 },
                { label: t("Confirming order details", "Confirmando detalles del pedido"), done: progress > 85 },
              ].map((item, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 13.5, color: item.done ? "#86efac" : "rgba(255,255,255,0.3)", fontWeight: item.done ? 700 : 500, transition: "color 0.4s" }}>
                  <span style={{ fontSize: 15, flexShrink: 0 }}>{item.done ? "✅" : "⏳"}</span>
                  {item.label}
                </div>
              ))}
            </div>
          </div>
        )}

        {step === "confirm" && (
          <div style={S.card}>
            <span style={{ ...S.tag, background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.3)", color: "#86efac" }}>
              ✅ {t("Order Found", "Pedido Encontrado")}
            </span>
            <h2 style={{ fontSize: 21, fontWeight: 900, marginBottom: 8 }}>{t("Confirm your refund", "Confirma tu reembolso")}</h2>
            <p style={{ fontSize: 14, color: "rgba(255,255,255,0.45)", marginBottom: 24, lineHeight: 1.7 }}>
              {t(
                "We found your order. Review the details below and confirm if you'd like to proceed with the refund.",
                "Encontramos tu pedido. Revisa los detalles a continuación y confirma si deseas proceder con el reembolso."
              )}
            </p>

            <div style={{ background: "rgba(139,92,246,0.06)", border: "1px solid rgba(139,92,246,0.2)", borderRadius: 18, padding: "20px 22px", marginBottom: 20, display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 12, fontWeight: 800, color: "rgba(255,255,255,0.4)", letterSpacing: "0.06em", textTransform: "uppercase" as const }}>{t("Order ID", "ID del Pedido")}</span>
                <span style={{ fontWeight: 900, fontFamily: "monospace", fontSize: 15, color: "#c4b5fd", letterSpacing: "0.05em" }}>{orderId}</span>
              </div>
              <div style={{ height: 1, background: "rgba(255,255,255,0.06)" }} />
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 12, fontWeight: 800, color: "rgba(255,255,255,0.4)", letterSpacing: "0.06em", textTransform: "uppercase" as const }}>Instagram</span>
                <span style={{ fontWeight: 900, fontSize: 15 }}>@{ig}</span>
              </div>
            </div>

            <div style={{ background: "rgba(234,179,8,0.07)", border: "1px solid rgba(234,179,8,0.2)", borderRadius: 12, padding: "12px 16px", fontSize: 13, color: "rgba(255,255,255,0.55)", lineHeight: 1.7, marginBottom: 24 }}>
              <strong style={{ color: "#fde68a" }}>{t("Reason:", "Motivo:")}</strong> {reason}
            </div>

            <p style={{ fontSize: 13, color: "rgba(255,255,255,0.35)", lineHeight: 1.7, marginBottom: 22, textAlign: "center" }}>
              {t("By confirming, we'll open the refund process. The amount will be returned in", "Al confirmar, iniciaremos el proceso de reembolso. El monto será devuelto en")}{" "}
              <strong style={{ color: "rgba(255,255,255,0.6)" }}>30 {t("days", "días")}</strong>.
            </p>

            <button style={S.btnRed} onClick={() => setStep("done")}>
              {t("Confirm Refund Request", "Confirmar Solicitud de Reembolso")}
            </button>
            <button style={S.btnOutline} onClick={() => setStep("form")}>
              ← {t("Go Back", "Volver")}
            </button>
          </div>
        )}

        {step === "done" && (
          <div style={{ ...S.card, textAlign: "center" }}>
            <div style={{
              width: 72, height: 72, borderRadius: "50%",
              background: "linear-gradient(135deg, #a855f7, #EC4899)",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 32, margin: "0 auto 20px",
              boxShadow: "0 0 40px rgba(139,92,246,0.4)",
            }}>✓</div>

            <span style={{ ...S.tag, background: "rgba(139,92,246,0.15)", border: "1px solid rgba(139,92,246,0.35)", color: "#c4b5fd" }}>
              {t("Refund Submitted", "Reembolso Enviado")}
            </span>

            <h2 style={{ fontSize: 22, fontWeight: 900, marginBottom: 12, lineHeight: 1.3 }}>
              {t("All done! Your refund has been submitted.", "¡Listo! Tu reembolso ha sido enviado.")}
            </h2>
            <p style={{ fontSize: 14, color: "rgba(255,255,255,0.55)", lineHeight: 1.85, marginBottom: 28 }}>
              {t(
                "We've received your request. The amount will be returned to your original payment method in",
                "Hemos recibido tu solicitud. El monto será devuelto a tu método de pago original en"
              )}{" "}
              <strong style={{ color: "#c4b5fd" }}>30 {t("days", "días")}</strong>.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: 0, textAlign: "left", marginBottom: 28 }}>
              {[
                { icon: "✅", title: t("Request received", "Solicitud recibida"), sub: t("Just now · confirmed", "Ahora mismo · confirmado"), done: true },
                { icon: "🔄", title: t("Internal review", "Revisión interna"), sub: t("Within 24 hours", "En 24 horas"), done: false },
                { icon: "💳", title: t("Refund to your payment method", "Reembolso a tu método de pago"), sub: `30 ${t("days", "días")}`, done: false },
              ].map((item, i) => (
                <div key={i} style={{ display: "flex", gap: 14, alignItems: "flex-start", paddingBottom: i < 2 ? 20 : 0, position: "relative" }}>
                  {i < 2 && (
                    <div style={{ position: "absolute", left: 15, top: 32, width: 2, height: "calc(100% - 10px)", background: "rgba(255,255,255,0.07)" }} />
                  )}
                  <div style={{
                    width: 32, height: 32, borderRadius: "50%", flexShrink: 0,
                    background: item.done ? "linear-gradient(135deg,#a855f7,#EC4899)" : "rgba(255,255,255,0.06)",
                    border: item.done ? "none" : "1px solid rgba(255,255,255,0.1)",
                    display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, zIndex: 1,
                  }}>{item.icon}</div>
                  <div style={{ paddingTop: 4 }}>
                    <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 2, color: item.done ? "#fff" : "rgba(255,255,255,0.5)" }}>{item.title}</div>
                    <div style={{ fontSize: 12, color: "rgba(255,255,255,0.3)" }}>{item.sub}</div>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ fontSize: 12, color: "rgba(255,255,255,0.25)", letterSpacing: "0.02em" }}>
              ID: <span style={{ fontFamily: "monospace", color: "rgba(255,255,255,0.4)" }}>{orderId}-REF</span>
            </div>
          </div>
        )}

        <div style={{ textAlign: "center", fontSize: 11, color: "rgba(255,255,255,0.18)", letterSpacing: "0.03em" }}>
          Follow-me · {t("Customer Support · Available 24/7", "Soporte al Cliente · Disponible 24/7")}
        </div>
      </div>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        input::placeholder { color: rgba(255,255,255,0.25); }
        input:focus, select:focus { border-color: rgba(139,92,246,0.55) !important; box-shadow: 0 0 0 3px rgba(139,92,246,0.12); }
      `}</style>
    </div>
  );
}
