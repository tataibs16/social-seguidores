import { useState, useEffect, useMemo } from "react";
import {
  clearAdminSession,
  getStoredAdminPassword,
  saveAdminSession,
  validateAdminPassword,
} from "../lib/admin-auth";

interface TrackEvent {
  id: string;
  sessionId: string;
  timestamp: string;
  eventType: string;
  route: string;
  properties: Record<string, unknown>;
  utm?: Record<string, string>;
}

const STAGES = [
  { key: "page_view",                          label: "Visitantes",           icon: "👁️" },
  { key: "quiz_step1_viewed",                  label: "Viram o Quiz",         icon: "📋" },
  { key: "plan_clicked",                       label: "Clicaram num Plano",   icon: "🎯" },
  { key: "checkout_modal_opened",              label: "Abriram Checkout",     icon: "🛒" },
  { key: "checkout_redirected_to_perfect_pay", label: "Foram ao Pagamento",   icon: "💳" },
  { key: "obrigado_viewed",                    label: "Compra Confirmada",    icon: "✅" },
];

function toLocalDatetimeValue(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function defaultFrom(daysBack: number) {
  const d = new Date();
  d.setDate(d.getDate() - daysBack);
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfDay(date: Date) {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

function buildUrl(from: Date, to: Date) {
  const adminPwd = getStoredAdminPassword();
  const params = new URLSearchParams({
    from: from.toISOString(),
    to: to.toISOString(),
  });
  return { url: `/api/track/events?${params}`, pwd: adminPwd };
}

export default function Funnel() {
  const [authed, setAuthed] = useState(
    () => Boolean(getStoredAdminPassword()),
  );
  const [pwd, setPwd] = useState("");
  const [loginError, setLoginError] = useState("");

  const [from, setFrom] = useState<Date>(() => defaultFrom(0));
  const [to, setTo] = useState<Date>(() => endOfDay(new Date()));

  const [events, setEvents] = useState<TrackEvent[]>([]);
  const [salesData, setSalesData] = useState<{ v1: number; v2: number }>({ v1: 0, v2: 0 });
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [trafficFilter, setTrafficFilter] = useState<"all" | "paid" | "url" | "organic">("all");

  useEffect(() => {
    const storedPassword = getStoredAdminPassword();
    if (!storedPassword) return;
    void validateAdminPassword(storedPassword).then((result) => {
      if (result.ok || result.status === 0) return;
      clearAdminSession();
      setAuthed(false);
      setLoginError(
        result.status === 401
          ? "Your admin session expired. Please log in again."
          : result.status === 503
            ? "Admin password is not configured on the server."
            : "Unable to validate the admin session.",
      );
    });
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await validateAdminPassword(pwd);
    if (result.ok) {
      saveAdminSession(pwd);
      setAuthed(true);
      setLoginError("");
    } else {
      setLoginError(
        result.status === 401
          ? "Wrong password"
          : result.status === 503
            ? "Admin password is not configured on the server."
            : "Unable to reach the server.",
      );
      setPwd("");
    }
  };

  const handleLogout = () => {
    clearAdminSession();
    setAuthed(false);
    setPwd("");
  };

  const load = async () => {
    setLoading(true);
    setLoadError("");
    const { url, pwd: adminPwd } = buildUrl(from, to);
    const salesParams = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() });

    // Fetch events — primary, must succeed
    try {
      const evRes = await fetch(url, { headers: { "x-admin-password": adminPwd } });
      if (evRes.status === 401) {
        clearAdminSession();
        setAuthed(false);
        setLoadError("Your admin session expired. Please log in again.");
        setEvents([]);
        setLoading(false);
        return;
      }
      if (evRes.status === 503) { setLoadError("ADMIN_PASSWORD não configurado no servidor."); setEvents([]); setLoading(false); return; }
      const data = await evRes.json();
      setEvents(Array.isArray(data.events) ? data.events : []);
    } catch {
      setLoadError("Erro ao carregar eventos.");
      setLoading(false);
      return;
    }

    // Fetch confirmed sales — secondary, failure is silent (shows 0)
    try {
      const salesRes = await fetch(`/api/track/funnel-sales?${salesParams}`, {
        headers: { "x-admin-password": adminPwd },
      });
      if (salesRes.ok) {
        const sd = await salesRes.json();
        setSalesData({ v1: sd.v1 ?? 0, v2: sd.v2 ?? 0 });
      }
    } catch {
      // silent — vendas confirmadas ficam a 0
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authed) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed]);

  const applyPreset = (daysBack: number | null) => {
    const newFrom = daysBack === null ? new Date("2026-04-27T00:00:00") : defaultFrom(daysBack);
    const newTo = endOfDay(new Date());
    setFrom(newFrom);
    setTo(newTo);
  };

  const applyDates = () => load();

  const { v1Data, v2Data } = useMemo(() => {
    // Determinar sessões pagas: têm utm_source, utm_medium, utm_campaign, fbclid ou gclid
    const PAID_UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "fbclid", "gclid"];
    const paidSessionIds = new Set<string>();
    for (const ev of events) {
      if (ev.utm && PAID_UTM_KEYS.some((k) => ev.utm![k])) {
        paidSessionIds.add(ev.sessionId);
      }
    }

    // Sessões com UTM na URL no momento do clique (≈ Utmify)
    const urlSessionIds = new Set<string>();
    for (const ev of events) {
      if (ev.eventType === "page_view" && ev.properties?.utmInUrl === true) {
        urlSessionIds.add(ev.sessionId);
      }
    }

    // Filtrar eventos conforme o tráfego seleccionado
    const filteredEvents = events.filter((ev) => {
      if (trafficFilter === "all") return true;
      if (trafficFilter === "paid") return paidSessionIds.has(ev.sessionId);
      if (trafficFilter === "url") return urlSessionIds.has(ev.sessionId);
      return !paidSessionIds.has(ev.sessionId);
    });

    const v1Sessions: Record<string, Set<string>> = {};
    const v2Sessions: Record<string, Set<string>> = {};

    for (const stage of STAGES) {
      v1Sessions[stage.key] = new Set();
      v2Sessions[stage.key] = new Set();
    }

    for (const ev of filteredEvents) {
      const stageKeys = STAGES.map((s) => s.key);
      if (!stageKeys.includes(ev.eventType)) continue;

      const front = ev.utm?.front;
      if (front === "v2") {
        v2Sessions[ev.eventType].add(ev.sessionId);
      } else {
        v1Sessions[ev.eventType].add(ev.sessionId);
      }
    }

    const toData = (sessions: Record<string, Set<string>>, salesCount: number) =>
      STAGES.map((stage, i) => {
        const isConfirmed = stage.key === "obrigado_viewed";
        const count = isConfirmed ? salesCount : sessions[stage.key].size;
        const top = sessions[STAGES[0].key].size;
        const prevKey = STAGES[i - 1]?.key;
        const prevIsConfirmed = prevKey === "obrigado_viewed";
        const prev = i > 0
          ? (prevIsConfirmed ? salesCount : sessions[prevKey].size)
          : count;
        return {
          ...stage,
          count,
          pctFromTop: top > 0 ? Math.round((count / top) * 100) : 0,
          pctFromPrev: prev > 0 ? Math.round((count / prev) * 100) : (i === 0 ? 100 : 0),
        };
      });

    return {
      v1Data: toData(v1Sessions, salesData.v1),
      v2Data: toData(v2Sessions, salesData.v2),
    };
  }, [events, salesData]);

  if (!authed) {
    return (
      <div style={s.loginPage}>
        <form onSubmit={handleLogin} style={s.loginCard}>
          <h1 style={s.loginTitle}>🔽 Funil</h1>
          <p style={s.loginSub}>Área restrita</p>
          <input
            type="password"
            value={pwd}
            onChange={(e) => setPwd(e.target.value)}
            placeholder="Senha"
            style={s.loginInput}
            autoFocus
          />
          {loginError && <div style={s.loginError}>{loginError}</div>}
          <button type="submit" style={s.loginBtn}>Entrar →</button>
        </form>
      </div>
    );
  }

  return (
    <div style={s.page}>
      {/* Nav */}
      <div style={s.nav}>
        <span style={s.navBrand}>InstaPop</span>
        <a href="/admin" style={s.navLink}>📋 Orders</a>
        <a href="/stats" style={s.navLink}>📊 Stats</a>
        <a href="/funnel" style={{ ...s.navLink, ...s.navLinkActive }}>🔽 Funil</a>
        <div style={{ flex: 1 }} />
        <button onClick={handleLogout} style={s.logoutBtn}>Logout</button>
      </div>

      {/* Filters */}
      <div style={s.filterBar}>
        <span style={s.filterLabel}>📅 De</span>
        <input
          type="datetime-local"
          value={toLocalDatetimeValue(from)}
          onChange={(e) => setFrom(new Date(e.target.value))}
          style={s.dateInput}
        />
        <span style={s.filterLabel}>Até</span>
        <input
          type="datetime-local"
          value={toLocalDatetimeValue(to)}
          onChange={(e) => setTo(new Date(e.target.value))}
          style={s.dateInput}
        />
        <button onClick={applyDates} style={s.applyBtn}>Aplicar</button>
        <div style={s.presetRow}>
          <button onClick={() => { applyPreset(0); setTimeout(load, 0); }} style={s.presetBtn}>Hoje</button>
          <button onClick={() => { applyPreset(7); setTimeout(load, 0); }} style={s.presetBtn}>7d</button>
          <button onClick={() => { applyPreset(30); setTimeout(load, 0); }} style={s.presetBtn}>30d</button>
          <button onClick={() => { applyPreset(null); setTimeout(load, 0); }} style={s.presetBtn}>Tudo</button>
        </div>
        <button onClick={load} style={s.refreshBtn} title="Atualizar">↻</button>
        <div style={s.trafficRow}>
          {([
            { key: "all",     label: "Todos" },
            { key: "url",     label: "🔗 Clique URL (≈Utmify)" },
            { key: "paid",    label: "🎯 Pago (UTM cache)" },
            { key: "organic", label: "🌱 Orgânico" },
          ] as const).map((f) => (
            <button
              key={f.key}
              onClick={() => setTrafficFilter(f.key)}
              style={{ ...s.trafficBtn, ...(trafficFilter === f.key ? s.trafficBtnActive : {}) }}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {loadError && <div style={s.error}>{loadError}</div>}

      {loading ? (
        <div style={s.loading}>A carregar...</div>
      ) : (
        <div style={s.content}>
          <div style={s.comparisonGrid}>
            {/* V2 column */}
            <FunnelColumn
              label="V2 (nova)"
              color="#06b6d4"
              data={v2Data}
            />
            {/* V1 column */}
            <FunnelColumn
              label="V1 (controlo)"
              color="#f97316"
              data={v1Data}
            />
          </div>

          <div style={s.note}>
            * V1 inclui todos os eventos sem <code>front</code> definido (dados anteriores à publicação do V2). &nbsp;·&nbsp; "Compra Confirmada" usa ordens confirmadas via webhook (fonte fiável), não page views.
          </div>
        </div>
      )}
    </div>
  );
}

interface StageData {
  key: string;
  label: string;
  icon: string;
  count: number;
  pctFromTop: number;
  pctFromPrev: number;
}

function FunnelColumn({
  label,
  color,
  data,
}: {
  label: string;
  color: string;
  data: StageData[];
}) {
  const top = data[0]?.count ?? 0;

  return (
    <div style={fc.col}>
      <div style={{ ...fc.header, color }}>
        <span style={fc.headerDot(color)} />
        {label}
        <span style={fc.headerTotal}>{top} sessões</span>
      </div>

      {data.map((stage, i) => {
        const barPct = top > 0 ? (stage.count / top) * 100 : (i === 0 ? 100 : 0);
        const isFirst = i === 0;
        return (
          <div key={stage.key} style={fc.stageRow}>
            <div style={fc.stageLeft}>
              <span style={fc.icon}>{stage.icon}</span>
              <span style={fc.stageLabel}>{stage.label}</span>
            </div>
            <div style={fc.barWrap}>
              <div
                style={{
                  ...fc.bar,
                  width: `${barPct}%`,
                  background: color,
                  opacity: barPct === 0 ? 0.15 : 1,
                }}
              />
            </div>
            <div style={fc.stats}>
              <span style={fc.count}>{stage.count}</span>
              {!isFirst && (
                <span style={{ ...fc.pct, color: stage.pctFromPrev >= 50 ? "#4ade80" : stage.pctFromPrev >= 20 ? "#facc15" : "#f87171" }}>
                  {stage.pctFromPrev}% anterior
                </span>
              )}
              {!isFirst && top > 0 && (
                <span style={fc.pctTop}>{stage.pctFromTop}% do total</span>
              )}
            </div>
            {i < data.length - 1 && (
              <div style={fc.arrow}>↓</div>
            )}
          </div>
        );
      })}
    </div>
  );
}

const s = {
  page: { minHeight: "100vh", background: "#0d0c14", color: "#fff", fontFamily: "system-ui, sans-serif" } as React.CSSProperties,
  nav: { position: "sticky" as const, top: 0, zIndex: 100, background: "#12111a", borderBottom: "1px solid rgba(255,255,255,0.08)", display: "flex", alignItems: "stretch", padding: "0 20px", gap: 0 },
  navBrand: { fontWeight: 900, color: "#ec4899", fontSize: 13, alignSelf: "center", marginRight: 20, letterSpacing: "-0.3px" },
  navLink: { padding: "13px 18px", color: "rgba(255,255,255,0.55)", fontWeight: 600, fontSize: 13, textDecoration: "none", borderBottom: "2px solid transparent", display: "flex", alignItems: "center", gap: 6 } as React.CSSProperties,
  navLinkActive: { color: "#fff", fontWeight: 700, borderBottom: "2px solid #ec4899", background: "rgba(236,72,153,0.07)" } as React.CSSProperties,
  logoutBtn: { background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.6)", borderRadius: 8, padding: "6px 14px", cursor: "pointer", fontSize: 12, fontWeight: 600, alignSelf: "center", marginLeft: 8 } as React.CSSProperties,
  filterBar: { display: "flex", alignItems: "center", gap: 10, padding: "14px 24px", background: "#16141f", borderBottom: "1px solid rgba(255,255,255,0.06)", flexWrap: "wrap" as const },
  filterLabel: { color: "rgba(255,255,255,0.5)", fontSize: 12, whiteSpace: "nowrap" as const },
  dateInput: { background: "#1e1c2a", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 8, color: "#fff", padding: "7px 10px", fontSize: 12, colorScheme: "dark" } as React.CSSProperties,
  applyBtn: { background: "#ec4899", border: "none", borderRadius: 8, color: "#fff", padding: "7px 16px", fontSize: 12, fontWeight: 700, cursor: "pointer" } as React.CSSProperties,
  presetRow: { display: "flex", gap: 6 },
  presetBtn: { background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6, color: "rgba(255,255,255,0.7)", padding: "5px 12px", fontSize: 11, cursor: "pointer", fontWeight: 600 } as React.CSSProperties,
  refreshBtn: { background: "none", border: "none", color: "rgba(255,255,255,0.5)", cursor: "pointer", fontSize: 18, padding: "0 6px" } as React.CSSProperties,
  trafficRow: { display: "flex", gap: 6, marginLeft: 8 },
  trafficBtn: { background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6, color: "rgba(255,255,255,0.6)", padding: "5px 12px", fontSize: 11, cursor: "pointer", fontWeight: 600 } as React.CSSProperties,
  trafficBtnActive: { background: "rgba(236,72,153,0.2)", border: "1px solid rgba(236,72,153,0.5)", color: "#ec4899" } as React.CSSProperties,
  error: { color: "#ff6b6b", padding: "12px 24px", background: "#2a1414", margin: "16px 24px", borderRadius: 8 },
  loading: { padding: 40, color: "#888", textAlign: "center" as const },
  content: { padding: "24px" },
  comparisonGrid: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 },
  note: { marginTop: 16, color: "rgba(255,255,255,0.3)", fontSize: 11, padding: "0 4px" },
  loginPage: { minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#0d0c14" } as React.CSSProperties,
  loginCard: { background: "#16141f", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 16, padding: "40px 32px", display: "flex", flexDirection: "column" as const, gap: 14, width: 320 },
  loginTitle: { margin: 0, fontSize: 22, fontWeight: 800, color: "#fff", textAlign: "center" as const },
  loginSub: { margin: 0, color: "rgba(255,255,255,0.4)", fontSize: 13, textAlign: "center" as const },
  loginInput: { background: "#1e1c2a", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 10, color: "#fff", padding: "12px 16px", fontSize: 14 } as React.CSSProperties,
  loginError: { color: "#ff6b6b", fontSize: 13, textAlign: "center" as const },
  loginBtn: { background: "#ec4899", border: "none", borderRadius: 10, color: "#fff", padding: "12px", fontSize: 15, fontWeight: 700, cursor: "pointer" } as React.CSSProperties,
};

const fc = {
  col: { background: "#16141f", borderRadius: 14, padding: 20, border: "1px solid rgba(255,255,255,0.07)" } as React.CSSProperties,
  header: { display: "flex", alignItems: "center", gap: 8, fontWeight: 700, fontSize: 14, marginBottom: 20 } as React.CSSProperties,
  headerDot: (color: string) => ({ width: 10, height: 10, borderRadius: "50%", background: color, flexShrink: 0, display: "inline-block" } as React.CSSProperties),
  headerTotal: { marginLeft: "auto", color: "rgba(255,255,255,0.4)", fontSize: 12, fontWeight: 400 } as React.CSSProperties,
  stageRow: { marginBottom: 6, position: "relative" } as React.CSSProperties,
  stageLeft: { display: "flex", alignItems: "center", gap: 6, marginBottom: 4 } as React.CSSProperties,
  icon: { fontSize: 13 },
  stageLabel: { fontSize: 12, fontWeight: 600, color: "rgba(255,255,255,0.8)" } as React.CSSProperties,
  barWrap: { height: 8, background: "rgba(255,255,255,0.06)", borderRadius: 4, overflow: "hidden" } as React.CSSProperties,
  bar: { height: "100%", borderRadius: 4, transition: "width 0.4s ease" } as React.CSSProperties,
  stats: { display: "flex", gap: 10, marginTop: 4, alignItems: "center" } as React.CSSProperties,
  count: { fontSize: 18, fontWeight: 800, color: "#fff" } as React.CSSProperties,
  pct: { fontSize: 11, fontWeight: 600, padding: "2px 6px", borderRadius: 4, background: "rgba(255,255,255,0.06)" } as React.CSSProperties,
  pctTop: { fontSize: 11, color: "rgba(255,255,255,0.35)", marginLeft: "auto" } as React.CSSProperties,
  arrow: { textAlign: "center" as const, color: "rgba(255,255,255,0.2)", fontSize: 12, lineHeight: "16px", padding: "2px 0" },
};
