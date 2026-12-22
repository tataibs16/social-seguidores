// Server-side templates for AUTOMATIC emails triggered by status transitions.
// Kept in sync with the client-side richer templates in
// artifacts/social-seguidores/src/lib/email-templates.ts.
// `htmlBody` here is the INNER body — `sendCustomEmail` wraps it with the
// shared Follow-me layout (header/footer + unsubscribe).

export interface ServerEmailTemplate {
  templateId: "auto_received" | "auto_processing" | "auto_delivered" | "auto_needs_handle" | "auto_needs_post_link";
  subject: string;
  buildHtmlBody: (vars: {
    customerName: string;
    instagramUsername: string;
    quantity: number;
    serviceLabel?: string;
  }) => string;
}

/**
 * Maps a plan slug to a human-readable service label used in email copy.
 * "likes-10k" → "likes" | "views-6k" → "video views" | anything else → "followers"
 */
export function getServiceLabel(planSlug?: string | null): string {
  if (planSlug?.startsWith("likes-")) return "likes";
  if (planSlug?.startsWith("views-")) return "video views";
  return "followers";
}

/**
 * Sent automatically to the customer when their payment arrives without an
 * @username on file (no pre-order matched). Asks them to reply with their @
 * so the operator can edit the order and dispatch.
 *
 * Note: this template ignores `instagramUsername` (it's the placeholder) and
 * uses the order ID from the orderId param of sendCustomEmail (mentioned in
 * the subject so the operator can match the customer reply via Gmail inbox).
 */
export const TPL_AUTO_NEEDS_HANDLE: Omit<ServerEmailTemplate, "buildHtmlBody"> & {
  buildHtmlBody: (vars: {
    customerName: string;
    quantity: number;
    planName: string;
    orderId: string;
  }) => string;
} = {
  templateId: "auto_needs_handle",
  subject: "🎉 Payment received — we just need your Instagram @",
  buildHtmlBody: ({ customerName, quantity, planName, orderId }) => {
    const name = escapeHtml(firstName(customerName));
    const qty = quantity.toLocaleString("en-US");
    const plan = escapeHtml(planName);
    const oid = escapeHtml(orderId);
    return `
      <p style="margin:0 0 16px;color:#1F1B2E;font-size:15px;line-height:1.6;">Hi <strong>${name}</strong>,</p>
      <p style="margin:0 0 16px;color:#1F1B2E;font-size:15px;line-height:1.6;">We've received your payment — thank you! 🎉</p>
      <ul style="margin:0 0 16px;padding-left:20px;color:#1F1B2E;font-size:15px;line-height:1.7;">
        <li><strong>Plan:</strong> ${plan}</li>
        <li><strong>Quantity:</strong> ${qty} followers</li>
      </ul>
      <p style="margin:0 0 16px;color:#1F1B2E;font-size:15px;line-height:1.6;">We noticed your <strong>Instagram @ wasn't included</strong> with your order (you likely went straight to checkout without filling in the field on our site). Without your @, we can't deliver the followers.</p>
      <p style="margin:0 0 16px;color:#1F1B2E;font-size:15px;line-height:1.6;"><strong>Please reply to this email with your Instagram @</strong> (for example: <code>@yourhandle</code>). As soon as we receive it, we'll start delivery within minutes.</p>
      <p style="margin:0 0 16px;color:#1F1B2E;font-size:14px;line-height:1.6;color:#6b7280;">Also please make sure your profile is set to <strong>public</strong> so we can deliver without issues.</p>
      <p style="margin:0;color:#1F1B2E;font-size:13px;line-height:1.6;color:#6b7280;">Order reference: <code>${oid}</code></p>
    `;
  },
};

function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function firstName(full: string): string {
  return (full || "there").split(" ")[0];
}

