import test from "node:test";
import assert from "node:assert/strict";
import type {
  MonthlyOccurrence,
  MonthlyPlan,
} from "../src/services/monthlyScheduleService";
import { deferred, mountScreen, textContent } from "./screenTestHelpers";

const userId = "current-example";
function occurrence(
  id: string,
  date: string,
  assignedUser = userId,
  status = "pending",
): MonthlyOccurrence {
  return {
    id,
    date,
    time: "19:00:00",
    title: "Culto exemplo",
    notes: null,
    assignments: [
      {
        id: `assignment-${id}`,
        user_id: assignedUser,
        position_id: "position-example",
        position_name: "Voz",
        full_name: "Pessoa exemplo",
        status,
        pending_swap_id: null,
        requester_user_id: null,
      },
    ],
  };
}
function plan(overrides: Partial<MonthlyPlan> = {}): MonthlyPlan {
  return {
    id: "plan-example",
    ministry_id: "ministry-example",
    ministry_name: "Louvor exemplo",
    reference_month: "2026-12-01",
    status: "published",
    created_by_user_id: "leader-example",
    published_at: "2026-11-01",
    can_manage: true,
    revision: "1",
    occurrences: [
      occurrence("future-other", "2026-12-20", "other-user"),
      occurrence("past-own", "2026-12-06", userId, "confirmed"),
      occurrence("future-own", "2026-12-13"),
    ],
    members: [],
    positions: [],
    warnings: [],
    ...overrides,
  };
}
function setup(
  read: (
    id: string,
  ) => Promise<{
    data: MonthlyPlan | null;
    error: string | null;
  }> = async () => ({ data: plan(), error: null }),
) {
  const auth: {
    session: { user: { id: string } } | null;
    sessionRevision: number;
  } = { session: { user: { id: userId } }, sessionRevision: 1 };
  const params = { planId: "plan-example" };
  const reads: string[] = [];
  const screen = mountScreen(
    "src/screens/app/MonthlyOverviewScreen.tsx",
    {
      useAuthStore: {
        useAuthStore: Object.assign(() => auth, { getState: () => auth }),
      },
      monthlySchedule: { getChurchDate: () => "2026-12-07" },
      monthlyScheduleService: {
        getMonthlyPlan: (id: string) => {
          reads.push(id);
          return read(id);
        },
      },
    },
    params,
  );
  return { screen, auth, reads, params };
}
type Screen = ReturnType<typeof mountScreen>;
const days = (screen: Screen) =>
  screen
    .findAll("Pressable")
    .filter((node) => node.props.testID?.startsWith("monthly-day-"));
const tab = (screen: Screen, label: string) =>
  screen
    .findAll("Pressable")
    .find((node) => node.props.accessibilityLabel === label)!;
const button = (screen: Screen, label: string) =>
  screen.findAll("DefaultButton").find((node) => textContent(node) === label)!;

test("overview loads the whole month in date order, including history, and opens a selected day", async () => {
  const { screen, reads } = setup();
  assert.equal(screen.findAll("ActivityIndicator").length, 1);
  await screen.flush();
  assert.deepEqual(reads, ["plan-example"]);
  assert.deepEqual(
    days(screen).map((node) => node.props.testID),
    [
      "monthly-day-past-own",
      "monthly-day-future-own",
      "monthly-day-future-other",
    ],
  );
  assert.ok(
    screen
      .findAll("Text")
      .some((node) => textContent(node) === "dezembro de 2026"),
  );
  assert.match(textContent(days(screen)[0]), /Realizado/);
  assert.match(textContent(days(screen)[0]), /Você ·\s+Voz/);
  assert.match(textContent(days(screen)[0]), /Presença confirmada/);
  assert.match(days(screen)[0].props.className, /border-highlight/);
  assert.doesNotMatch(days(screen)[0].props.className, /opacity/);
  const navigations: unknown[][] = [];
  screen.navigation.navigate = (...args: unknown[]) => {
    navigations.push(args);
  };
  days(screen)[0].props.onPress();
  assert.deepEqual(JSON.parse(JSON.stringify(navigations)), [
    ["MonthlyPlan", { planId: "plan-example", occurrenceId: "past-own" }],
  ]);
  screen.cleanup();
});

test("Com você filters active participation and keeps full-month counts", async () => {
  const { screen } = setup(async () => ({
    data: plan({
      occurrences: [
        occurrence("own", "2026-12-13"),
        occurrence("swapped", "2026-12-14", userId, "swapped"),
        occurrence("declined", "2026-12-15", userId, "declined"),
        occurrence("other", "2026-12-20", "other-user"),
      ],
    }),
    error: null,
  }));
  await screen.flush();
  tab(screen, "Com você").props.onPress();
  await screen.flush();
  assert.deepEqual(
    days(screen).map((node) => node.props.testID),
    ["monthly-day-own"],
  );
  assert.equal(tab(screen, "Com você").props.accessibilityState.selected, true);
  assert.ok(
    screen
      .findAll("Text")
      .some((node) => textContent(node) === "4 dias · Você em 1"),
  );
  tab(screen, "Todos os dias").props.onPress();
  await screen.flush();
  assert.equal(days(screen).length, 4);
  screen.cleanup();
});

