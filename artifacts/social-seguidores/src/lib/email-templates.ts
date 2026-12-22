// Pre-defined manual email templates shown in the admin compose modal.
// Variables `{customer_name} {instagram} {quantity} {plan_name} {order_id}
// {order_slug}` are substituted client-side per recipient before POST.

export interface EmailTemplate {
  id: string;
  icon: string;
  label: string;
  subject: string;
  htmlBody: string;
}

export const EMAIL_TEMPLATES: EmailTemplate[] = [
  {
    id: "payment_received",
    icon: "💳",
    label: "Payment received",
    subject: "✅ Payment confirmed — your order is on its way!",
    htmlBody: `<p>Hi <strong>{customer_name}</strong>,</p>
<p>Great news — we've received your payment and your order is confirmed! 🎉</p>
<ul>
  <li><strong>Instagram:</strong> @{instagram}</li>
  <li><strong>Quantity:</strong> {quantity} followers</li>
</ul>
<p>We'll start processing your order shortly. You'll receive another email as soon as delivery begins — usually within a few hours.</p>
<p>In the meantime, please make sure your Instagram profile is set to <strong>public</strong> so we can deliver without any issues.</p>
<p>Thank you for choosing InstaPop!</p>`,
  },
  {
    id: "order_processing",
    icon: "🚀",
    label: "Order processing",
    subject: "Your InstaPop order is being processed",
    htmlBody: `<p>Hi <strong>{customer_name}</strong>,</p>
<p>Quick update — your order is now being processed.</p>
<ul>
  <li><strong>Instagram:</strong> @{instagram}</li>
  <li><strong>Quantity:</strong> {quantity} followers</li>
</ul>
<p>You'll start seeing followers arrive on your account within 12–24 hours. Make sure your profile stays public until delivery is complete.</p>
<p>Thanks for trusting InstaPop.</p>`,
  },
  {
    id: "delay_notice",
    icon: "⏳",
    label: "Delay notice",
    subject: "Small delay on your InstaPop order",
    htmlBody: `<p>Hi <strong>{customer_name}</strong>,</p>
<p>Your order for <strong>{quantity} followers</strong> on <strong>@{instagram}</strong> is taking a bit longer than usual.</p>
<p>We're working on it right now and you should see followers arriving within the next 12 hours. We appreciate your patience.</p>
<p>If you have any questions just reply to this email.</p>`,
  },
  {
    id: "order_delivered",
    icon: "✅",
    label: "Order delivered",
    subject: "Your InstaPop order is complete",
    htmlBody: `<p>Hi <strong>{customer_name}</strong>,</p>
<p>Your order has been fully delivered. Welcome to your new follower count 🎉</p>
<ul>
  <li><strong>Instagram:</strong> @{instagram}</li>
  <li><strong>Quantity delivered:</strong> {quantity} followers</li>
</ul>
`,
  },
  {
    id: "need_username",
    icon: "❓",
    label: "Need correct username",
    subject: "We need to confirm your Instagram username",
    htmlBody: `<p>Hi <strong>{customer_name}</strong>,</p>
<p>We tried to deliver to <strong>@{instagram}</strong> but couldn't find that account or it's set to private.</p>
<p>Could you reply with the correct username, and make sure your account is public so we can deliver?</p>
<p>Order ID: <code>{order_id}</code></p>`,
  },
  {
    id: "cart_recovery",
    icon: "🔁",
    label: "Cart recovery",
    subject: "You were so close, @{instagram} 👀",
    htmlBody: `<p>Hey <strong>@{instagram}</strong>!</p>
<p>You started your InstaPop order but didn't complete the payment — no worries, it happens. Your spot for <strong>{quantity} followers</strong> is still available.</p>
<p>Just click below to pick your plan and finish in under a minute:</p>
<p style="text-align:center;margin:28px 0;">
  <a href="https://instapop.net/v1/?utm_source=email&utm_medium=cart_recovery&utm_campaign=abandono#planos-grid" style="background:#ec4899;color:#fff;text-decoration:none;padding:14px 32px;border-radius:50px;font-weight:700;font-size:15px;display:inline-block;">
    Complete my order →
  </a>
</p>
<p>If you have any questions, just reply to this email — we're happy to help.</p>
<p>— The InstaPop Team 🚀</p>`,
  },
  {
    id: "improve_content",
    icon: "📈",
    label: "Improve your content",
    subject: "About your followers — a quick note from InstaPop",
    htmlBody: `<p>Hi <strong>{customer_name}</strong>,</p>
<p>Thank you for choosing InstaPop. We want to share something important that can make a real difference for your account.</p>
<p>The followers delivered to your profile are <strong>real, active Instagram users</strong>. They chose to follow you — and they are present on the platform every day.</p>
<p>That said, like any real person, they will keep following you <strong>as long as your content keeps their attention</strong>. If they stop seeing interesting posts, some may naturally unfollow over time — and that's simply human behaviour we can't control on their behalf.</p>
<p>The good news? There are proven ways to keep them engaged and retain your audience:</p>
<ul>
  <li><strong>Post consistently</strong> — aim for at least 3–5 posts per week so you stay visible in their feed.</li>
  <li><strong>Use Reels</strong> — short video content gets dramatically higher reach on Instagram right now.</li>
  <li><strong>Write engaging captions</strong> — ask questions, share your opinion, invite comments.</li>
  <li><strong>Use relevant hashtags</strong> — 5 to 10 well-chosen hashtags help new people discover you.</li>
  <li><strong>Interact with your audience</strong> — reply to comments and DMs; followers stay when they feel a connection.</li>
  <li><strong>Keep your profile public</strong> — a private account limits organic growth and may cause followers to leave.</li>
</ul>
<p>Investing a little time in your content makes a huge difference. Accounts that post quality content consistently retain far more followers long-term.</p>
<p>If you have any questions, just reply to this email — we're always happy to help.</p>
<p>— The InstaPop Team 🚀</p>`,
  },
  {
    id: "instagram_drop_policy",
    icon: "⚠️",
    label: "Instagram drop policy",
    subject: "About losing followers — important information",
    htmlBody: `<p>Hi <strong>{customer_name}</strong>,</p>
<p>We're reaching out because you may have noticed a reduction in your follower count after your InstaPop order.</p>
<p>We want to be fully transparent with you about what's happening.</p>
<p><strong>Instagram actively monitors follower growth</strong> across all accounts — and in many cases, their systems automatically remove or shadow-filter a portion of recently added followers, even when those followers are completely real. This is an industry-wide issue that affects accounts regardless of how followers were acquired, including through organic promotion campaigns.</p>
<p>Based on current platform behaviour, Instagram may reduce <strong>up to 20–30% of newly added followers</strong> within days or weeks of delivery. This is not specific to InstaPop — it is a known side-effect of Instagram's anti-spam algorithms, which cannot always distinguish between genuine growth and unwanted activity.</p>
<p>As outlined in our <strong>Terms of Service</strong>, InstaPop discloses that a partial drop in follower count may occur after delivery due to platform-side filtering. This is beyond our control and is not considered a service failure.</p>
<p>We understand this can be frustrating, and we appreciate your understanding. If you have further questions about your order or our policy, please reply to this email and we'll be happy to assist.</p>
<p>We recommend upgrading to a plan with more followers — larger packages are more resistant to platform filtering, so you keep more of what you pay for.</p>
<p><strong>Use code <span style="background:#1a0a2e;color:#e879f9;padding:4px 10px;border-radius:6px;font-family:monospace;font-size:1.05em;letter-spacing:1px;">INSTAPOP50</span> at checkout for 50% OFF your next order.</strong></p>
<p>— The InstaPop Team</p>`,
  },
  {
    id: "auto_needs_post_link",
    icon: "🔗",
    label: "Need post link",
    subject: "🎉 Payment received — we just need the link to your post!",
    htmlBody: `<p>Hi <strong>{customer_name}</strong>,</p>
<p>We've received your payment — thank you! 🎉</p>
<ul>
  <li><strong>Plan:</strong> {plan_name}</li>
  <li><strong>Quantity:</strong> {quantity}</li>
</ul>
<p>To complete your order we need the <strong>direct link to the Instagram post</strong> you'd like us to boost. Without it, we can't start delivery.</p>
<p><strong>Please reply to this email with the full post URL</strong>, for example:<br>
  <code style="background:#f3f4f6;padding:2px 6px;border-radius:4px;font-size:13px;">https://www.instagram.com/p/XXXXXXXXXXX/</code>
</p>
<p style="font-size:14px;color:#6b7280;">Make sure the post is on a <strong>public</strong> account so we can deliver without issues.</p>
<p style="font-size:13px;color:#6b7280;">Order reference: <code>{order_id}</code></p>`,
  },
  {
    id: "custom",
    icon: "📝",
    label: "Custom (blank)",
    subject: "",
    htmlBody: "<p></p>",
  },
];

