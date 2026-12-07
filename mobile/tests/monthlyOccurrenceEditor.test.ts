import test from "node:test";
import assert from "node:assert/strict";
import { mountScreen, textContent } from "./screenTestHelpers";

const plan = {
  reference_month: "2099-03-01",
  members: [
    { user_id: "ana", full_name: "Ana Exemplo", position_ids: ["voice"] },
    {
      user_id: "jose",
      full_name: "José Exemplo",
      position_ids: ["voice", "guitar"],
    },
    { user_id: "busy", full_name: "Com conflito", position_ids: ["voice"] },
    { user_id: "no-role", full_name: "Sem função", position_ids: [] },
  ],
  positions: [
    { id: "voice", name: "Voz" },
    { id: "guitar", name: "Violão" },
  ],
  warnings: [
    {
      user_id: "busy",
      date: "2099-03-02",
      kind: "conflict",
      message: "Já escalado em outro ministério.",
    },
  ],
};

test("member search ignores accents and offers only eligible functions without duplicating people", async () => {
  const value = {
    date: "2099-03-02",
    time: null,
    title: null,
    notes: null,
    assignments: [{ user_id: "ana", position_id: "voice" }],
  };
  const changes: any[] = [];
  const screen = mountScreen(
    "src/components/schedule/MonthlyOccurrenceEditor.tsx",
    {},
    {},
    {
      value,
      plan,
      disabled: false,
      onChange: (next: any) => {
        changes.push(next);
      },
    },
  );
  await screen.flush();
  screen
    .findAll("DefaultButton")
    .find((node) => textContent(node) === "Adicionar integrante")!
    .props.onPress();
  await screen.flush();
  const labels = () =>
    screen.findAll("Pressable").map((node) => node.props.accessibilityLabel);
  assert.equal(labels().includes("Selecionar Ana Exemplo"), false);
  assert.equal(labels().includes("Selecionar Com conflito"), false);
  assert.equal(labels().includes("Selecionar Sem função"), false);
  screen
    .findAll("TextInput")
    .find((node) => node.props.accessibilityLabel === "Buscar integrante")!
    .props.onChangeText("jose");
  await screen.flush();
  screen
    .findAll("Pressable")
    .find(
      (node) => node.props.accessibilityLabel === "Selecionar José Exemplo",
    )!
    .props.onPress();
  await screen.flush();
  assert.equal(changes.length, 0);
  screen
    .findAll("DefaultButton")
    .find((node) => textContent(node) === "Violão")!
    .props.onPress();
  await screen.flush();
  assert.equal(changes[0].assignments.length, 2);
  assert.equal(changes[0].assignments[1].user_id, "jose");
  assert.equal(changes[0].assignments[1].position_id, "guitar");
  screen.cleanup();
});

test("one enabled function is selected with the member; disabled picker cannot change the team", async () => {
  let changes = 0;
  let value: any;
  const props = {
    value: {
      date: "2099-03-02",
      time: null,
      title: null,
      notes: null,
      assignments: [],
    },
    plan,
    disabled: false,
    onChange: (next: any) => {
      changes++;
      value = next;
    },
  };
  const screen = mountScreen(
    "src/components/schedule/MonthlyOccurrenceEditor.tsx",
    {},
    {},
    props,
  );
  await screen.flush();
  screen
    .findAll("DefaultButton")
    .find((node) => textContent(node) === "Adicionar integrante")!
    .props.onPress();
  await screen.flush();
  screen
    .findAll("Pressable")
    .find((node) => node.props.accessibilityLabel === "Selecionar Ana Exemplo")!
    .props.onPress();
  await screen.flush();
  assert.equal(value.assignments[0].position_id, "voice");
  props.disabled = true;
  screen.rerender();
  await screen.flush();
  screen
    .findAll("Pressable")
    .find((node) => node.props.accessibilityLabel === "Selecionar Ana Exemplo")!
    .props.onPress();
  assert.equal(changes, 1);
  screen.cleanup();
});