export const TPL_AUTO_RECEIVED: ServerEmailTemplate = {
  templateId: "auto_received",
  subject: "✅ Payment confirmed — your order is on its way!",
  buildHtmlBody: ({ customerName, instagramUsername, quantity, serviceLabel = "followers" }) => {
    const name = escapeHtml(firstName(customerName));
    const handle = escapeHtml(instagramUsername.replace(/^@+/, ""));
    const qty = quantity.toLocaleString("en-US");
    const isPost = serviceLabel === "likes" || serviceLabel === "video views";
    return `
      <p style="margin:0 0 16px;color:#1F1B2E;font-size:15px;line-height:1.6;">Hi <strong>${name}</strong>,</p>
      <p style="margin:0 0 16px;color:#1F1B2E;font-size:15px;line-height:1.6;">Great news — we've received your payment and your order is confirmed! 🎉</p>
      <ul style="margin:0 0 16px;padding-left:20px;color:#1F1B2E;font-size:15px;line-height:1.7;">
        <li><strong>Instagram:</strong> @${handle}</li>
        <li><strong>Quantity:</strong> ${qty} ${escapeHtml(serviceLabel)}</li>
      </ul>
      <p style="margin:0 0 16px;color:#1F1B2E;font-size:15px;line-height:1.6;">We'll start processing your order shortly. You'll receive another email as soon as delivery begins — usually within a few hours.</p>
      <p style="margin:0 0 16px;color:#1F1B2E;font-size:15px;line-height:1.6;">In the meantime, please make sure your Instagram ${isPost ? "account and post are set to" : "profile is set to"} <strong>public</strong> so we can deliver without any issues.</p>
      <p style="margin:0;color:#1F1B2E;font-size:15px;line-height:1.6;">Thank you for choosing Follow-me!</p>
    `;
  },
};

export const TPL_AUTO_PROCESSING: ServerEmailTemplate = {
  templateId: "auto_processing",
  subject: "Your Follow-me order is being processed 🚀",
  buildHtmlBody: ({ customerName, instagramUsername, quantity, serviceLabel = "followers" }) => {
    const name = escapeHtml(firstName(customerName));
    const handle = escapeHtml(instagramUsername.replace(/^@+/, ""));
    const qty = quantity.toLocaleString("en-US");
    const svc = escapeHtml(serviceLabel);
    const isPost = serviceLabel === "likes" || serviceLabel === "video views";
    return `
      <p style="margin:0 0 16px;color:#1F1B2E;font-size:15px;line-height:1.6;">Hi <strong>${name}</strong>,</p>
      <p style="margin:0 0 16px;color:#1F1B2E;font-size:15px;line-height:1.6;">Great news — your order is now being processed.</p>
      <ul style="margin:0 0 16px;padding-left:20px;color:#1F1B2E;font-size:15px;line-height:1.7;">
        <li><strong>Instagram:</strong> @${handle}</li>
        <li><strong>Quantity:</strong> ${qty} ${svc}</li>
      </ul>
      <p style="margin:0 0 16px;color:#1F1B2E;font-size:15px;line-height:1.6;">You'll see your ${svc} arriving within the next 12–24 hours. Make sure your ${isPost ? "account and post stay" : "profile stays"} public until delivery is complete.</p>
      <p style="margin:0;color:#1F1B2E;font-size:15px;line-height:1.6;">Thanks for trusting Follow-me.</p>
    `;
  },
};

/**
 * Sent automatically when a Likes or Views upsell payment arrives via webhook
 * plan code (no pre-order / no post link on file). Asks the customer to reply
 * with the exact post URL so the operator can set it in admin and dispatch.
 */
