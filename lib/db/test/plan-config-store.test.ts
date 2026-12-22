import assert from "node:assert/strict";
import test from "node:test";
import {
  PLAN_CONFIG_DEFAULTS,
  validatePlanConfig,
  type FrontType,
} from "../src/plan-config-store";

const fronts: FrontType[] = ["normal", "niche", "likes", "views", "upsell02"];

function editableCopy(frontType: FrontType) {
  return structuredClone(PLAN_CONFIG_DEFAULTS[frontType]);
}

test("every offer front accepts its canonical plan configuration", () => {
  for (const frontType of fronts) {
    const result = validatePlanConfig(frontType, editableCopy(frontType));
    assert.equal(result.ok, true, `${frontType} should be accepted`);
    if (result.ok) {
      assert.deepEqual(
        result.plans.map((plan) => plan.slug),
        PLAN_CONFIG_DEFAULTS[frontType].map((plan) => plan.slug),
      );
    }
  }
});

test("offer configuration cannot replace a fulfillment slug", () => {
  const plans = editableCopy("normal");
  plans[0].slug = "customer-editable-slug";
  const result = validatePlanConfig("normal", plans);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /stable system identifier/i);
});

test("offer configuration rejects duplicate, insecure, or malformed checkout values", () => {
  const duplicate = editableCopy("likes");
  duplicate[1].checkoutLink = duplicate[0].checkoutLink;
  assert.equal(validatePlanConfig("likes", duplicate).ok, false);

  const insecure = editableCopy("views");
  insecure[0].checkoutLink = "http://checkout.example.test/unsafe";
  assert.equal(validatePlanConfig("views", insecure).ok, false);

  const invalidDelivery = editableCopy("upsell02");
  invalidDelivery[0].peakerrDelivery = 0;
  assert.equal(validatePlanConfig("upsell02", invalidDelivery).ok, false);
});