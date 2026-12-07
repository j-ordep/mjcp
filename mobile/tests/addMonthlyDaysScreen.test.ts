import test from "node:test";
import assert from "node:assert/strict";
import { deferred, mountScreen, textContent } from "./screenTestHelpers";

const plan = {
  id: "plan-example",
  ministry_id: "ministry-example",
  ministry_name: "Louvor exemplo",
  reference_month: "2099-03-01",
  status: "published",
  can_manage: true,
  revision: "revision-1",
  warnings: [],
  members: [
    { user_id: "person-a", full_name: "Ana Exemplo", position_ids: ["voice"] },
  ],
  positions: [{ id: "voice", name: "Voz" }],
  occurrences: [
    {
      id: "existing",
      date: "2099-03-02",
      time: "19:00",
      title: "Domingo existente",
      notes: null,
      assignments: [],
    },
  ],
};
function setup(overrides: Record<string, unknown> = {}) {
  const auth = {
    sessionRevision: 1,
    session: { user: { id: "leader-example" } },
  };
  const screen = mountScreen(
    "src/screens/app/AddMonthlyDaysScreen.tsx",
    {
      useAuthStore: {
        useAuthStore: Object.assign(() => auth, { getState: () => auth }),
      },
      monthlyScheduleService: {
        getMonthlyPlan: async () => ({
          data: structuredClone(plan),
          error: null,
        }),
        ...overrides,
      },
    },
    { planId: plan.id, dates: ["2099-03-09", "2099-03-16"] },
  );
  return { screen, auth };
}
const button = (screen: ReturnType<typeof mountScreen>, label: string) =>
  screen.findAll("DefaultButton").find((node) => textContent(node) === label)!;
const editor = (screen: ReturnType<typeof mountScreen>) =>
  screen.findAll("MonthlyOccurrenceEditor")[0].props;
async function openConfirmation(screen: ReturnType<typeof mountScreen>) {
  button(screen, "Revisar novos dias").props.onPress();
  await screen.flush();
  button(screen, "Publicar 2 novos dias").props.onPress();
  await screen.flush();
}

test("preparation copies only new teams and publishes once with the loaded revision", async () => {
  const write = deferred<any>();
  const calls: any[] = [],
    destinations: any[] = [];
  const { screen } = setup({
    addMonthlyOccurrences: async (...args: any[]) => {
      calls.push(args);
      return write.promise;
    },
  });
  screen.navigation.popTo = (...args: any[]) => {
    destinations.push(args);
  };
  await screen.flush();
  editor(screen).onChange({
    ...editor(screen).value,
    assignments: [{ user_id: "person-a", position_id: "voice" }],
  });
  await screen.flush();
  button(screen, "Usar esta equipe nos outros dias novos").props.onPress();
  await screen.flush();
  button(screen, "Usar nos novos dias").props.onPress();
  await screen.flush();
  await openConfirmation(screen);
  const confirm = button(screen, "Adicionar e avisar equipe").props.onPress;
  confirm();
  confirm();
  await screen.flush();
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], plan.id);
  assert.equal(calls[0][2], "revision-1");
  assert.deepEqual(
    Array.from(calls[0][1], (day: any) => day.date),
    ["2099-03-09", "2099-03-16"],
  );
  assert.equal(calls[0][1][1].assignments[0].user_id, "person-a");
  write.resolve({ data: { ...plan, revision: "revision-2" }, error: null });
  await screen.flush();
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(
    JSON.stringify(destinations),
    JSON.stringify([["MonthlyOverview", { planId: plan.id }]]),
  );
  screen.cleanup();
});

test("editing invalidates a captured publication confirmation", async () => {
  let writes = 0;
  const { screen } = setup({
    addMonthlyOccurrences: async () => {
      writes++;
      return { data: plan, error: null };
    },
  });
  await screen.flush();
  const change = editor(screen).onChange,
    value = editor(screen).value;
  await openConfirmation(screen);
  const confirm = button(screen, "Adicionar e avisar equipe").props.onPress;
  change({ ...value, title: "Alteração depois da revisão" });
  confirm();
  await screen.flush();
  assert.equal(writes, 0);
  screen.cleanup();
});

