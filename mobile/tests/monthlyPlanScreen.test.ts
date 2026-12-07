import test from "node:test";
import assert from "node:assert/strict";
import { mountScreen, textContent, deferred } from "./screenTestHelpers";

const basePlan = {
  id: "plan-example",
  ministry_id: "ministry-example",
  ministry_name: "Ministério exemplo",
  revision: "revision-1",
  reference_month: "2099-03-01",
  status: "draft",
  can_manage: true,
  warnings: [],
  members: [
    { user_id: "person-a", full_name: "Ana Exemplo", position_ids: ["voice"] },
    {
      user_id: "person-b",
      full_name: "Beto Exemplo",
      position_ids: ["guitar"],
    },
  ],
  positions: [
    { id: "voice", name: "Voz" },
    { id: "guitar", name: "Violão" },
  ],
  occurrences: [
    {
      id: "day-1",
      date: "2099-03-02",
      time: null,
      title: null,
      notes: null,
      assignments: [],
    },
    {
      id: "day-2",
      date: "2099-03-09",
      time: null,
      title: null,
      notes: null,
      assignments: [],
    },
  ],
};
function setup(
  overrides: Record<string, any> = {},
  initialPlan: any = basePlan,
  route: Record<string, unknown> = {},
) {
  const auth = {
    sessionRevision: 1,
    session: { user: { id: "user-example" } },
  };
  const plan = structuredClone(initialPlan);
  const screen = mountScreen(
    "src/screens/app/MonthlyPlanScreen.tsx",
    {
      useAuthStore: {
        useAuthStore: Object.assign(() => auth, { getState: () => auth }),
      },
      monthlyScheduleService: {
        getMonthlyPlan: async () => ({ data: plan, error: null }),
        ...overrides,
      },
    },
    { planId: plan.id, ...route },
  );
  return { screen, auth };
}
const button = (screen: ReturnType<typeof mountScreen>, label: string) =>
  screen.findAll("DefaultButton").find((item) => textContent(item) === label)!;
const editor = (screen: ReturnType<typeof mountScreen>) =>
  screen.findAll("MonthlyOccurrenceEditor")[0].props;

test("draft wizard edits one day at a time and switches without losing local edits", async () => {
  const { screen } = setup();
  await screen.flush();
  assert.equal(button(screen, "Recarregar escala"), undefined);
  assert.equal(button(screen, "Atualizar dados"), undefined);
  assert.equal(screen.findAll("MonthlyOccurrenceEditor").length, 1);
  editor(screen).onChange({ ...editor(screen).value, title: "Ensaio" });
  await screen.flush();
  button(screen, "Próximo dia").props.onPress();
  await screen.flush();
  assert.equal(editor(screen).value.date, "2099-03-09");
  screen
    .findAll("Pressable")
    .find((item) => item.props.accessibilityLabel?.includes("2 de março"))!
    .props.onPress();
  await screen.flush();
  assert.equal(editor(screen).value.title, "Ensaio");
  assert.equal(screen.preventRemove.enabled, true);
  assert.equal(button(screen, "Descartar alterações e recarregar"), undefined);
  assert.equal(button(screen, "Atualizar dados"), undefined);
  screen.cleanup();
});
test("review saves dirty draft before allowing publication, preserving data on save failure", async () => {
  let publishes = 0;
  const { screen } = setup({
    saveMonthlyDraft: async () => ({ data: null, error: "Falha ao salvar." }),
    publishMonthlyPlan: async () => {
      publishes++;
      return { data: basePlan, error: null };
    },
  });
  await screen.flush();
  editor(screen).onChange({ ...editor(screen).value, title: "Novo" });
  await screen.flush();
  button(screen, "Ir para revisão").props.onPress();
  await screen.flush();
  assert.equal(editor(screen).value.title, "Novo");
  assert.equal(button(screen, "Publicar escala"), undefined);
  assert.equal(publishes, 0);
  assert.ok(
    screen
      .findAll("Text")
      .some((item) => textContent(item).includes("Falha ao salvar")),
  );
  screen.cleanup();
});
test("a successful write with failed refresh offers recovery without repeating the write", async () => {
  let reads = 0;
  let writes = 0;
  const saved = {
    ...basePlan,
    revision: "revision-2",
    occurrences: basePlan.occurrences.map((day, index) => ({
      ...day,
      title: index === 0 ? "Ensaio salvo" : null,
    })),
  };
  const { screen } = setup({
    getMonthlyPlan: async () => {
      reads++;
      return reads === 2
        ? { data: null, error: "Sem conexão." }
        : { data: reads === 1 ? basePlan : saved, error: null };
    },
    saveMonthlyDraft: async () => {
      writes++;
      return { data: { id: basePlan.id }, error: null };
    },
  });
  await screen.flush();
  editor(screen).onChange({ ...editor(screen).value, title: "Ensaio salvo" });
  await screen.flush();
  button(screen, "Ir para revisão").props.onPress();
  await screen.flush();
  assert.equal(writes, 1);
  assert.equal(reads, 2);
  assert.equal(screen.preventRemove.enabled, false);
  assert.equal(button(screen, "Publicar escala"), undefined);
  assert.ok(
    screen
      .findAll("Text")
      .some((item) => textContent(item).includes("Alteração salva")),
  );
  button(screen, "Atualizar dados").props.onPress();
  await screen.flush();
  assert.equal(writes, 1);
  assert.equal(reads, 3);
  assert.equal(editor(screen).value.title, "Ensaio salvo");
  assert.equal(editor(screen).disabled, false);
  assert.equal(button(screen, "Atualizar dados"), undefined);
  screen.cleanup();
});