export const TPL_AUTO_NEEDS_POST_LINK: Omit<ServerEmailTemplate, "buildHtmlBody"> & {
  buildHtmlBody: (vars: {
    customerName: string;
    quantity: number;
    planName: string;
    orderId: string;
  }) => string;
} = {
  templateId: "auto_needs_post_link",
  subject: "🎉 Payment received — we just need the link to your post!",
  buildHtmlBody: ({ customerName, quantity, planName, orderId }) => {
    const name = escapeHtml(firstName(customerName));
    const qty = quantity.toLocaleString("en-US");
    const plan = escapeHtml(planName);
    const oid = escapeHtml(orderId);
    return `
      <p style="margin:0 0 16px;color:#1F1B2E;font-size:15px;line-height:1.6;">Hi <strong>${name}</strong>,</p>
      <p style="margin:0 0 16px;color:#1F1B2E;font-size:15px;line-height:1.6;">We've received your payment — thank you! 🎉</p>
      <ul style="margin:0 0 16px;padding-left:20px;color:#1F1B2E;font-size:15px;line-height:1.7;">
        <li><strong>Plan:</strong> ${plan}</li>
        <li><strong>Quantity:</strong> ${qty}</li>
      </ul>
      <p style="margin:0 0 16px;color:#1F1B2E;font-size:15px;line-height:1.6;">To complete your order we need the <strong>direct link to the Instagram post</strong> you'd like us to boost. Without it, we can't start delivery.</p>
      <p style="margin:0 0 16px;color:#1F1B2E;font-size:15px;line-height:1.6;"><strong>Please reply to this email with the full post URL</strong>, for example:<br>
        <code style="background:#f3f4f6;padding:2px 6px;border-radius:4px;font-size:13px;">https://www.instagram.com/p/XXXXXXXXXXX/</code>
      </p>
      <p style="margin:0 0 16px;color:#1F1B2E;font-size:14px;line-height:1.6;color:#6b7280;">Make sure the post is on a <strong>public</strong> account so we can deliver without issues.</p>
      <p style="margin:0;color:#1F1B2E;font-size:13px;line-height:1.6;color:#6b7280;">Order reference: <code>${oid}</code></p>
    `;
  },
};

export const TPL_AUTO_DELIVERED: ServerEmailTemplate = {
  templateId: "auto_delivered",
  subject: "✅ Your Follow-me order is complete — thank you!",
  buildHtmlBody: ({ customerName, instagramUsername, quantity, serviceLabel = "followers" }) => {
    const name = escapeHtml(firstName(customerName));
    const handle = escapeHtml(instagramUsername.replace(/^@+/, ""));
    const qty = quantity.toLocaleString("en-US");
    const svc = escapeHtml(serviceLabel);
    const headline =
      serviceLabel === "likes"
        ? `Your post just got ${qty} new likes 🎉`
        : serviceLabel === "video views"
          ? `Your post just got ${qty} new video views 🎉`
          : `Welcome to your new follower count 🎉`;
    return `
      <p style="margin:0 0 16px;color:#1F1B2E;font-size:15px;line-height:1.6;">Hi <strong>${name}</strong>,</p>
      <p style="margin:0 0 16px;color:#1F1B2E;font-size:15px;line-height:1.6;">Your order has been fully delivered. ${headline}</p>
      <ul style="margin:0 0 16px;padding-left:20px;color:#1F1B2E;font-size:15px;line-height:1.7;">
        <li><strong>Instagram:</strong> @${handle}</li>
        <li><strong>Quantity delivered:</strong> ${qty} ${svc}</li>
      </ul>
      <p style="margin:0 0 16px;color:#1F1B2E;font-size:15px;line-height:1.6;"><strong>Want to grow even faster?</strong> As a thank-you, here's <strong>50% OFF</strong> on your next order:</p>
      <p style="text-align:center;margin:24px 0;">
        <a href="https://follow-me.chat/v1/?utm_source=email&utm_medium=transactional&utm_campaign=delivered_upsell#planos-grid" style="display:inline-block;background:linear-gradient(135deg,#8B5CF6,#EC4899,#F97316);color:#fff;padding:14px 28px;border-radius:10px;text-decoration:none;font-weight:bold;">
          Get 50% OFF →
        </a>
      </p>
      <p style="margin:0;color:#1F1B2E;font-size:15px;line-height:1.6;">Just use code <strong>INSTAPOP50</strong> at checkout.</p>
    `;
  },
};