test("failed response preserves teams and checks the month before offering another write", async () => {
  let reads = 0,
    writes = 0;
  const { screen } = setup({
    getMonthlyPlan: async () => ({
      data:
        ++reads === 1
          ? plan
          : {
              ...plan,
              revision: "revision-2",
              occurrences: [
                ...plan.occurrences,
                ...["2099-03-09", "2099-03-16"].map((date) => ({
                  id: date,
                  date,
                  assignments: [],
                })),
              ],
            },
      error: null,
    }),
    addMonthlyOccurrences: async () => {
      writes++;
      return { data: null, error: "Resposta perdida." };
    },
  });
  await screen.flush();
  editor(screen).onChange({
    ...editor(screen).value,
    title: "Preservar equipe local",
  });
  await screen.flush();
  await openConfirmation(screen);
  button(screen, "Adicionar e avisar equipe").props.onPress();
  await screen.flush();
  assert.equal(writes, 1);
  assert.ok(button(screen, "Atualizar dados da escala"));
  assert.equal(button(screen, "Publicar 2 novos dias"), undefined);
  screen.findAll("ScheduleWizardHeader")[0].props.onBack();
  await screen.flush();
  assert.equal(editor(screen).value.title, "Preservar equipe local");
  button(screen, "Atualizar dados da escala").props.onPress();
  await screen.flush();
  assert.ok(button(screen, "Ver escala do mês"));
  assert.equal(button(screen, "Revisar novos dias"), undefined);
  assert.equal(writes, 1);
  screen.cleanup();
});

test("returning to date selection preserves remaining teams and rejects existing days", async () => {
  const { screen } = setup();
  await screen.flush();
  editor(screen).onChange({
    ...editor(screen).value,
    title: "Equipe que fica",
  });
  await screen.flush();
  screen.findAll("ScheduleWizardHeader")[0].props.onBack();
  await screen.flush();
  const picker = screen.findAll("ScheduleDatePicker")[0].props;
  assert.deepEqual(Array.from(picker.existingDates), ["2099-03-02"]);
  picker.onDatesChange(["2099-03-02", "2099-03-09", "2099-03-23"]);
  await screen.flush();
  button(screen, "Montar equipes").props.onPress();
  await screen.flush();
  assert.equal(editor(screen).value.title, "Equipe que fica");
  assert.equal(
    screen
      .findAll("Pressable")
      .filter((node) => node.props.accessibilityLabel?.startsWith("Montar "))
      .length,
    2,
  );
  screen.cleanup();
});

test("partial duplicates ask before leaving and keep the teams of days still missing", async () => {
  let reads = 0,
    pops = 0;
  const { screen } = setup({
    getMonthlyPlan: async () => ({
      data:
        ++reads === 1
          ? plan
          : {
              ...plan,
              revision: "revision-2",
              occurrences: [
                ...plan.occurrences,
                { id: "already-added", date: "2099-03-09", assignments: [] },
              ],
            },
      error: null,
    }),
    addMonthlyOccurrences: async () => ({
      data: null,
      error: "Escala alterada.",
    }),
  });
  screen.navigation.popTo = () => {
    pops++;
  };
  await screen.flush();
  screen
    .findAll("Pressable")
    .find((node) => node.props.accessibilityLabel?.includes("16 de março"))!
    .props.onPress();
  await screen.flush();
  editor(screen).onChange({
    ...editor(screen).value,
    title: "Equipe do dia que falta",
  });
  await screen.flush();
  await openConfirmation(screen);
  button(screen, "Adicionar e avisar equipe").props.onPress();
  await screen.flush();
  button(screen, "Atualizar dados da escala").props.onPress();
  await screen.flush();
  button(screen, "Ver escala do mês").props.onPress();
  await screen.flush();
  assert.equal(pops, 0);
  assert.equal(screen.findAll("Modal")[0].props.visible, true);
  button(screen, "Continuar preparando").props.onPress();
  await screen.flush();
  assert.equal(screen.preventRemove.enabled, true);
  button(screen, "Revisar apenas os dias que faltam").props.onPress();
  await screen.flush();
  assert.equal(editor(screen).value.date, "2099-03-16");
  assert.equal(editor(screen).value.title, "Equipe do dia que falta");
  screen.cleanup();
});

test("a background success resumes once, while another account cannot receive the old result", async () => {
  const write = deferred<any>();
  let writes = 0,
    destinations = 0;
  const { screen } = setup({
    addMonthlyOccurrences: async () => {
      writes++;
      return write.promise;
    },
  });
  screen.navigation.popTo = () => {
    destinations++;
  };
  await screen.flush();
  await openConfirmation(screen);
  button(screen, "Adicionar e avisar equipe").props.onPress();
  await screen.flush();
  screen.focus(false);
  await screen.flush();
  write.resolve({ data: plan, error: null });
  await screen.flush();
  assert.equal(destinations, 0);
  screen.focus(true);
  await screen.flush();
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(destinations, 1);
  assert.equal(writes, 1);
  screen.cleanup();
  const pending = deferred<any>();
  const other = setup({ getMonthlyPlan: () => pending.promise });
  await other.screen.flush();
  other.auth.sessionRevision++;
  other.auth.session.user.id = "new-account";
  pending.resolve({ data: plan, error: null });
  await other.screen.flush();
  assert.equal(other.screen.findAll("MonthlyOccurrenceEditor").length, 0);
  other.screen.cleanup();
});