test("error recovery asks before discarding unsaved edits and cancellation preserves them", async () => {
  let reads = 0;
  const { screen } = setup({
    getMonthlyPlan: async () => {
      reads++;
      return { data: basePlan, error: null };
    },
    saveMonthlyDraft: async () => ({ data: null, error: "Falha ao salvar." }),
  });
  await screen.flush();
  editor(screen).onChange({ ...editor(screen).value, title: "Não salvo" });
  await screen.flush();
  button(screen, "Ir para revisão").props.onPress();
  await screen.flush();
  button(screen, "Atualizar dados").props.onPress();
  await screen.flush();
  assert.equal(reads, 1);
  assert.equal(editor(screen).value.title, "Não salvo");
  button(screen, "Continuar editando").props.onPress();
  await screen.flush();
  assert.equal(editor(screen).value.title, "Não salvo");
  assert.equal(screen.preventRemove.enabled, true);
  button(screen, "Atualizar dados").props.onPress();
  await screen.flush();
  button(screen, "Descartar alterações").props.onPress();
  await new Promise((resolve) => setTimeout(resolve, 5));
  await screen.flush();
  assert.equal(reads, 2);
  assert.equal(editor(screen).value.title, null);
  assert.equal(screen.preventRemove.enabled, false);
  assert.equal(button(screen, "Atualizar dados"), undefined);
  screen.cleanup();
});

