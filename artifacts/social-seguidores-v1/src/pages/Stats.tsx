import { useState, useEffect, useMemo } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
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
  properties: Record<string, any>;
  utm?: Record<string, string>;
}

export default function Stats() {
  const [authed, setAuthed] = useState(
    () => Boolean(getStoredAdminPassword()),
  );
  const [pwd, setPwd] = useState("");
  const [loginError, setLoginError] = useState("");

  const [events, setEvents] = useState<TrackEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [days, setDays] = useState(7);

  interface SimpleOrder { planName: string; price?: number; status: string; }
  const [statsOrders, setStatsOrders] = useState<SimpleOrder[]>([]);

  const planChartData = useMemo(() => {
    const PAID = new Set(["paid", "submitted", "in_progress", "completed", "partial"]);
    const map: Record<string, { name: string; orders: number; revenue: number }> = {};
    for (const o of statsOrders) {
      if (!PAID.has(o.status)) continue;
      const key = o.planName || "Unknown";
      if (!map[key]) map[key] = { name: key, orders: 0, revenue: 0 };
      map[key].orders++;
      map[key].revenue += o.price ?? 0;
    }
    return Object.values(map).sort((a, b) => b.orders - a.orders);
  }, [statsOrders]);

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
    try {
      const adminPwd = getStoredAdminPassword();
      const [eventsRes, ordersRes] = await Promise.all([
        fetch(`/api/track/events?days=${days}`, { headers: { "x-admin-password": adminPwd } }),
        fetch("/api/admin/orders", { headers: { "x-admin-password": adminPwd } }),
      ]);
      if (eventsRes.status === 401) {
        clearAdminSession();
        setAuthed(false);
        setLoadError("Your admin session expired. Please log in again.");
        setEvents([]);
        return;
      }
      if (eventsRes.status === 503) {
        setLoadError("ADMIN_PASSWORD env var is not configured on the server.");
        setEvents([]);
        return;
      }
      const data = await eventsRes.json();
      setEvents(Array.isArray(data.events) ? data.events : []);
      if (ordersRes.ok) {
        const od = await ordersRes.json();
        setStatsOrders(Array.isArray(od.orders) ? od.orders : []);
      }
    } catch (err) {
      console.error(err);
      setLoadError("Failed to load events.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authed) return;
    load();
    const interval = setInterval(load, 60000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed, days]);

  const metrics = useMemo(() => calculateMetrics(events), [events]);

  if (!authed) {
    return (
      <div style={loginStyles.page}>
        <form onSubmit={handleLogin} style={loginStyles.card}>
          <h1 style={loginStyles.title}>📊 Stats Dashboard</h1>
          <p style={loginStyles.subtitle}>Restricted area</p>
          <input
            type="password"
            value={pwd}
            onChange={(e) => setPwd(e.target.value)}
            placeholder="Enter password"
            style={loginStyles.input}
            autoFocus
          />
          {loginError && <div style={loginStyles.error}>{loginError}</div>}
          <button type="submit" style={loginStyles.button}>
            Enter →
          </button>
        </form>
      </div>
    );
  }

  return (
    <div style={statsStyles.page}>
      <div style={{ position: "sticky", top: 0, zIndex: 100, background: "#12111a", borderBottom: "1px solid rgba(255,255,255,0.08)", display: "flex", alignItems: "stretch", padding: "0 20px", gap: 0 }}>
        <span style={{ fontWeight: 900, color: "#EC4899", fontSize: 13, alignSelf: "center", marginRight: 20, letterSpacing: "-0.3px" }}>Follow-me</span>
        <a href="/admin" style={{ padding: "13px 18px", color: "rgba(255,255,255,0.55)", fontWeight: 600, fontSize: 13, textDecoration: "none", borderBottom: "2px solid transparent", display: "flex", alignItems: "center", gap: 6 }}>📋 Orders</a>
        <a href="/stats" style={{ padding: "13px 18px", color: "#fff", fontWeight: 700, fontSize: 13, textDecoration: "none", borderBottom: "2px solid #EC4899", background: "rgba(236,72,153,0.07)", display: "flex", alignItems: "center", gap: 6 }}>📊 Stats</a>
        <div style={{ flex: 1 }} />
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} style={{ ...statsStyles.periodSelect, alignSelf: "center", marginRight: 8 }}>
          <option value={1}>Today</option>
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
        </select>
        <button onClick={load} style={{ background: "none", border: "none", color: "rgba(255,255,255,0.5)", cursor: "pointer", fontSize: 16, padding: "0 10px", alignSelf: "center" }} title="Refresh">↻</button>
        <button onClick={handleLogout} style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.6)", borderRadius: 8, padding: "6px 14px", cursor: "pointer", fontSize: 12, fontWeight: 600, alignSelf: "center", marginLeft: 8 }}>Logout</button>
      </div>

      <div style={statsStyles.header}>
        <h1 style={statsStyles.title}>📊 Stats</h1>
        <div style={statsStyles.headerActions}>
        </div>
      </div>

      {/* ── Best-Selling Plans ─────────────────────────────────────── */}
      {planChartData.length > 0 && (
        <div style={{ padding: "0 20px 24px" }}>
          <h2 style={{ color: "#fff", fontSize: 16, fontWeight: 800, marginBottom: 16, paddingTop: 20 }}>📊 Best-Selling Plans</h2>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 20 }}>
            {[
              { label: "Plans sold (paid)", value: planChartData.reduce((s, p) => s + p.orders, 0).toString(), color: "139,92,246" },
              { label: "Total revenue", value: `$${planChartData.reduce((s, p) => s + p.revenue, 0).toFixed(0)}`, color: "16,185,129" },
              { label: "Best-seller", value: planChartData[0]?.name ?? "-", color: "236,72,153" },
            ].map(({ label, value, color }) => (
              <div key={label} style={{ background: `rgba(${color},0.1)`, border: `1px solid rgba(${color},0.25)`, borderRadius: 12, padding: "14px 20px", flex: 1, minWidth: 130 }}>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.5)", marginBottom: 4 }}>{label}</div>
                <div style={{ fontSize: 18, fontWeight: 800, color: `rgb(${color})`, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{value}</div>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 280, background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, padding: "16px" }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.6)", marginBottom: 14 }}>Orders per plan</div>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={planChartData} margin={{ top: 0, right: 8, left: -16, bottom: 56 }}>
                  <XAxis dataKey="name" stroke="rgba(255,255,255,0.25)" tick={{ fontSize: 10, fill: "rgba(255,255,255,0.5)" }} angle={-35} textAnchor="end" interval={0} />
                  <YAxis stroke="rgba(255,255,255,0.25)" tick={{ fontSize: 10, fill: "rgba(255,255,255,0.5)" }} allowDecimals={false} />
                  <Tooltip contentStyle={{ background: "#1a1530", border: "1px solid rgba(139,92,246,0.4)", borderRadius: 8, color: "#fff", fontSize: 12 }} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                  <Bar dataKey="orders" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div style={{ flex: 1, minWidth: 280, background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, padding: "16px" }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.6)", marginBottom: 14 }}>Revenue per plan ($)</div>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={planChartData} margin={{ top: 0, right: 8, left: 8, bottom: 56 }}>
                  <XAxis dataKey="name" stroke="rgba(255,255,255,0.25)" tick={{ fontSize: 10, fill: "rgba(255,255,255,0.5)" }} angle={-35} textAnchor="end" interval={0} />
                  <YAxis stroke="rgba(255,255,255,0.25)" tick={{ fontSize: 10, fill: "rgba(255,255,255,0.5)" }} />
                  <Tooltip contentStyle={{ background: "#1a1530", border: "1px solid rgba(16,185,129,0.4)", borderRadius: 8, color: "#fff", fontSize: 12 }} formatter={(v: number) => [`$${v.toFixed(2)}`, "Revenue"]} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                  <Bar dataKey="revenue" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {loading && <p style={{ color: "#888" }}>Loading...</p>}
      {loadError && (
        <p style={{ color: "#ff6b6b", padding: 16, background: "#2a1414", borderRadius: 8 }}>
          {loadError}
        </p>
      )}
      {!loading && !loadError && events.length === 0 && (
        <p style={{ color: "#888", padding: 16 }}>
          No events captured yet. Tracking will start populating as users interact with the site.
        </p>
      )}

      {!loading && events.length > 0 && (
        <>
          {/* TIER 1 — Plan clicks */}
          <Section title="🎯 Plan Clicks">
            <KPIRow>
              <KPI label="Total plan clicks" value={metrics.planClicks.total} />
              <KPI label="Most clicked" value={metrics.planClicks.topPlan ?? "-"} />
              <KPI
                label="Random vs Niche"
                value={`${metrics.planClicks.randomPct}% / ${metrics.planClicks.nichePct}%`}
              />
            </KPIRow>
            {metrics.planClicks.byPlan.length > 0 && (
              <ChartContainer>
                <h4 style={statsStyles.chartTitle}>Clicks per plan</h4>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={metrics.planClicks.byPlan}>
                    <XAxis dataKey="plan" stroke="#888" />
                    <YAxis stroke="#888" allowDecimals={false} />
                    <Tooltip contentStyle={{ background: "#1a1a1a", border: "1px solid #333" }} />
                    <Bar dataKey="count" fill="#8B5CF6" />
                  </BarChart>
                </ResponsiveContainer>
              </ChartContainer>
            )}
          </Section>

          {/* TIER 2 — Quiz */}
          <Section title="🧩 Quiz Funnel">
            <KPIRow>
              <KPI label="Step 1 viewed" value={metrics.quiz.step1Viewed} />
              <KPI label="Step 1 → 2" value={`${metrics.quiz.step1to2Rate}%`} />
              <KPI label="Step 2 completed" value={metrics.quiz.step2Completed} />
              <KPI label="Niche selected" value={metrics.quiz.nicheSelected} />
            </KPIRow>
            <FunnelTable data={metrics.quiz.funnel} />

            {metrics.quiz.topNiches.length > 0 && (
              <ChartContainer>
                <h4 style={statsStyles.chartTitle}>Top niches selected</h4>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={metrics.quiz.topNiches} layout="vertical">
                    <XAxis type="number" stroke="#888" allowDecimals={false} />
                    <YAxis dataKey="niche" type="category" stroke="#888" width={120} />
                    <Tooltip contentStyle={{ background: "#1a1a1a", border: "1px solid #333" }} />
                    <Bar dataKey="count" fill="#EC4899" />
                  </BarChart>
                </ResponsiveContainer>
              </ChartContainer>
            )}
          </Section>

          {/* TIER 3 — Engagement */}
          <Section title="📈 Engagement">
            <KPIRow>
              <KPI label="Page views" value={metrics.engagement.pageViews} />
              <KPI label="Unique sessions" value={metrics.engagement.uniqueSessions} />
              <KPI label="CTAs clicked" value={metrics.engagement.ctaClicks} />
              <KPI label="FAQs opened" value={metrics.engagement.faqOpens} />
            </KPIRow>

            <ChartContainer>
              <h4 style={statsStyles.chartTitle}>Scroll depth distribution</h4>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={metrics.engagement.scrollDepth}>
                  <XAxis dataKey="milestone" stroke="#888" />
                  <YAxis stroke="#888" allowDecimals={false} />
                  <Tooltip contentStyle={{ background: "#1a1a1a", border: "1px solid #333" }} />
                  <Bar dataKey="count" fill="#F97316" />
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>

            {metrics.engagement.topPages.length > 0 && (
              <ChartContainer>
                <h4 style={statsStyles.chartTitle}>Most visited pages</h4>
                <table style={statsStyles.table}>
                  <thead>
                    <tr>
                      <th style={statsStyles.th}>Page</th>
                      <th style={statsStyles.th}>Views</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metrics.engagement.topPages.map((p) => (
                      <tr key={p.route}>
                        <td style={statsStyles.td}>{p.route || "/"}</td>
                        <td style={statsStyles.td}>{p.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ChartContainer>
            )}
          </Section>

          {/* TIER 4 — Full funnel */}
          <Section title="🔻 Conversion Funnel">
            <FunnelTable data={metrics.fullFunnel} />
          </Section>

          {/* TIER 5 — Upsells */}
          <Section title="💰 Upsells">
            <KPIRow>
              <KPI label="Upsell02 viewed" value={metrics.upsells.upsell02Viewed} />
              <KPI
                label="Upsell02 conversion"
                value={`${metrics.upsells.upsell02ConversionRate}%`}
              />
              <KPI label="Upsell01 viewed" value={metrics.upsells.upsell01Viewed} />
              <KPI
                label="Upsell01 conversion"
                value={`${metrics.upsells.upsell01ConversionRate}%`}
              />
            </KPIRow>

            {metrics.upsells.upsell02Plans.length > 0 && (
              <ChartContainer>
                <h4 style={statsStyles.chartTitle}>Upsell02 — clicks per plan</h4>
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={metrics.upsells.upsell02Plans}>
                    <XAxis dataKey="plan" stroke="#888" />
                    <YAxis stroke="#888" allowDecimals={false} />
                    <Tooltip contentStyle={{ background: "#1a1a1a", border: "1px solid #333" }} />
                    <Bar dataKey="count" fill="#10B981" />
                  </BarChart>
                </ResponsiveContainer>
              </ChartContainer>
            )}
          </Section>

          {/* TIER 6 — Traffic */}
          <Section title="🌐 Traffic Sources (UTM)">
            <KPIRow>
              <KPI label="Sessions with UTM" value={metrics.traffic.sessionsWithUtm} />
              <KPI label="Top source" value={metrics.traffic.topSource ?? "-"} />
              <KPI label="Top campaign" value={metrics.traffic.topCampaign ?? "-"} />
            </KPIRow>

            {metrics.traffic.bySource.length > 0 && (
              <ChartContainer>
                <h4 style={statsStyles.chartTitle}>Sessions per UTM source</h4>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={metrics.traffic.bySource}
                      dataKey="count"
                      nameKey="source"
                      cx="50%"
                      cy="50%"
                      outerRadius={100}
                      label
                    >
                      {metrics.traffic.bySource.map((_, i) => (
                        <Cell
                          key={i}
                          fill={["#8B5CF6", "#EC4899", "#F97316", "#10B981", "#3B82F6"][i % 5]}
                        />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ background: "#1a1a1a", border: "1px solid #333" }} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </ChartContainer>
            )}
          </Section>
        </>
      )}
    </div>
  );
}

// ============= COMPONENTES AUXILIARES =============

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={statsStyles.section}>
      <h2 style={statsStyles.sectionTitle}>{title}</h2>
      {children}
    </section>
  );
}

function KPIRow({ children }: { children: React.ReactNode }) {
  return <div style={statsStyles.kpiRow}>{children}</div>;
}

function KPI({ label, value }: { label: string; value: string | number }) {
  return (
    <div style={statsStyles.kpi}>
      <div style={statsStyles.kpiLabel}>{label}</div>
      <div style={statsStyles.kpiValue}>{value}</div>
    </div>
  );
}

function ChartContainer({ children }: { children: React.ReactNode }) {
  return <div style={statsStyles.chartContainer}>{children}</div>;
}

function FunnelTable({
  data,
}: {
  data: Array<{ step: string; count: number; rate?: number }>;
}) {
  const max = Math.max(...data.map((d) => d.count), 1);
  return (
    <div style={statsStyles.funnel}>
      {data.map((row, i) => (
        <div key={i} style={statsStyles.funnelRow}>
          <div style={statsStyles.funnelLabel}>{row.step}</div>
          <div style={statsStyles.funnelBarContainer}>
            <div
              style={{
                ...statsStyles.funnelBar,
                width: `${(row.count / max) * 100}%`,
              }}
            />
          </div>
          <div style={statsStyles.funnelCount}>
            {row.count}
            {row.rate !== undefined && (
              <span style={{ color: "#888", fontSize: 12, marginLeft: 8 }}>({row.rate}%)</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

// ============= MÉTRICAS =============

function calculateMetrics(events: TrackEvent[]) {
  // Tier 1
  const planClickEvents = events.filter((e) => e.eventType === "plan_clicked");
  const planClicksByName: Record<string, number> = {};
  let randomCount = 0;
  let nicheCount = 0;
  planClickEvents.forEach((e) => {
    const plan = String(e.properties?.plan_name ?? "unknown");
    planClicksByName[plan] = (planClicksByName[plan] || 0) + 1;
    if (e.properties?.type === "aleatorio") randomCount++;
    if (e.properties?.type === "nichado") nicheCount++;
  });
  const totalRandomNiche = randomCount + nicheCount || 1;

  // Tier 2
  const step1Viewed = events.filter((e) => e.eventType === "quiz_step1_viewed").length;
  const step1Chose = events.filter((e) => e.eventType === "quiz_step1_chose").length;
  const step2Viewed = events.filter((e) => e.eventType === "quiz_step2_viewed").length;
  const step2Completed = events.filter((e) => e.eventType === "quiz_step2_completed").length;
  const step3Viewed = events.filter((e) => e.eventType === "quiz_step3_viewed").length;
  const nicheSelected = events.filter((e) => e.eventType === "niche_selected").length;

  const nichesByName: Record<string, number> = {};
  events
    .filter((e) => e.eventType === "niche_selected")
    .forEach((e) => {
      const n = String(e.properties?.niche ?? "unknown");
      nichesByName[n] = (nichesByName[n] || 0) + 1;
    });

  // Tier 3
  const pageViews = events.filter((e) => e.eventType === "page_view");
  const uniqueSessions = new Set(events.map((e) => e.sessionId)).size;
  const ctaClicks = events.filter((e) => e.eventType === "cta_clicked").length;
  const faqOpens = events.filter((e) => e.eventType === "faq_opened").length;

  const scrollMilestones: Record<number, number> = { 25: 0, 50: 0, 75: 0, 100: 0 };
  events
    .filter((e) => e.eventType === "scroll_depth")
    .forEach((e) => {
      const m = Number(e.properties?.milestone);
      if (scrollMilestones[m] !== undefined) scrollMilestones[m]++;
    });

  const pageViewsByRoute: Record<string, number> = {};
  pageViews.forEach((e) => {
    pageViewsByRoute[e.route] = (pageViewsByRoute[e.route] || 0) + 1;
  });

  // Tier 4 — Full funnel
  const fullFunnel = [
    { step: "Site visit", count: uniqueSessions },
    {
      step: "Quiz Step 1 viewed",
      count: new Set(
        events.filter((e) => e.eventType === "quiz_step1_viewed").map((e) => e.sessionId),
      ).size,
    },
    {
      step: "Type chosen",
      count: new Set(
        events.filter((e) => e.eventType === "quiz_step1_chose").map((e) => e.sessionId),
      ).size,
    },
    {
      step: "Plan clicked",
      count: new Set(planClickEvents.map((e) => e.sessionId)).size,
    },
    {
      step: "Checkout opened",
      count: new Set(
        events.filter((e) => e.eventType === "checkout_modal_opened").map((e) => e.sessionId),
      ).size,
    },
    {
      step: "Redirected to Perfect Pay",
      count: new Set(
        events
          .filter((e) => e.eventType === "checkout_redirected_to_perfect_pay")
          .map((e) => e.sessionId),
      ).size,
    },
    {
      step: "Order form submitted",
      count: new Set(
        events.filter((e) => e.eventType === "order_form_submitted").map((e) => e.sessionId),
      ).size,
    },
  ];

  const fullFunnelWithRates = fullFunnel.map((step, i) => {
    if (i === 0) return step;
    const prevCount = fullFunnel[i - 1].count;
    const rate = prevCount > 0 ? Math.round((step.count / prevCount) * 100) : 0;
    return { ...step, rate };
  });

  // Tier 5
  const upsell02Viewed = events.filter((e) => e.eventType === "upsell02_viewed").length;
  const upsell02Clicks = events.filter((e) => e.eventType === "upsell02_plan_clicked").length;
  const upsell02Plans: Record<string, number> = {};
  events
    .filter((e) => e.eventType === "upsell02_plan_clicked")
    .forEach((e) => {
      const p = String(e.properties?.plan_name ?? "unknown");
      upsell02Plans[p] = (upsell02Plans[p] || 0) + 1;
    });

  const upsell01Viewed = events.filter((e) => e.eventType === "upsell01_viewed").length;
  const upsell01Accepted = events.filter((e) => e.eventType === "upsell01_accepted").length;

  // Tier 6
  const sessionsWithUtm = new Set(
    events.filter((e) => e.utm && Object.keys(e.utm).length > 0).map((e) => e.sessionId),
  ).size;
  const sourcesByName: Record<string, number> = {};
  const campaignsByName: Record<string, number> = {};
  const seenSessions = new Set<string>();
  events.forEach((e) => {
    if (seenSessions.has(e.sessionId)) return;
    seenSessions.add(e.sessionId);
    const source = e.utm?.utm_source || e.utm?.src || "direct";
    sourcesByName[source] = (sourcesByName[source] || 0) + 1;
    if (e.utm?.utm_campaign) {
      campaignsByName[e.utm.utm_campaign] = (campaignsByName[e.utm.utm_campaign] || 0) + 1;
    }
  });

  return {
    planClicks: {
      total: planClickEvents.length,
      byPlan: Object.entries(planClicksByName)
        .map(([plan, count]) => ({ plan, count }))
        .sort((a, b) => b.count - a.count),
      topPlan: Object.entries(planClicksByName).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
      randomPct: Math.round((randomCount / totalRandomNiche) * 100),
      nichePct: Math.round((nicheCount / totalRandomNiche) * 100),
    },
    quiz: {
      step1Viewed,
      step1Chose,
      step1to2Rate: step1Viewed ? Math.round((step1Chose / step1Viewed) * 100) : 0,
      step2Viewed,
      step2Completed,
      step3Viewed,
      nicheSelected,
      topNiches: Object.entries(nichesByName)
        .map(([niche, count]) => ({ niche, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
      funnel: [
        { step: "Step 1 viewed", count: step1Viewed },
        {
          step: "Type chosen",
          count: step1Chose,
          rate: step1Viewed ? Math.round((step1Chose / step1Viewed) * 100) : 0,
        },
        {
          step: "Step 2 viewed (digit @)",
          count: step2Viewed,
          rate: step1Chose ? Math.round((step2Viewed / step1Chose) * 100) : 0,
        },
        {
          step: "Step 2 completed (@ filled)",
          count: step2Completed,
          rate: step2Viewed ? Math.round((step2Completed / step2Viewed) * 100) : 0,
        },
      ],
    },
    engagement: {
      pageViews: pageViews.length,
      uniqueSessions,
      ctaClicks,
      faqOpens,
      scrollDepth: Object.entries(scrollMilestones).map(([milestone, count]) => ({
        milestone: `${milestone}%`,
        count,
      })),
      topPages: Object.entries(pageViewsByRoute)
        .map(([route, count]) => ({ route, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
    },
    fullFunnel: fullFunnelWithRates,
    upsells: {
      upsell02Viewed,
      upsell02ConversionRate: upsell02Viewed
        ? Math.round((upsell02Clicks / upsell02Viewed) * 100)
        : 0,
      upsell02Plans: Object.entries(upsell02Plans)
        .map(([plan, count]) => ({ plan, count }))
        .sort((a, b) => b.count - a.count),
      upsell01Viewed,
      upsell01ConversionRate: upsell01Viewed
        ? Math.round((upsell01Accepted / upsell01Viewed) * 100)
        : 0,
    },
    traffic: {
      sessionsWithUtm,
      bySource: Object.entries(sourcesByName)
        .map(([source, count]) => ({ source, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
      topSource: Object.entries(sourcesByName).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
      topCampaign: Object.entries(campaignsByName).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
    },
  };
}

// ============= STYLES =============

const loginStyles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: "#0A0A0A",
    color: "#fff",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontFamily: "-apple-system, sans-serif",
    padding: 24,
  },
  card: {
    background: "#141414",
    border: "1px solid #1F1F1F",
    borderRadius: 12,
    padding: 32,
    width: "100%",
    maxWidth: 360,
    display: "flex",
    flexDirection: "column",
    gap: 16,
  },
  title: { fontSize: 22, fontWeight: 800, margin: 0, textAlign: "center" },
  subtitle: { color: "#666", fontSize: 13, textAlign: "center", margin: 0 },
  input: {
    background: "#0A0A0A",
    border: "2px solid #333",
    color: "#fff",
    padding: "12px 14px",
    borderRadius: 6,
    fontSize: 15,
    outline: "none",
    fontFamily: "inherit",
  },
  error: {
    background: "#7F1D1D33",
    color: "#FCA5A5",
    padding: 10,
    borderRadius: 6,
    fontSize: 13,
    textAlign: "center",
  },
  button: {
    background: "#8B5CF6",
    color: "#fff",
    border: "none",
    padding: "12px 20px",
    borderRadius: 6,
    fontSize: 14,
    fontWeight: 700,
    cursor: "pointer",
  },
};

const statsStyles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: "#0A0A0A",
    color: "#fff",
    fontFamily: "-apple-system, sans-serif",
    padding: 24,
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 24,
    flexWrap: "wrap",
    gap: 12,
  },
  title: { fontSize: 24, fontWeight: 800, margin: 0 },
  headerActions: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" },
  periodSelect: {
    background: "#1F1F1F",
    color: "#fff",
    border: "1px solid #333",
    padding: "8px 12px",
    borderRadius: 6,
    fontSize: 13,
    fontFamily: "inherit",
  },
  refreshBtn: {
    background: "#1F1F1F",
    color: "#fff",
    border: "1px solid #333",
    padding: "8px 14px",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 13,
  },
  adminLink: {
    background: "#8B5CF6",
    color: "#fff",
    textDecoration: "none",
    padding: "8px 14px",
    borderRadius: 6,
    fontSize: 13,
    fontWeight: 600,
  },
  section: {
    background: "#141414",
    border: "1px solid #1F1F1F",
    borderRadius: 12,
    padding: 24,
    marginBottom: 16,
  },
  sectionTitle: { fontSize: 18, fontWeight: 700, marginBottom: 16, marginTop: 0 },
  kpiRow: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: 12,
    marginBottom: 16,
  },
  kpi: {
    background: "#0A0A0A",
    border: "1px solid #1F1F1F",
    borderRadius: 8,
    padding: 16,
  },
  kpiLabel: {
    color: "#888",
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  kpiValue: { color: "#fff", fontSize: 24, fontWeight: 800, fontFamily: "monospace" },
  chartContainer: {
    background: "#0A0A0A",
    border: "1px solid #1F1F1F",
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
  },
  chartTitle: {
    fontSize: 13,
    fontWeight: 700,
    color: "#aaa",
    marginBottom: 12,
    marginTop: 0,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 13 },
  th: {
    textAlign: "left",
    color: "#888",
    fontWeight: 600,
    padding: "8px 6px",
    borderBottom: "1px solid #1F1F1F",
  },
  td: { padding: "8px 6px", borderBottom: "1px solid #1F1F1F" },
  funnel: { display: "flex", flexDirection: "column", gap: 8, marginTop: 12 },
  funnelRow: {
    display: "grid",
    gridTemplateColumns: "240px 1fr 100px",
    alignItems: "center",
    gap: 12,
  },
  funnelLabel: { color: "#fff", fontSize: 13, fontWeight: 600 },
  funnelBarContainer: {
    background: "#0A0A0A",
    height: 24,
    borderRadius: 4,
    overflow: "hidden",
  },
  funnelBar: {
    background: "linear-gradient(90deg, #8B5CF6, #EC4899)",
    height: "100%",
    transition: "width 300ms ease",
  },
  funnelCount: {
    color: "#fff",
    fontSize: 13,
    fontFamily: "monospace",
    textAlign: "right",
  },
};
