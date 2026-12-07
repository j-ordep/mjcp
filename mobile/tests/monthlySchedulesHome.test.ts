import test from "node:test";
import assert from "node:assert/strict";
import type { MonthlyPlan, MonthlyOccurrence } from "../src/services/monthlyScheduleService";
import { filterMonthlyPlans, formatScheduleDate, formatScheduleMonth, getNextParticipation, matchesSchedulePeriod } from "../src/utils/monthlySchedulePresentation";
import { deferred, mountScreen, textContent } from "./screenTestHelpers";

const userId = "current-example";
function occurrence(id = "day-example", date = "2099-12-06", status = "pending", assignedUser = userId): MonthlyOccurrence {
  return { id, date, time: "19:00:00", title: "Culto exemplo", notes: null, assignments: [{
    id: "assignment-example", user_id: assignedUser, position_id: "position-example", position_name: "Voz", full_name: "Pessoa exemplo",
    status, pending_swap_id: null, requester_user_id: null,
  }] };
}
function plan(id = "plan-example", occurrences = [occurrence()]): MonthlyPlan {
  return { id, ministry_id: "ministry-example", ministry_name: "Louvor exemplo", reference_month: "2099-12-01",
    status: "published", created_by_user_id: userId, published_at: "2099-11-01", can_manage: true, revision: "1",
    occurrences, members: [], positions: [], warnings: [] };
}

test("next participation uses own active published assignment and church time", () => {
  const earlier = plan("past-time", [occurrence("past-time", "2026-12-06")]);
  earlier.occurrences[0].time = "17:59:00";
  const draft = { ...plan("draft", [occurrence("draft", "2026-12-06")]), status: "draft" as const };
  const own = plan("own", [occurrence("next", "2026-12-06")]);
  own.occurrences[0].time = "18:30:00";
  const rows = [plan("other", [occurrence("other", "2026-12-06", "pending", "other-user")]),
    plan("swapped", [occurrence("swapped", "2026-12-06", "swapped")]),
    plan("declined", [occurrence("declined", "2026-12-06", "declined")]), draft,
    plan("later", [occurrence("later", "2026-12-07")]), earlier, own];
  assert.equal(getNextParticipation(rows, userId, new Date("2026-12-06T21:00:00Z"))?.occurrence.id, "next");
  assert.equal(getNextParticipation(rows, "unknown", new Date("2026-12-06T21:00:00Z")), null);
  assert.equal(getNextParticipation([own], userId, new Date("2026-12-07T02:59:00Z")), null);
});

test("all period boundaries and private draft filters remain available without ISO labels", () => {
  const reference = "2028-02-26";
  assert.equal(matchesSchedulePeriod("2028-02-29", "week", reference), true);
  assert.equal(matchesSchedulePeriod("2028-03-03", "week", reference), true);
  assert.equal(matchesSchedulePeriod("2028-03-04", "week", reference), false);
  assert.equal(matchesSchedulePeriod("2028-02-29", "month", reference), true);
  assert.equal(matchesSchedulePeriod(reference, "day", reference), true);
  assert.equal(matchesSchedulePeriod(reference, "upcoming", reference, reference), true);
  assert.equal(matchesSchedulePeriod(reference, "past", reference, reference), false);
  assert.equal(matchesSchedulePeriod("2028-02-25", "past", reference, reference), true);
  const own = plan(), other = plan("other", [occurrence("other", "2099-12-07", "pending", "other-user")]);
  const draft = { ...plan("draft", []), status: "draft" as const };
  const privateOther = { ...draft, id: "not-managed", can_manage: false };
  const options = { period: "upcoming" as const, referenceDate: reference, userId };
  assert.deepEqual(filterMonthlyPlans([own, other, draft, privateOther], { ...options, view: "mine" }).map((row) => row.id), [own.id]);
  assert.equal(filterMonthlyPlans([own, other, draft], { ...options, view: "ministry" }).length, 2);
  assert.deepEqual(filterMonthlyPlans([draft, privateOther], { ...options, view: "drafts" }).map((row) => row.id), [draft.id]);
  const pastDraft = { ...draft, occurrences: [occurrence("past-draft", "2020-01-01")] };
  assert.equal(filterMonthlyPlans([pastDraft], { ...options, view: "drafts" })[0].occurrences.length, 1);
  assert.match(formatScheduleDate("2028-02-29"), /29 de fevereiro/);
  assert.equal(formatScheduleMonth("2028-02-01"), "fevereiro de 2028");
});

