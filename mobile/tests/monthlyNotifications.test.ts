import test from "node:test";
import assert from "node:assert/strict";
import { getNotificationNavigationTarget } from "../src/types/notifications";
test("monthly notifications navigate without depending on removed events", () => {
  assert.deepEqual(getNotificationNavigationTarget({ type: "schedule", data: { plan_id: "plan-example", occurrence_id: "occurrence-example" } }),
    { screen: "MonthlyPlan", params: { planId: "plan-example" } });
  assert.deepEqual(getNotificationNavigationTarget({ type: "swap_request", data: { plan_id: "plan-example" } }), { screen: "MonthlySwaps" });
});
