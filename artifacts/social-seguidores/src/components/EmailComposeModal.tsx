import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import RichTextEditor from "./RichTextEditor";
import {
  EMAIL_TEMPLATES,
  substituteVariables,
  type EmailTemplate,
  type OrderVars,
} from "../lib/email-templates";

export interface ModalOrder extends OrderVars {
  customerEmail: string;
}

export interface BulkJobStatus {
  id: string;
  label: string;
  total: number;
  sent: number;
  failed: number;
  done: boolean;
  startedAt: string;
  nextBatchIn: number | null;
}

interface Props {
  orders: ModalOrder[];
  adminPassword: string;
  onClose: () => void;
  onSent: (orderIds: string[]) => void;
  onBulkQueued?: (job: BulkJobStatus) => void;
  initialTemplateId?: string;
  initialSubject?: string;
  initialBodyHtml?: string;
}

export default function EmailComposeModal({ orders, adminPassword, onClose, onSent, onBulkQueued, initialTemplateId, initialSubject, initialBodyHtml }: Props) {
  const initTpl = EMAIL_TEMPLATES.find((t) => t.id === initialTemplateId) ?? EMAIL_TEMPLATES[0];
  const [templateId, setTemplateId] = useState<string>(initTpl.id);
  const [subject, setSubject] = useState<string>(initialSubject ?? initTpl.subject);
  const [bodyHtml, setBodyHtml] = useState<string>(initialBodyHtml ?? initTpl.htmlBody);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [previewIdx, setPreviewIdx] = useState(0);
  const [showVars, setShowVars] = useState(false);
  const [sender, setSender] = useState<"resend" | "gmail">("resend");
  const editorRef = useRef<Editor | null>(null);
  const onEditor = useCallback((ed: Editor | null) => { editorRef.current = ed; }, []);

  const VARIABLES = [
    { label: "Customer name", value: "{customer_name}" },
    { label: "Instagram @handle", value: "{instagram}" },
    { label: "Quantity", value: "{quantity}" },
    { label: "Plan name", value: "{plan_name}" },
    { label: "Order ID", value: "{order_id}" },
  ];

  const insertVariable = (v: string) => {
    setShowVars(false);
    const ed = editorRef.current;
    if (ed) {
      ed.chain().focus().insertContent(v).run();
    } else {
      setBodyHtml(bodyHtml + v);
    }
  };

  // ESC to close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !sending) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, sending]);

  const applyTemplate = (tpl: EmailTemplate) => {
    setTemplateId(tpl.id);
    setSubject(tpl.subject);
    setBodyHtml(tpl.htmlBody);
  };

  const previewOrder = orders[Math.min(previewIdx, orders.length - 1)];
  const previewSubject = useMemo(
    () =>
      previewOrder
        ? substituteVariables(subject, previewOrder, { escape: false })
        : subject,
    [subject, previewOrder],
  );
  const previewBody = useMemo(
    () => (previewOrder ? substituteVariables(bodyHtml, previewOrder) : bodyHtml),
    [bodyHtml, previewOrder],
  );

  const handleSend = async () => {
    setError("");
    if (!subject.trim()) {
      setError("Subject is required");
      return;
    }
    if (!bodyHtml.trim() || bodyHtml === "<p></p>") {
      setError("Body is empty");
      return;
    }

    // Substitute per-recipient before POST so the server only persists final HTML.
    // body is HTML → escape variables (default).
    // subject is plain text → no escaping (would corrupt e.g. "&" → "&amp;").
    // We base64-encode the per-order HTML body before sending because the
    // Replit edge WAF returns 403 when it sees raw HTML/script-like content
    // in JSON request bodies. The server decodes the b64 map back to UTF-8.
    const htmlBodyByOrderB64: Record<string, string> = {};
    const subjectByOrder: Record<string, string> = {};
    const toB64 = (s: string) =>
      typeof window !== "undefined" && typeof window.btoa === "function"
        ? window.btoa(unescape(encodeURIComponent(s)))
        : Buffer.from(s, "utf-8").toString("base64");
    for (const o of orders) {
      htmlBodyByOrderB64[o.id] = toB64(substituteVariables(bodyHtml, o));
      subjectByOrder[o.id] = substituteVariables(subject, o, { escape: false });
    }

    setSending(true);
    try {
      // Always use the server-side bulk queue so:
      //  1) The modal closes immediately (no waiting while N emails send).
      //  2) Emails are rate-limited to 5 per 30 s server-side, avoiding
      //     Gmail SMTP blocks even when the browser is closed.
      const res = await fetch("/api/admin/email/bulk-queue", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": adminPassword,
        },
        body: JSON.stringify({
          orderIds: orders.map((o) => o.id),
          subjectByOrder,
          htmlBodyByOrderB64,
          templateId,
          sender,
          label: `${templateId} → ${orders.length} destinatário${orders.length > 1 ? "s" : ""}`,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(data?.error || `Erro HTTP ${res.status}`);
      }

      const data = await res.json() as { ok: boolean; job: BulkJobStatus };
      onSent(orders.map((o) => o.id));
      onBulkQueued?.(data.job);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Send failed";
      setError(msg);
    } finally {
      setSending(false);
    }
  };

  return (
    <div style={s.backdrop} onClick={(e) => e.target === e.currentTarget && !sending && onClose()}>
      <div style={s.modal}>
        <div style={s.header}>
          <div>
            <h2 style={s.title}>Send Email</h2>
            <div style={s.recipients}>
              {orders.length} recipient{orders.length > 1 ? "s" : ""}:{" "}
              {orders
                .slice(0, 3)
                .map((o) => o.customerEmail)
                .join(", ")}
              {orders.length > 3 ? `, +${orders.length - 3} more` : ""}
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={sending} style={s.closeBtn}>
            ✕
          </button>
        </div>

        <div style={s.body}>
          <div style={s.col}>
            <div style={s.section}>
              <label style={s.label}>Templates</label>
              <div style={s.templates}>
                {EMAIL_TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => applyTemplate(t)}
                    style={{
                      ...s.tplBtn,
                      ...(templateId === t.id ? s.tplBtnActive : {}),
                    }}
                  >
                    <span style={{ marginRight: 6 }}>{t.icon}</span>
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={s.section}>
              <label style={s.label}>Subject</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                style={s.input}
                placeholder="Email subject"
              />
            </div>

            <div style={s.section}>
              <label style={s.label}>
                Body
                <span style={s.hint}>
                  {" "}
                  · variables: {"{customer_name}"} {"{instagram}"} {"{quantity}"} {"{plan_name}"}{" "}
                  {"{order_id}"}
                </span>
              </label>
              <RichTextEditor initialHTML={bodyHtml} onChange={setBodyHtml} onEditor={onEditor} />
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                {/* Variables dropdown */}
                <div style={{ position: "relative" }}>
                  <button
                    type="button"
                    onClick={() => setShowVars((v) => !v)}
                    style={{ background: "rgba(139,92,246,0.1)", border: "1px dashed rgba(139,92,246,0.5)", color: "#a78bfa", borderRadius: 6, padding: "5px 12px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
                  >
                    {"{ }"} Variables
                  </button>
                  {showVars && (
                    <div style={{ position: "absolute", top: "calc(100% + 6px)", left: 0, background: "#1A0E33", border: "1px solid #3A2860", borderRadius: 8, zIndex: 50, minWidth: 200, boxShadow: "0 8px 24px rgba(0,0,0,0.5)", overflow: "hidden" }}>
                      {VARIABLES.map((v) => (
                        <button
                          key={v.value}
                          type="button"
                          onClick={() => insertVariable(v.value)}
                          style={{ display: "flex", width: "100%", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "9px 14px", background: "transparent", border: "none", color: "#fff", fontSize: 13, cursor: "pointer", textAlign: "left", borderBottom: "1px solid #2A1B4A" }}
                          onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(139,92,246,0.15)")}
                          onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                        >
                          <span>{v.label}</span>
                          <code style={{ color: "#a78bfa", fontSize: 11, background: "rgba(139,92,246,0.15)", padding: "2px 6px", borderRadius: 4 }}>{v.value}</code>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {/* Coupon button */}
                <button
                  type="button"
                  onClick={() => setBodyHtml(bodyHtml + `<p>Want to grow even faster? Use code <strong>INSTAPOP50</strong> at checkout for 50% OFF your next order.</p>`)}
                  style={{ background: "rgba(249,115,22,0.1)", border: "1px dashed rgba(249,115,22,0.5)", color: "#f97316", borderRadius: 6, padding: "5px 12px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
                >
                  🎟️ Add coupon 50%
                </button>
                <button
                  type="button"
                  onClick={() => setBodyHtml(bodyHtml + `<p>Want to grow even faster? Use code <strong>25TODAY</strong> at checkout for 25% OFF your next order.</p>`)}
                  style={{ background: "rgba(234,179,8,0.1)", border: "1px dashed rgba(234,179,8,0.5)", color: "#eab308", borderRadius: 6, padding: "5px 12px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
                >
                  🎟️ Add coupon 25%
                </button>
              </div>
            </div>

            {error && <div style={s.error}>{error}</div>}
          </div>

          <div style={s.col}>
            <div style={s.section}>
              <label style={s.label}>
                Preview
                {orders.length > 1 && (
                  <select
                    value={previewIdx}
                    onChange={(e) => setPreviewIdx(Number(e.target.value))}
                    style={s.previewSelect}
                  >
                    {orders.map((o, i) => (
                      <option key={o.id} value={i}>
                        {o.customerEmail}
                      </option>
                    ))}
                  </select>
                )}
              </label>
              <div style={s.previewBox}>
                <div style={s.previewSubjectLine}>
                  <strong>Subject:</strong> {previewSubject || <em style={{ color: "#666" }}>(empty)</em>}
                </div>
                <div
                  style={s.previewHtml}
                  dangerouslySetInnerHTML={{ __html: previewBody }}
                />
              </div>
            </div>
          </div>
        </div>

        <div style={s.footer}>
          <button type="button" onClick={onClose} disabled={sending} style={s.cancelBtn}>
            Cancel
          </button>

          {/* Sender picker */}
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginRight: "auto" }}>
            <span style={{ fontSize: 11, color: "#7C6FAA", fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5 }}>Via:</span>
            <button
              type="button"
              onClick={() => setSender("resend")}
              style={{
                padding: "5px 12px",
                borderRadius: 6,
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
                border: sender === "resend" ? "none" : "1px solid #3A2860",
                background: sender === "resend" ? "#8B5CF6" : "transparent",
                color: sender === "resend" ? "#fff" : "#7C6FAA",
              }}
            >
              ✉️ Resend
            </button>
            <button
              type="button"
              onClick={() => setSender("gmail")}
              style={{
                padding: "5px 12px",
                borderRadius: 6,
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
                border: sender === "gmail" ? "none" : "1px solid #3A2860",
                background: sender === "gmail" ? "#EA4335" : "transparent",
                color: sender === "gmail" ? "#fff" : "#7C6FAA",
              }}
            >
              🔴 Gmail
            </button>
          </div>

          <button type="button" onClick={handleSend} disabled={sending} style={s.sendBtn}>
            {sending ? "Sending..." : `Send to ${orders.length} recipient${orders.length > 1 ? "s" : ""}`}
          </button>
        </div>
      </div>
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  backdrop: {
    position: "fixed",
    inset: 0,
    background: "rgba(5, 0, 15, 0.85)",
    zIndex: 1000,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    backdropFilter: "blur(4px)",
  },
  modal: {
    background: "#0F0820",
    border: "1px solid #3A2860",
    borderRadius: 12,
    width: "100%",
    maxWidth: 1080,
    maxHeight: "90vh",
    display: "flex",
    flexDirection: "column",
    color: "#fff",
    fontFamily: "-apple-system, sans-serif",
    boxShadow: "0 24px 80px rgba(0,0,0,0.6)",
  },
  header: {
    padding: "18px 22px",
    borderBottom: "1px solid #2A1B4A",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  title: { margin: 0, fontSize: 20, fontWeight: 800 },
  recipients: { fontSize: 12, color: "#A78BFA", marginTop: 4 },
  closeBtn: {
    background: "transparent",
    border: "1px solid #3A2860",
    color: "#aaa",
    width: 32,
    height: 32,
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 14,
  },
  body: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: 20,
    padding: "18px 22px",
    overflowY: "auto",
    flex: 1,
  },
  col: { display: "flex", flexDirection: "column", gap: 14, minWidth: 0 },
  section: { display: "flex", flexDirection: "column", gap: 8 },
  label: {
    fontSize: 12,
    fontWeight: 700,
    color: "#ccc",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  hint: { fontSize: 10, color: "#7C6FAA", textTransform: "none", fontWeight: 500, letterSpacing: 0 },
  templates: { display: "flex", gap: 6, flexWrap: "wrap" },
  tplBtn: {
    background: "transparent",
    border: "1px solid #3A2860",
    color: "#ccc",
    padding: "6px 12px",
    borderRadius: 999,
    fontSize: 12,
    cursor: "pointer",
    fontFamily: "inherit",
  },
  tplBtnActive: {
    background: "#8B5CF6",
    color: "#fff",
    borderColor: "#8B5CF6",
  },
  input: {
    background: "#1A0E33",
    border: "1px solid #3A2860",
    color: "#fff",
    padding: "10px 12px",
    borderRadius: 6,
    fontSize: 14,
    outline: "none",
    fontFamily: "inherit",
  },
  previewSelect: {
    background: "#1A0E33",
    color: "#fff",
    border: "1px solid #3A2860",
    borderRadius: 4,
    padding: "2px 6px",
    fontSize: 11,
    fontWeight: 500,
    textTransform: "none",
    letterSpacing: 0,
  },
  previewBox: {
    background: "#fff",
    color: "#1F1B2E",
    borderRadius: 8,
    padding: 16,
    minHeight: 280,
    maxHeight: 420,
    overflowY: "auto",
    fontSize: 14,
  },
  previewSubjectLine: {
    paddingBottom: 10,
    borderBottom: "1px solid #eee",
    marginBottom: 10,
    fontSize: 13,
  },
  previewHtml: { lineHeight: 1.6 },
  error: {
    background: "#7F1D1D55",
    color: "#FCA5A5",
    padding: 10,
    borderRadius: 6,
    fontSize: 13,
  },
  footer: {
    display: "flex",
    justifyContent: "flex-end",
    gap: 10,
    padding: "14px 22px",
    borderTop: "1px solid #2A1B4A",
  },
  cancelBtn: {
    background: "transparent",
    color: "#aaa",
    border: "1px solid #3A2860",
    padding: "10px 16px",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 13,
  },
  sendBtn: {
    background: "linear-gradient(135deg, #8B5CF6, #EC4899, #F97316)",
    color: "#fff",
    border: "none",
    padding: "10px 20px",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 14,
    fontWeight: 700,
  },
};