function setup(options: { list?: () => Promise<any>; detail?: (id: string) => Promise<any>; ministries?: () => Promise<any> } = {}) {
  const auth = { session: { user: { id: userId } }, profile: { id: userId, full_name: "Ana Exemplo", role: "member" }, sessionRevision: 1 };
  const screen = mountScreen("src/screens/app/MonthlySchedulesScreen.tsx", {
    useAuthStore: { useAuthStore: Object.assign(() => auth, { getState: () => auth }) },
    ministryService: { getManageableMinistries: options.ministries ?? (async () => ({ data: [], error: null })) },
    monthlyScheduleService: {
      listMonthlyPlans: options.list ?? (async () => ({ data: [plan()], error: null })),
      getMonthlyPlan: options.detail ?? (async () => ({ data: plan(), error: null })),
    },
    ScheduleDatePicker: { __esModule: true, default: "ScheduleDatePicker" },
    "lucide-react-native": { Plus: "Plus" },
  });
  return { screen, auth };
}
const pressable = (screen: ReturnType<typeof mountScreen>, label: string) => screen.findAll("Pressable").find((node) => node.props.accessibilityLabel === label)!;
const refresh = (screen: ReturnType<typeof mountScreen>) => screen.findAll("ScrollView")[0].props.refreshControl.props.onRefresh();
const cardIds = (screen: ReturnType<typeof mountScreen>) => [...screen.findAll("Pressable"), ...screen.findAll("MonthlyPlanCard")].map((node) => node.props.testID).filter(Boolean);

test("home renders one full monthly plan per ministry and opens its overview", async () => {
  const fullPlan = plan("full-month", [
    occurrence("mine"),
    occurrence("other", "2099-12-13", "pending", "other-user"),
    occurrence("later", "2099-12-20"),
  ]);
  const { screen } = setup({
    detail: async () => ({ data: fullPlan, error: null }),
  });
  await screen.flush();
  const cards = screen.findAll("MonthlyPlanCard");
  assert.equal(cards.length, 1);
  assert.equal(cards[0].props.plan.occurrences.length, 3);
  assert.equal(cards[0].props.userId, userId);
  assert.equal(
    screen
      .findAll("Pressable")
      .some((node) => node.props.testID?.startsWith("occurrence-")),
    false,
  );
  const navigations: unknown[][] = [];
  screen.navigation.navigate = (...args: unknown[]) => {
    navigations.push(args);
  };
  cards[0].props.onPress();
  assert.deepEqual(JSON.parse(JSON.stringify(navigations)), [
    ["MonthlyOverview", { planId: "full-month" }],
  ]);
  pressable(screen, "Alterar período").props.onPress();
  await screen.flush();
  pressable(screen, "Período: Dia").props.onPress();
  await screen.flush();
  screen.findAll("ScheduleDatePicker")[0].props.onDatesChange(["2099-12-06"]);
  await screen.flush();
  assert.equal(
    screen.findAll("MonthlyPlanCard")[0].props.plan.occurrences.length,
    3,
  );
  screen.findAll("ScheduleDatePicker")[0].props.onDatesChange(["2099-12-13"]);
  await screen.flush();
  assert.equal(screen.findAll("MonthlyPlanCard").length, 0);
  pressable(screen, "Ministérios").props.onPress();
  await screen.flush();
  assert.equal(
    screen.findAll("MonthlyPlanCard")[0].props.plan.occurrences.length,
    3,
  );
  screen.cleanup();
});

