import { Resend } from "resend";
import nodemailer from "nodemailer";

const apiKey = process.env.RESEND_API_KEY;
const fromEmail = process.env.RESEND_FROM_EMAIL || "Follow-me <order@instapop.net>";
const SUPPORT_EMAIL = "support@iastalker.com";

let resend: Resend | null = null;

if (apiKey) {
  resend = new Resend(apiKey);
} else {
  // eslint-disable-next-line no-console
  console.warn("RESEND_API_KEY not set — transactional email will use the Gmail fallback when configured");
}

function buildHeaders(_orderId?: string): Record<string, string> {
  return {};
}

export interface OrderConfirmationParams {
  to: string;
  customerName: string;
  instagramUsername: string;
  quantity: number;
  orderId: string;
  planSlug?: string | null;
}

export interface SendResult {
  success: boolean;
  resendId?: string;
  error?: string;
}

/**
 * Build the order-confirmation email content (subject + inner HTML) without
 * sending it. Useful when callers also need to persist the rendered HTML
 * (e.g. into the email-history log).
 */
function getServiceLabel(planSlug?: string | null): string {
  if (planSlug?.startsWith("likes-")) return "likes";
  if (planSlug?.startsWith("views-")) return "video views";
  return "followers";
}

export function renderOrderConfirmationContent(params: OrderConfirmationParams): {
  subject: string;
  innerHtml: string;
  preheader: string;
} {
  const { customerName, instagramUsername, quantity, orderId, planSlug } = params;
  const firstName = (customerName || "there").split(" ")[0];
  const cleanUsername = instagramUsername.replace(/^@+/, "");
  const formattedQty = quantity.toLocaleString("en-US");
  const serviceLabel = getServiceLabel(planSlug);
  return {
    subject: `Your order is confirmed — ${formattedQty} ${serviceLabel} on the way`,
    innerHtml: buildOrderConfirmationInner({
      firstName,
      cleanUsername,
      formattedQty,
      orderId,
      serviceLabel,
    }),
    preheader:
      `Your ${serviceLabel} are on the way — delivery starts within 24 hours.`,
  };
}

export async function sendOrderConfirmationEmail(
  params: OrderConfirmationParams,
): Promise<SendResult> {
  const { to, orderId } = params;
  const { subject, innerHtml, preheader } = renderOrderConfirmationContent(params);
  const html = buildEmailLayout({ innerHtml, orderId, preheader });
  return doSend({ to, subject, html, orderId });
}

// Generic wrapper used by manual admin sends and auto status emails.
// `htmlBody` is the inner content (already HTML-escaped where needed) and
// will be wrapped with the shared Follow-me layout (header + footer + unsub).
export async function sendCustomEmail(
  toEmail: string,
  subject: string,
  htmlBody: string,
  opts: { orderId: string; preheader?: string } = { orderId: "" },
): Promise<SendResult> {
  const html = buildEmailLayout({
    innerHtml: htmlBody,
    orderId: opts.orderId,
    preheader: opts.preheader,
  });
  return doSend({ to: toEmail, subject, html, orderId: opts.orderId });
}

// ─── Gmail sender (via nodemailer SMTP) ──────────────────────────────────────

const GMAIL_USER = "instapopsoftware@gmail.com";

/**
 * Singleton pooled SMTP transporter for Gmail.
 *
 * Creating a new transporter per email causes one SMTP authentication handshake
 * per message — Gmail detects this as "too many login attempts" (454 4.7.0) and
 * temporarily blocks the account.
 *
 * With pool:true + maxConnections:1 nodemailer authenticates ONCE and reuses
 * the open connection for every subsequent send in the process lifetime.
 * If the connection is dropped, nodemailer re-establishes it automatically.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type GmailTransporter = nodemailer.Transporter<any>;
let _gmailTransporter: GmailTransporter | null = null;
let _gmailTransporterPass: string | null = null;

function getGmailTransporter(): GmailTransporter {
  const appPassword = process.env.GMAIL_APP_PASSWORD ?? "";
  // Recreate if password changed (e.g. env reload in dev)
  if (_gmailTransporter !== null && _gmailTransporterPass === appPassword) {
    return _gmailTransporter;
  }
  if (_gmailTransporter !== null) {
    try { _gmailTransporter.close(); } catch { /* ignore */ }
  }
  _gmailTransporterPass = appPassword;
  _gmailTransporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 587,
    secure: false,
    pool: true,          // keep the connection alive between sends
    maxConnections: 1,   // one connection is enough; avoids parallel auth storms
    maxMessages: 500,    // recycle after 500 messages to stay healthy
    auth: { user: GMAIL_USER, pass: appPassword },
  }) as GmailTransporter;
  return _gmailTransporter;
}

/**
 * Send an email via Gmail SMTP using an App Password.
 * Requires GMAIL_APP_PASSWORD env var (generate one at
 * https://myaccount.google.com/apppasswords with 2FA enabled).
 */
