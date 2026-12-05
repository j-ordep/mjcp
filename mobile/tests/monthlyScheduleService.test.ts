import test from "node:test";
import assert from "node:assert/strict";
import { loadServiceModule } from "./serviceTestHelpers";
type Service = typeof import("../src/services/monthlyScheduleService");

test("monthly writes use the transactional RPC contract and preserve civil dates", async () => {
  const calls: unknown[][] = [];
  const service = loadServiceModule<Service>("../src/services/monthlyScheduleService", {
    rpc: async (...args: unknown[]) => { calls.push(args); return { data: { id: "plan-example" }, error: null }; },
  });
  const occurrence = { date: "2099-03-01", time: "19:30", title: null, notes: null, assignments: [{ user_id: "user-example", position_id: "position-example" }] };
  await service.saveMonthlyDraft({ planId: null, ministryId: "ministry-example", referenceMonth: "2099-03-01", occurrences: [occurrence] });
  assert.deepEqual(calls[0], ["monthly_schedule_save_draft", { p_plan_id: null, p_ministry_id: "ministry-example", p_reference_month: "2099-03-01", p_occurrences: [occurrence], p_expected_revision: null }]);
  await service.participateMonthly("assignment-example", "request_swap", "Motivo");
  assert.deepEqual(calls[1], ["monthly_schedule_participate", { p_assignment_id: "assignment-example", p_action: "request_swap", p_reason: "Motivo" }]);
});

test("monthly service exposes business conflicts but hides database diagnostics and missing results", async () => {
  let response: any = { data: null, error: { code: "P0001", message: "Conflito diário." } };
  const service = loadServiceModule<Service>("../src/services/monthlyScheduleService", { rpc: async () => response });
  assert.equal((await service.publishMonthlyPlan("example", "revision")).error, "Conflito diário.");
  response = { data: null, error: { code: "42501", message: "SQL private table internals" } };
  assert.ok(!(await service.publishMonthlyPlan("example", "revision")).error?.includes("internals"));
  response = { data: null, error: null };
  assert.ok((await service.publishMonthlyPlan("example", "revision")).error);
});