test("monthly card counts own active days once and keeps historical text readable", async () => {
  const own = occurrence("own", "2020-12-06", "confirmed");
  own.assignments.push({
    ...own.assignments[0],
    id: "second-position",
    position_id: "second-position",
  });
  const monthly = {
    ...plan("history", [
      own,
      occurrence("declined", "2020-12-13", "declined"),
      occurrence("swapped", "2020-12-20", "swapped"),
      occurrence("other", "2020-12-27", "pending", "other-user"),
    ]),
    reference_month: "2020-12-01",
  };
  const screen = mountScreen(
    "src/components/schedule/MonthlyPlanCard.tsx",
    {},
    {},
    { plan: monthly, userId, onPress() {} },
  );
  await screen.flush();
  assert.match(textContent(screen.findAll("Pressable")[0]), /dezembro de 2020/);
  assert.match(textContent(screen.findAll("Pressable")[0]), /4\s+dias/);
  assert.match(
    textContent(screen.findAll("Pressable")[0]),
    /Você serviu em 1 dia/,
  );
  assert.match(textContent(screen.findAll("Pressable")[0]), /Louvor exemplo/);
  assert.notEqual(
    typeof screen.findAll("Pressable")[0].props.style,
    "function",
  );
  assert.doesNotMatch(
    screen.findAll("Pressable")[0].props.className,
    /opacity/,
  );
  screen.cleanup();
});

test("schedule actions keep native-compatible styles and a high-contrast add icon", async () => {
  const { screen } = setup({ ministries: async () => ({ data: [{ id: "ministry-example" }], error: null }) });
  await screen.flush();
  const create = pressable(screen, "Criar escala mensal");
  // NativeWind v4's native interop spreads inline styles as objects; callbacks lose their declarations.
  assert.notEqual(typeof create.props.style, "function");
  assert.match(create.props.className, /(?:^|\s)bg-highlight(?:\s|$)/);
  assert.match(create.props.className, /active:bg-highlight-pressed/);
  assert.match(create.props.className, /min-h-20/);
  assert.equal(screen.findAll("Plus")[0].props.size, 26);
  assert.ok(screen.findAll("View").some((node) => node.props.className?.includes("h-12 w-12") && node.props.className.includes("bg-ink")));
  const next = pressable(screen, "Ver escala e confirmar");
  assert.notEqual(typeof next.props.style, "function");
  assert.equal(next.props.style.borderWidth, 1);
  assert.match(next.props.className, /active:opacity-75/);
  const destinations: unknown[][] = [];
  screen.navigation.navigate = (...args: unknown[]) => { destinations.push(args); };
  create.props.onPress();
  assert.equal(JSON.stringify(destinations), JSON.stringify([["CreateSchedule"]]));
  screen.cleanup();
});

test("home greets current profile and deep links next participation; members cannot create", async () => {
  const { screen } = setup();
  await screen.flush();
  assert.ok(screen.findAll("Text").some((node) => textContent(node) === "Olá, Ana."));
  assert.equal(cardIds(screen).includes("create-monthly-schedule"), false);
  const navigations: unknown[][] = [];
  screen.navigation.navigate = (...args: unknown[]) => { navigations.push(args); };
  pressable(screen, "Ver escala e confirmar").props.onPress();
  assert.deepEqual(JSON.parse(JSON.stringify(navigations[0])), ["MonthlyPlan", { planId: "plan-example", occurrenceId: "day-example" }]);
  pressable(screen, "Pedidos de troca").props.onPress();
  pressable(screen, "Indisponibilidades").props.onPress();
  assert.deepEqual(navigations.slice(1), [["MonthlySwaps"], ["BlockDatesScreen"]]);
  screen.cleanup();
});

