import assert from "node:assert/strict";
import { test } from "node:test";
import {
  checkoutUrlWithReference,
  parseCheckoutReference,
  signCheckoutReference,
} from "./checkout-reference";

// These tests run with SESSION_SECRET set to a disposable fixture value.
test("checkout places signed order reference before the funnel source", () => {
  const url = new URL(checkoutUrlWithReference("https://go.centerpag.com/example", "order_123", "funilv1"));
  const src = url.searchParams.get("src");
  assert.ok(src?.startsWith("pp1."));
  assert.equal(src?.split("|")[1], "funilv1");
  assert.equal(url.searchParams.get("external_reference"), "order_123");
  assert.deepEqual(parseCheckoutReference(src), { kind: "valid", orderId: "order_123" });
});

test("recognizes a valid signed reference in any position", () => {
  const signed = signCheckoutReference("order_456");
  assert.deepEqual(parseCheckoutReference(`funilv1|${signed}`), { kind: "valid", orderId: "order_456" });
  assert.deepEqual(parseCheckoutReference(`campaign|${signed}|funilv1`), { kind: "valid", orderId: "order_456" });
  assert.deepEqual(parseCheckoutReference("funilv1"), { kind: "missing" });
  assert.deepEqual(parseCheckoutReference("pp1campaign|funilv1"), { kind: "missing" });
});

test("rejects tampered, malformed and conflicting references", () => {
  const signed = signCheckoutReference("order_123");
  const parts = signed.split(".");
  const otherId = Buffer.from("order_456").toString("base64url");
  assert.deepEqual(parseCheckoutReference(`pp1.${otherId}.${parts[2]}`), { kind: "invalid" });
  assert.deepEqual(parseCheckoutReference(`${parts[0]}.${parts[1]}.${"A".repeat(43)}`), { kind: "invalid" });
  assert.deepEqual(parseCheckoutReference("pp1.not-valid"), { kind: "invalid" });
  assert.deepEqual(parseCheckoutReference(`${signed}|${signCheckoutReference("order_456")}`), { kind: "invalid" });
});