test("editing after publication confirmation invalidates even an already captured callback", async () => {
  let publishes = 0;
  const { screen } = setup({
    publishMonthlyPlan: async () => {
      publishes++;
      return { data: basePlan, error: null };
    },
  });
  await screen.flush();
  const change = editor(screen).onChange;
  button(screen, "Ir para revisão").props.onPress();
  await screen.flush();
  button(screen, "Publicar escala").props.onPress();
  await screen.flush();
  const confirm = button(screen, "Confirmar publicação").props.onPress;
  change({
    date: "2099-03-02",
    title: "Alterado",
    time: null,
    notes: null,
    assignments: [],
  });
  confirm();
  await screen.flush();
  assert.equal(publishes, 0);
  screen.cleanup();
});
test("expired days can be removed from a draft without exposing editable past assignments", async () => {
  const { screen } = setup(
    {},
    {
      ...basePlan,
      occurrences: [{ ...basePlan.occurrences[0], date: "2000-03-02" }],
    },
  );
  await screen.flush();
  assert.equal(screen.findAll("MonthlyOccurrenceEditor").length, 0);
  button(screen, "Remover este dia").props.onPress();
  await screen.flush();
  assert.equal(screen.preventRemove.enabled, true);
  assert.equal(button(screen, "Revisar escala").props.disabled, true);
  screen.cleanup();
});
test("copying a team needs confirmation and keeps independent teams for every day", async () => {
  const { screen } = setup();
  await screen.flush();
  editor(screen).onChange({
    ...editor(screen).value,
    assignments: [{ user_id: "person-a", position_id: "voice" }],
  });
  await screen.flush();
  button(screen, "Copiar equipe para outros dias").props.onPress();
  await screen.flush();
  button(screen, "Copiar para os outros dias").props.onPress();
  await screen.flush();
  button(screen, "Próximo dia").props.onPress();
  await screen.flush();
  assert.equal(editor(screen).value.assignments[0].user_id, "person-a");
  editor(screen).onChange({ ...editor(screen).value, assignments: [] });
  await screen.flush();
  screen
    .findAll("Pressable")
    .find((item) => item.props.accessibilityLabel?.includes("2 de março"))!
    .props.onPress();
  await screen.flush();
  assert.equal(editor(screen).value.assignments.length, 1);
  screen.cleanup();
});
test("date changes add and remove draft days locally before persisting the same plan", async () => {
  let sent: any;
  const { screen } = setup({
    saveMonthlyDraft: async (input: any) => {
      sent = input;
      return { data: { ...basePlan, revision: "revision-2" }, error: null };
    },
  });
  await screen.flush();
  button(screen, "Alterar dias da escala").props.onPress();
  await screen.flush();
  screen
    .findAll("ScheduleDatePicker")[0]
    .props.onDatesChange(["2099-03-09", "2099-03-16"]);
  await screen.flush();
  button(screen, "Montar equipes").props.onPress();
  await screen.flush();
  button(screen, "Ir para revisão").props.onPress();
  await screen.flush();
  assert.equal(sent.planId, basePlan.id);
  assert.equal(sent.revision, "revision-1");
  assert.deepEqual(
    Array.from(sent.occurrences, (item: any) => item.date),
    ["2099-03-09", "2099-03-16"],
  );
  screen.cleanup();
});
test("a published plan opens the requested day in read-only mode until edit is selected", async () => {
  const { screen } = setup(
    {},
    { ...basePlan, status: "published" },
    { occurrenceId: "day-2" },
  );
  await screen.flush();
  assert.equal(screen.findAll("MonthlyOccurrenceEditor").length, 0);
  button(screen, "Editar equipe e detalhes").props.onPress();
  await screen.flush();
  assert.equal(editor(screen).value.date, "2099-03-09");
  assert.equal(editor(screen).allowDateChange, true);
  screen.cleanup();
});
test("publication double tap uses only one write and sends the loaded optimistic revision", async () => {
  const write = deferred<any>();
  let writes = 0;
  let token: unknown;
  const { screen } = setup({
    publishMonthlyPlan: async (_id: string, revision: string) => {
      writes++;
      token = revision;
      return write.promise;
    },
  });
  await screen.flush();
  button(screen, "Ir para revisão").props.onPress();
  await screen.flush();
  button(screen, "Publicar escala").props.onPress();
  await screen.flush();
  const confirm = button(screen, "Confirmar publicação").props.onPress;
  confirm();
  confirm();
  await screen.flush();
  assert.equal(writes, 1);
  assert.equal(token, "revision-1");
  write.resolve({
    data: { ...basePlan, revision: "revision-2", status: "published" },
    error: null,
  });
  await screen.flush();
  assert.ok(button(screen, "Voltar às minhas escalas"));
  screen.cleanup();
});
test("outdated loading response cannot replace the new visit", async () => {
  const pending = deferred<any>();
  let reads = 0;
  const { screen } = setup({
    getMonthlyPlan: () =>
      ++reads === 1
        ? pending.promise
        : Promise.resolve({
            data: { ...basePlan, ministry_name: "Atual" },
            error: null,
          }),
  });
  await screen.flush();
  screen.focus(false);
  await screen.flush();
  screen.focus(true);
  await screen.flush();
  pending.resolve({ data: basePlan, error: null });
  await screen.flush();
  assert.ok(
    screen.findAll("Text").some((item) => textContent(item).includes("Atual")),
  );
  screen.cleanup();
});

test("review keeps server availability and conflict warnings visible for copied days", async () => {
  const { screen } = setup(
    {},
    {
      ...basePlan,
      warnings: [
        {
          date: "2099-03-09",
          user_id: "person-a",
          kind: "blocked",
          message: "Ana: indisponibilidade informada",
        },
        {
          date: "2099-03-09",
          user_id: "person-b",
          kind: "conflict",
          message: "Conflito: Beto já escalado",
        },
      ],
    },
  );
  await screen.flush();
  button(screen, "Ir para revisão").props.onPress();
  await screen.flush();
  assert.ok(
    screen
      .findAll("Text")
      .some((item) => textContent(item).includes("Ana: indisponibilidade")),
  );
  assert.ok(
    screen
      .findAll("Text")
      .some((item) => textContent(item).includes("Conflito: Beto")),
  );
  screen.cleanup();
});

test("touching the current day cannot hide a dirty published editor", async () => {
  const { screen } = setup({}, { ...basePlan, status: "published" });
  await screen.flush();
  button(screen, "Editar equipe e detalhes").props.onPress();
  await screen.flush();
  editor(screen).onChange({
    ...editor(screen).value,
    title: "Título atualizado",
  });
  await screen.flush();
  screen
    .findAll("Pressable")
    .find((item) => item.props.accessibilityLabel?.includes("2 de março"))!
    .props.onPress();
  await screen.flush();
  assert.equal(editor(screen).value.title, "Título atualizado");
  assert.equal(
    button(screen, "Salvar alterações deste dia").props.disabled,
    false,
  );
  screen.cleanup();
});