test("manageable ministry enables create and draft resume; period filter uses a single date picker", async () => {
  const draft = { ...plan("draft", []), status: "draft" as const };
  const { screen } = setup({ list: async () => ({ data: [plan(), draft], error: null }), detail: async (id) => ({ data: id === "draft" ? draft : plan(), error: null }),
    ministries: async () => ({ data: [{ id: "ministry-example" }], error: null }) });
  await screen.flush();
  assert.ok(pressable(screen, "Criar escala mensal"));
  pressable(screen, "Rascunhos · 1").props.onPress(); await screen.flush();
  assert.deepEqual(cardIds(screen), ["create-monthly-schedule", "draft-draft"]);
  const navigations: unknown[][] = [];
  screen.navigation.navigate = (...args: unknown[]) => { navigations.push(args); };
  pressable(screen, "Continuar rascunho de Louvor exemplo").props.onPress();
  assert.deepEqual(JSON.parse(JSON.stringify(navigations[0])), ["MonthlyPlan", { planId: "draft" }]);
  pressable(screen, "Alterar período").props.onPress(); await screen.flush();
  pressable(screen, "Período: Dia").props.onPress(); await screen.flush();
  const picker = screen.findAll("ScheduleDatePicker")[0];
  assert.equal(picker.props.single, true);
  assert.equal(picker.props.showSundayShortcut, false);
  assert.equal(screen.findAll("TextInput").length, 0);
  screen.cleanup();
});

test("partial detail errors preserve available plans and retained data; removed plans disappear", async () => {
  let fail = false;
  let listed = [plan(), plan("unavailable")];
  const { screen } = setup({ list: async () => ({ data: listed, error: null }),
    detail: async (id) => id === "unavailable" || fail ? { data: null, error: "Falha ao ler plano" } : { data: plan(), error: null } });
  await screen.flush();
  assert.ok(cardIds(screen).includes("monthly-plan-plan-example"));
  assert.ok(screen.findAll("DefaultButton").some((node) => textContent(node) === "Tentar novamente"));
  fail = true; refresh(screen); await screen.flush();
  assert.ok(cardIds(screen).includes("monthly-plan-plan-example"));
  listed = []; refresh(screen); await screen.flush();
  assert.equal(cardIds(screen).includes("monthly-plan-plan-example"), false);
  screen.cleanup();
});

test("list read failure preserves data and retry; late session responses never restore previous plans or create", async () => {
  let fail = false;
  let manageable = true;
  const late = deferred<any>();
  let reads = 0;
  const { screen, auth } = setup({ list: async () => ++reads === 3 ? late.promise : fail ? { data: null, error: "Falha de leitura" } : { data: [plan()], error: null },
    ministries: async () => ({ data: manageable ? [{ id: "ministry-example" }] : [], error: null }) });
  await screen.flush();
  fail = true; refresh(screen); await screen.flush();
  assert.ok(cardIds(screen).includes("monthly-plan-plan-example"));
  refresh(screen); await screen.flush();
  manageable = false; auth.sessionRevision++; auth.session.user.id = "new-user-example";
  screen.rerender(); await screen.flush();
  late.resolve({ data: [plan()], error: null }); await screen.flush();
  assert.equal(cardIds(screen).includes("monthly-plan-plan-example"), false);
  assert.equal(cardIds(screen).includes("create-monthly-schedule"), false);
  assert.equal(screen.findAll("View").some((node) => node.props.testID === "next-participation"), false);
  assert.equal(screen.findAll("Text").some((node) => textContent(node) === "Olá, Ana."), false);
  screen.cleanup();
});

test("late detail response from a blurred visit cannot replace the current visit", async () => {
  const late = deferred<any>();
  let reads = 0;
  const { screen } = setup({ detail: async () => ++reads === 1 ? late.promise : { data: plan("current-plan", [occurrence("current-day")]), error: null } });
  await screen.flush(); screen.focus(false); await screen.flush(); screen.focus(true); await screen.flush();
  late.resolve({ data: plan("old-plan", [occurrence("old-day")]), error: null }); await screen.flush();
  assert.ok(cardIds(screen).includes("monthly-plan-current-plan"));
  assert.equal(cardIds(screen).includes("monthly-plan-old-plan"), false);
  screen.cleanup();
});