test("manager can add days without being assigned, with ministry and month preselected", async () => {
  const { screen } = setup(async () => ({
    data: plan({
      occurrences: [occurrence("other", "2026-12-13", "other-user")],
    }),
    error: null,
  }));
  await screen.flush();
  const add = button(screen, "Adicionar dias");
  assert.equal(add.props.variant, "highlight");
  const navigations: unknown[][] = [];
  screen.navigation.navigate = (...args: unknown[]) => {
    navigations.push(args);
  };
  add.props.onPress();
  assert.deepEqual(JSON.parse(JSON.stringify(navigations)), [
    ["CreateSchedule", { ministryId: "ministry-example", month: "2026-12" }],
  ]);
  tab(screen, "Com você").props.onPress();
  await screen.flush();
  assert.equal(days(screen).length, 0);
  assert.ok(
    screen
      .findAll("Text")
      .some(
        (node) => textContent(node) === "Você não está escalado neste mês.",
      ),
  );
  screen.cleanup();
});

test("members, old months and drafts do not expose adding days", async () => {
  for (const data of [
    plan({ can_manage: false }),
    plan({ reference_month: "2026-11-01" }),
    plan({ status: "draft" }),
  ]) {
    const { screen } = setup(async () => ({ data, error: null }));
    await screen.flush();
    assert.equal(button(screen, "Adicionar dias"), undefined);
    screen.cleanup();
  }
});

test("empty month stays readable and manager still has the add action", async () => {
  const { screen } = setup(async () => ({
    data: plan({ occurrences: [] }),
    error: null,
  }));
  await screen.flush();
  assert.ok(
    screen
      .findAll("Text")
      .some((node) => textContent(node) === "Nenhum dia nesta escala."),
  );
  assert.ok(button(screen, "Adicionar dias"));
  screen.cleanup();
});

test("read failures and thrown errors offer retry and cannot leave stale management actions", async () => {
  for (const failure of [
    async () => ({ data: null, error: "Falha de leitura" }),
    async () => {
      throw new Error("network");
    },
  ]) {
    let fail = true;
    const { screen } = setup(async () =>
      fail ? failure() : { data: plan(), error: null },
    );
    await screen.flush();
    assert.equal(days(screen).length, 0);
    assert.equal(button(screen, "Adicionar dias"), undefined);
    fail = false;
    button(screen, "Tentar novamente").props.onPress();
    await screen.flush();
    assert.equal(days(screen).length, 3);
    assert.equal(button(screen, "Tentar novamente"), undefined);
    screen.cleanup();
  }
});

test("late response from a blurred visit cannot replace the new visit", async () => {
  const late = deferred<{ data: MonthlyPlan; error: null }>();
  let reads = 0;
  const { screen } = setup(async () =>
    ++reads === 1
      ? late.promise
      : {
          data: plan({ occurrences: [occurrence("current", "2026-12-20")] }),
          error: null,
        },
  );
  await screen.flush();
  screen.focus(false);
  await screen.flush();
  screen.focus(true);
  await screen.flush();
  late.resolve({
    data: plan({ occurrences: [occurrence("old", "2026-12-13")] }),
    error: null,
  });
  await screen.flush();
  assert.deepEqual(
    days(screen).map((node) => node.props.testID),
    ["monthly-day-current"],
  );
  screen.cleanup();
});

test("session changes clear previous data and discard responses from the previous account", async () => {
  const late = deferred<{ data: MonthlyPlan; error: null }>();
  const { screen, auth, reads } = setup(async () => late.promise);
  await screen.flush();
  auth.session = null;
  auth.sessionRevision++;
  screen.rerender();
  await screen.flush();
  late.resolve({ data: plan(), error: null });
  await screen.flush();
  assert.equal(days(screen).length, 0);
  assert.equal(button(screen, "Adicionar dias"), undefined);
  assert.deepEqual(reads, ["plan-example"]);
  assert.equal(screen.findAll("ActivityIndicator").length, 0);
  screen.cleanup();
});

test("switching plans rejects late data for the previous route", async () => {
  const late = deferred<{ data: MonthlyPlan; error: null }>();
  const { screen, params } = setup(async (id) =>
    id === "plan-example"
      ? late.promise
      : {
          data: plan({
            id,
            ministry_name: "Recepção exemplo",
            occurrences: [],
          }),
          error: null,
        },
  );
  await screen.flush();
  params.planId = "new-plan";
  screen.rerender();
  await screen.flush();
  late.resolve({ data: plan(), error: null });
  await screen.flush();
  assert.ok(
    screen
      .findAll("Text")
      .some((node) => textContent(node) === "Recepção exemplo"),
  );
  assert.equal(days(screen).length, 0);
  screen.cleanup();
});