export async function sendCustomEmailViaGmail(
  toEmail: string,
  subject: string,
  htmlBody: string,
  opts: { orderId: string; preheader?: string } = { orderId: "" },
): Promise<SendResult> {
  const appPassword = process.env.GMAIL_APP_PASSWORD;
  if (!appPassword) {
    // eslint-disable-next-line no-console
    console.warn("GMAIL_APP_PASSWORD not set — Gmail send skipped");
    return { success: false, error: "GMAIL_APP_PASSWORD not configured" };
  }

  const html = buildEmailLayout({
    innerHtml: htmlBody,
    orderId: opts.orderId,
    preheader: opts.preheader,
  });

  try {
    const transporter = getGmailTransporter();
    const info = await transporter.sendMail({
      from: `Follow-me <${GMAIL_USER}>`,
      to: toEmail,
      replyTo: GMAIL_USER,
      subject,
      html,
      headers: buildHeaders(opts.orderId),
    });

    // eslint-disable-next-line no-console
    console.log("Gmail email sent:", { to: toEmail, orderId: opts.orderId, messageId: info.messageId });
    return { success: true, resendId: String(info.messageId) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // eslint-disable-next-line no-console
    console.error("Gmail send failed:", err);
    return { success: false, error: msg };
  }
}

async function doSend(params: {
  to: string;
  subject: string;
  html: string;
  orderId: string;
}): Promise<SendResult> {
  const { to, subject, html, orderId } = params;

  if (!resend) {
    const appPassword = process.env.GMAIL_APP_PASSWORD;
    if (!appPassword) {
      // eslint-disable-next-line no-console
      console.warn("No transactional email provider configured", { orderId });
      return { success: false, error: "No transactional email provider configured" };
    }
    try {
      const info = await getGmailTransporter().sendMail({
        from: `Follow-me <${GMAIL_USER}>`,
        to,
        replyTo: GMAIL_USER,
        subject,
        html,
        headers: buildHeaders(orderId),
      });
      // eslint-disable-next-line no-console
      console.log("Gmail fallback email sent:", { to, orderId, messageId: info.messageId });
      return { success: true, resendId: String(info.messageId) };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // eslint-disable-next-line no-console
      console.error("Gmail fallback email failed:", err);
      return { success: false, error: msg };
    }
  }

  try {
    const result = await resend.emails.send({
      from: fromEmail,
      to,
      replyTo: "instapopsoftware@gmail.com",
      subject,
      html,
      headers: buildHeaders(orderId),
    });

    const data = (result as { data?: { id?: string } | null }).data;
    const resendErr = (result as { error?: { message?: string } | null }).error;
    if (resendErr) {
      // eslint-disable-next-line no-console
      console.error("Resend returned error:", resendErr);
      return { success: false, error: resendErr.message || "Resend error" };
    }
    // eslint-disable-next-line no-console
    console.log("Email sent successfully:", { to, orderId, resendId: data?.id });
    return { success: true, resendId: data?.id };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // eslint-disable-next-line no-console
    console.error("Failed to send email:", err);
    return { success: false, error: msg };
  }
}

// ============================================================
// HTML BUILDERS
// ============================================================

function buildEmailLayout(params: {
  innerHtml: string;
  orderId: string;
  preheader?: string;
}): string {
  const { innerHtml, orderId, preheader } = params;
  const safePreheader = preheader ? escapeHtml(preheader) : "";

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Follow-me</title>
</head>
<body style="margin: 0; padding: 0; background-color: #0F0820; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;">
  ${
    safePreheader
      ? `<div style="display: none; max-height: 0; overflow: hidden; color: transparent; opacity: 0; line-height: 0; mso-hide: all;">${safePreheader}</div>`
      : ""
  }
  <div style="max-width: 560px; margin: 0 auto; padding: 32px 24px;">

    <!-- Logo -->
    <div style="text-align: center; margin-bottom: 32px;">
      <h1 style="margin: 0; background: linear-gradient(135deg, #8B5CF6, #EC4899, #F97316); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; font-size: 32px; font-weight: 800; letter-spacing: -0.02em;">Follow-me</h1>
    </div>

    <!-- Card principal -->
    <div style="background: #ffffff; border-radius: 16px; padding: 40px 32px; box-shadow: 0 8px 24px rgba(0,0,0,0.2);">
      ${innerHtml}
    </div>

    <!-- CTA -->
    <div style="text-align: center; margin-top: 24px; padding: 20px 24px; background: linear-gradient(135deg, #1a0e33, #2d1b5e); border-radius: 12px;">
      <p style="margin: 0 0 8px; color: #fff; font-size: 15px; font-weight: 700;">Want to grow your Instagram even more? 🚀</p>
      <p style="margin: 0 0 14px; color: #c4b5fd; font-size: 13px;">Check out our plans and get more followers today.</p>
      <a href="https://follow-me.chat/v1/?utm_source=email&utm_medium=transactional&utm_campaign=email_footer#planos-grid" style="display: inline-block; background: linear-gradient(135deg, #8B5CF6, #EC4899, #F97316); color: #fff; padding: 12px 28px; border-radius: 10px; text-decoration: none; font-weight: 700; font-size: 14px;">
        Visit Follow-me →
      </a>
    </div>

    <!-- Footer -->
    <div style="text-align: center; margin-top: 24px; padding: 16px;">
      <p style="margin: 0 0 12px; color: #888; font-size: 13px;">
        Need help? Just reply to this email.
      </p>
      <p style="margin: 0 0 8px; color: #888; font-size: 11px; line-height: 1.5;">
        You're receiving this email because you placed an order at Follow-me.
      </p>
      <p style="margin: 0 0 16px; color: #888; font-size: 12px;">
        Follow us for growth tips &amp; updates:
        <br />
        <a href="https://www.instagram.com/app.followme.oficial" style="color: #EC4899; text-decoration: none; font-weight: 600;">
          📸 @app.followme.oficial
        </a>
      </p>
      <p style="margin: 0; color: #666; font-size: 11px;">
        © ${new Date().getFullYear()} Follow-me · Real followers, real growth
      </p>
    </div>

  </div>
</body>
</html>
  `.trim();
}

function buildOrderConfirmationInner(params: {
  firstName: string;
  cleanUsername: string;
  formattedQty: string;
  orderId: string;
  serviceLabel: string;
}): string {
  const { firstName, cleanUsername, formattedQty, orderId, serviceLabel } = params;
  const safeFirstName = escapeHtml(firstName);
  const safeUsername = escapeHtml(cleanUsername);
  const safeOrderId = escapeHtml(orderId);
  const safeSvc = escapeHtml(serviceLabel);
  const isPost = serviceLabel === "likes" || serviceLabel === "video views";

  return `
      <!-- Check icon -->
      <div style="text-align: center; margin-bottom: 24px;">
        <div style="display: inline-block; width: 64px; height: 64px; border-radius: 50%; background: linear-gradient(135deg, #8B5CF6, #EC4899); color: #fff; font-size: 32px; line-height: 64px; font-weight: 800;">
          ✓
        </div>
      </div>

      <h2 style="margin: 0 0 12px; color: #1F1B2E; font-size: 26px; font-weight: 800; text-align: center; letter-spacing: -0.02em;">
        Order Confirmed!
      </h2>
      <p style="margin: 0 0 28px; color: #666; font-size: 15px; text-align: center; line-height: 1.5;">
        Hi ${safeFirstName}, your ${safeSvc} are on the way 🚀
      </p>

      <div style="background: #FAF5FF; border-left: 4px solid #8B5CF6; padding: 20px; border-radius: 8px; margin-bottom: 24px;">
        <div style="margin-bottom: 12px;">
          <div style="color: #888; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; font-weight: 600;">${escapeHtml(serviceLabel.charAt(0).toUpperCase() + serviceLabel.slice(1))} ordered</div>
          <div style="color: #1F1B2E; font-size: 22px; font-weight: 800; font-family: 'Courier New', monospace;">${formattedQty}</div>
        </div>
        <div style="margin-bottom: 12px;">
          <div style="color: #888; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; font-weight: 600;">Delivering to</div>
          <div style="color: #1F1B2E; font-size: 18px; font-weight: 700;">@${safeUsername}</div>
        </div>
        <div>
          <div style="color: #888; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; font-weight: 600;">Estimated delivery</div>
          <div style="color: #1F1B2E; font-size: 16px; font-weight: 600;">Within 24 hours</div>
        </div>
      </div>

      <div style="background: #FFF7ED; border: 1px solid #FED7AA; padding: 16px; border-radius: 8px; margin-bottom: 24px;">
        <div style="color: #C2410C; font-size: 13px; font-weight: 700; margin-bottom: 8px;">⚠️ Important — read this</div>
        <ul style="margin: 0; padding-left: 18px; color: #1F1B2E; font-size: 14px; line-height: 1.6;">
          <li>Keep your Instagram ${isPost ? "account and post" : "account"} <strong>public</strong> until delivery is complete</li>
          <li>Don't switch to private during the next 24 hours</li>
          <li>You don't need to do anything else — just wait</li>
        </ul>
      </div>

      <div style="text-align: center; padding-top: 16px; border-top: 1px solid #F3F4F6;">
        <span style="color: #888; font-size: 12px;">Order ID: </span>
        <span style="color: #1F1B2E; font-size: 12px; font-family: 'Courier New', monospace; font-weight: 600;">${safeOrderId}</span>
      </div>
  `;
}

function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