export interface OrderVars {
  id: string;
  customerName: string;
  instagramUsername: string;
  quantity: number;
  planName: string;
}

// Replace `{var}` placeholders with order-specific values.
// Used for both subject and HTML body.
//
// IMPORTANT: customer-controlled fields (name, instagram handle, plan name)
// are HTML-escaped before substitution because the substituted output is
// rendered via dangerouslySetInnerHTML in the admin preview/viewer AND sent
// out as HTML email. A customer named `<script>alert(1)</script>` would
// otherwise XSS the admin browser when the modal opens.
//
// `escape` defaults to true (HTML body usage). Pass false ONLY for the
// subject line, which is plain text and never HTML-rendered.
export function substituteVariables(
  template: string,
  order: OrderVars,
  options: { escape?: boolean } = {},
): string {
  const escape = options.escape !== false;
  const safe = (v: string) => (escape ? escapeHtml(v) : v);

  const slug = inferSlug(order.quantity);
  const map: Record<string, string> = {
    customer_name: safe(order.customerName || ""),
    instagram: safe(order.instagramUsername.replace(/^@+/, "")),
    quantity: order.quantity.toLocaleString("en-US"), // already safe (digits + comma)
    plan_name: safe(order.planName || ""),
    order_id: safe(order.id || ""),
    order_slug: safe(slug),
  };
  return template.replace(/\{(\w+)\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(map, key) ? map[key] : match,
  );
}

function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function inferSlug(quantity: number): string {
  if (quantity >= 1000) {
    const k = Math.round(quantity / 1000);
    return `${k}k`;
  }
  return String(quantity);
}
