import { useEffect } from "react";

const S: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: "#0a0a18",
    fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    color: "#e2e8f0",
    padding: "0 0 80px",
  },
  hero: {
    background: "linear-gradient(135deg, #1a0533 0%, #0d1a3a 100%)",
    borderBottom: "1px solid rgba(139,92,246,0.2)",
    padding: "60px 24px 48px",
    textAlign: "center",
  },
  heroEyebrow: {
    display: "inline-block",
    background: "rgba(139,92,246,0.15)",
    border: "1px solid rgba(139,92,246,0.35)",
    borderRadius: 999,
    padding: "4px 14px",
    fontSize: 12,
    fontWeight: 700,
    letterSpacing: "0.06em",
    color: "#a78bfa",
    textTransform: "uppercase" as const,
    marginBottom: 20,
  },
  heroTitle: {
    fontSize: "clamp(26px, 5vw, 42px)",
    fontWeight: 800,
    lineHeight: 1.2,
    margin: "0 0 16px",
    color: "#fff",
  },
  heroSub: {
    fontSize: 16,
    color: "#94a3b8",
    maxWidth: 560,
    margin: "0 auto",
    lineHeight: 1.6,
  },
  container: {
    maxWidth: 720,
    margin: "0 auto",
    padding: "0 24px",
  },
  section: {
    marginTop: 48,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: "0.1em",
    textTransform: "uppercase" as const,
    color: "#7c3aed",
    marginBottom: 24,
  },
  card: {
    background: "#12122a",
    border: "1px solid rgba(255,255,255,0.07)",
    borderRadius: 14,
    padding: "22px 24px",
    marginBottom: 14,
    display: "flex",
    gap: 18,
    alignItems: "flex-start",
  },
  icon: {
    fontSize: 26,
    flexShrink: 0,
    marginTop: 1,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: 700,
    color: "#f1f5f9",
    margin: "0 0 6px",
  },
  cardBody: {
    fontSize: 14,
    color: "#94a3b8",
    lineHeight: 1.6,
    margin: 0,
  },
  divider: {
    height: 1,
    background: "rgba(255,255,255,0.06)",
    margin: "48px 0",
  },
  footer: {
    textAlign: "center" as const,
    marginTop: 48,
    fontSize: 13,
    color: "#475569",
    lineHeight: 1.6,
  },
};

const TIPS = [
  {
    icon: "🕐",
    title: "Post consistently at peak hours",
    body: "Instagram's algorithm rewards regular activity. Meta recommends posting 3–5 times per week. Use Instagram Insights to find when your specific audience is most active — it varies by niche and location.",
  },
  {
    icon: "💬",
    title: "Reply to every comment within the first hour",
    body: "The first 60 minutes after posting are critical. Every reply you write counts as additional engagement, which signals the algorithm to push your content to more people.",
  },
  {
    icon: "📖",
    title: "Use all caption space intentionally",
    body: "Meta's own guidelines encourage meaningful captions. Start with a strong hook in the first two lines (before 'more'), then add value, and close with a clear question or call to action to drive comments.",
  },
  {
    icon: "🎯",
    title: "Use 3–5 highly relevant hashtags",
    body: "Instagram officially recommends using fewer, more targeted hashtags. Focus on hashtags that match your exact niche and content — not just the most popular ones.",
  },
  {
    icon: "📲",
    title: "Prioritize Reels",
    body: "Meta has confirmed Reels receive the highest organic reach on the platform. Short videos (15–30 seconds) with a clear hook in the first 3 seconds consistently outperform static posts.",
  },
  {
    icon: "📊",
    title: "Use interactive Stories features",
    body: "Polls, quizzes, question boxes, and sliders are built-in engagement tools that Meta actively promotes. They're easy for followers to interact with and boost your overall account activity signal.",
  },
  {
    icon: "🤝",
    title: "Collaborate with accounts in your niche",
    body: "Instagram's Collab Posts let two accounts co-author content, sharing reach instantly. This is one of the most effective officially supported ways to grow your engaged audience quickly.",
  },
  {
    icon: "📍",
    title: "Add location tags",
    body: "Adding a location makes your content discoverable to people searching that place. This is especially effective for local businesses, events, and lifestyle creators.",
  },
  {
    icon: "🔔",
    title: "Ask followers to turn on notifications",
    body: "Simply asking your audience to 'turn on post notifications' in a Story or caption is completely within Instagram's guidelines and directly increases how many people see your content.",
  },
  {
    icon: "📈",
    title: "Study your analytics every week",
    body: "Instagram Insights shows which posts drive the most reach, saves, and shares — not just likes. Use this data to double down on what's working. Meta provides this tool free to all accounts.",
  },
];

const DONT = [
  {
    icon: "🚫",
    title: "Buy fake followers or engagement pods",
    body: "Meta's Community Standards explicitly prohibit artificially inflating metrics through inauthentic behavior. Accounts that use fake engagement risk reduced reach and suspension.",
  },
  {
    icon: "⛔",
    title: "Use banned or irrelevant hashtags",
    body: "Some hashtags are restricted by Instagram. Using them can suppress your post's visibility across the platform, even if the content itself is fine.",
  },
  {
    icon: "🔁",
    title: "Post duplicate or repetitive content",
    body: "Instagram's algorithm deprioritizes content it identifies as recycled or low-effort. Always add something new — a different angle, caption, or format.",
  },
];

export default function EngagementTips() {
  useEffect(() => {
    document.title = "How to Get More Instagram Engagement — Follow-me";
  }, []);

  return (
    <div style={S.page}>
      <div style={S.hero}>
        <div style={S.heroEyebrow}>Instagram Growth Guide</div>
        <h1 style={S.heroTitle}>
          How to Get More Instagram<br />Engagement (The Right Way)
        </h1>
        <p style={S.heroSub}>
          Simple, proven tips that follow Meta's official guidelines — no shortcuts, no risk to your account.
        </p>
      </div>

      <div style={S.container}>
        <div style={S.section}>
          <div style={S.sectionLabel}>✅ What to do</div>
          {TIPS.map((tip) => (
            <div key={tip.title} style={S.card}>
              <span style={S.icon}>{tip.icon}</span>
              <div>
                <p style={S.cardTitle}>{tip.title}</p>
                <p style={S.cardBody}>{tip.body}</p>
              </div>
            </div>
          ))}
        </div>

        <div style={S.divider} />

        <div>
          <div style={S.sectionLabel}>❌ What to avoid</div>
          {DONT.map((tip) => (
            <div key={tip.title} style={S.card}>
              <span style={S.icon}>{tip.icon}</span>
              <div>
                <p style={S.cardTitle}>{tip.title}</p>
                <p style={S.cardBody}>{tip.body}</p>
              </div>
            </div>
          ))}
        </div>

        <p style={S.footer}>
          All tips on this page follow Meta's official Community Standards and Creator guidelines.<br />
          © {new Date().getFullYear()} Follow-me
        </p>
      </div>
    </div>
  );
}
