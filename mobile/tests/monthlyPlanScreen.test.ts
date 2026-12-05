import test from "node:test";
import assert from "node:assert/strict";
import { mountScreen, textContent, deferred } from "./screenTestHelpers";
const plan = { id: "plan-example", ministry_id: "ministry-example", ministry_name: "Ministério exemplo",
  reference_month: "2099-03-01", status: "draft", can_manage: true, warnings: [], members: [], positions: [],
  occurrences: [{ id: "occurrence-example", date: "2099-03-02", time: null, title: null, notes: null, assignments: [] }] };
const auth = { sessionRevision: 1, session: { user: { id: "user-example" } } };
const authMock = { useAuthStore: Object.assign(() => auth, { getState: () => auth }) };

test("editing after opening publication confirmation blocks the pending publication callback", async () => {
  let publishes = 0;
  const screen = mountScreen("src/screens/app/MonthlyPlanScreen.tsx", {
    useAuthStore: authMock, monthlyScheduleService: { getMonthlyPlan: async () => ({ data: plan, error: null }),
      publishMonthlyPlan: async () => { publishes++; return { data: plan, error: null }; } },
  }, { planId: plan.id });
  await screen.flush();
  const button = (label: string) => screen.findAll("DefaultButton").find((item) => textContent(item) === label);
  button("Publicar mês").props.onPress(); await screen.flush();
  screen.findAll("MonthlyOccurrenceEditor")[0].props.onChange({ date: "2099-03-02", title: "Alterado", time: null, notes: null, assignments: [] });
  await screen.flush();
  assert.equal(button("Confirmar publicação").props.disabled, true);
  button("Confirmar publicação").props.onPress(); await screen.flush();
  assert.equal(publishes, 0);
  screen.cleanup();
});

test("expired occurrences can be removed from a private draft", async () => {
  const screen = mountScreen("src/screens/app/MonthlyPlanScreen.tsx", {
    useAuthStore: authMock, monthlyScheduleService: { getMonthlyPlan: async () => ({ data: {
      ...plan, occurrences: [{ ...plan.occurrences[0], date: "2000-03-02" }],
    }, error: null }) },
  }, { planId: plan.id });
  await screen.flush();
  const remove = screen.findAll("DefaultButton").find((item) => textContent(item) === "Remover ocorrência do rascunho");
  assert.ok(remove); remove.props.onPress(); await screen.flush();
  assert.equal(screen.preventRemove.enabled, true);
  screen.cleanup();
});

test("draft save failure retains edits and prevents publication of unsaved changes", async () => {
  const screen = mountScreen("src/screens/app/MonthlyPlanScreen.tsx", {
    useAuthStore: authMock,
    monthlyScheduleService: { getMonthlyPlan: async () => ({ data: plan, error: null }),
      saveMonthlyDraft: async () => ({ data: null, error: "Falha ao salvar." }) },
  }, { planId: plan.id });
  await screen.flush();
  screen.findAll("MonthlyOccurrenceEditor")[0].props.onChange({ date: "2099-03-02", title: "Novo", time: null, notes: null, assignments: [] });
  await screen.flush();
  const button = (label: string) => screen.findAll("DefaultButton").find((item) => textContent(item).includes(label));
  assert.equal(button("Publicar mês").props.disabled, true);
  button("Salvar rascunho").props.onPress(); await screen.flush();
  assert.equal(screen.findAll("MonthlyOccurrenceEditor")[0].props.value.title, "Novo");
  assert.ok(screen.findAll("Text").some((item) => textContent(item).includes("Falha ao salvar")));
  screen.cleanup();
});

test("loading a plan after losing focus cannot update the new visit", async () => {
  const pending = deferred<any>(); let reads = 0;
  const screen = mountScreen("src/screens/app/MonthlyPlanScreen.tsx", {
    useAuthStore: authMock, monthlyScheduleService: {
      getMonthlyPlan: () => ++reads === 1 ? pending.promise : Promise.resolve({ data: { ...plan, ministry_name: "Atual" }, error: null }),
    },
  }, { planId: plan.id });
  await screen.flush(); screen.focus(false); await screen.flush(); screen.focus(true); await screen.flush();
  pending.resolve({ data: plan, error: null }); await screen.flush();
  assert.ok(screen.findAll("Text").some((item) => textContent(item).includes("Atual")));
  screen.cleanup();
});
