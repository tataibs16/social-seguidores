import { createHmac, timingSafeEqual } from "node:crypto";

const PREFIX = "pp1";

function signingSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is required for checkout references");
  return secret;
}

export function signCheckoutReference(orderId: string): string {
  const encoded = Buffer.from(orderId, "utf8").toString("base64url");
  const message = `${PREFIX}.${encoded}`;
  const signature = createHmac("sha256", signingSecret()).update(message).digest("base64url");
  return `${message}.${signature}`;
}

export function checkoutUrlWithReference(checkoutUrl: string, orderId: string, source?: string): string {
  const url = new URL(checkoutUrl);
  const originalSource = source ?? url.searchParams.get("src") ?? "";
  // Perfect Pay documents src as webhook metadata. Put the signed reference
  // first; keep the funnel/campaign label after it for attribution.
  const attribution = originalSource.split("|").map((part) => part.trim())
    .filter((part) => part && !part.startsWith(`${PREFIX}.`)).join("|");
  url.searchParams.set("src", [signCheckoutReference(orderId), attribution].filter(Boolean).join("|"));
  // Keep the old parameter for checkouts that echo it back, but never rely on it.
  url.searchParams.set("external_reference", orderId);
  return url.toString();
}

export type ParsedCheckoutReference =
  | { kind: "missing" }
  | { kind: "invalid" }
  | { kind: "valid"; orderId: string };

export function parseCheckoutReference(src: unknown): ParsedCheckoutReference {
  if (typeof src !== "string") return { kind: "missing" };
  const tokens = src.split("|").map((part) => part.trim())
    .filter((part) => part === PREFIX || part.startsWith(`${PREFIX}.`));
  if (tokens.length === 0) return { kind: "missing" };
  if (tokens.length !== 1) return { kind: "invalid" };
  const parts = tokens[0].split(".");
  if (parts.length !== 3 || parts[0] !== PREFIX || !/^[A-Za-z0-9_-]+$/.test(parts[1])) {
    return { kind: "invalid" };
  }
  const orderId = Buffer.from(parts[1], "base64url").toString("utf8");
  if (!/^[A-Za-z0-9_-]{6,100}$/.test(orderId) ||
      Buffer.from(orderId, "utf8").toString("base64url") !== parts[1]) {
    return { kind: "invalid" };
  }
  const received = Buffer.from(parts[2], "base64url");
  const expected = createHmac("sha256", signingSecret())
    .update(`${PREFIX}.${parts[1]}`).digest();
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return { kind: "invalid" };
  }
  return { kind: "valid", orderId };
}