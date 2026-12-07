import test from "node:test";
import assert from "node:assert/strict";
import { deferred, mountScreen, textContent } from "./screenTestHelpers";
import { getChurchDate, getMonthDays } from "../src/utils/monthlySchedule";

const ministry = {
  id: "ministry-example",
  name: "Louvor exemplo",
  is_leader: true,
};
const other = { ...ministry, id: "other-example", name: "Recepção exemplo" };
function setup(
  options: {
    role?: string;
    ministries?: any[];
    read?: () => Promise<any>;
    save?: () => Promise<any>;
  } = {},
) {
  const auth = {
    session: { user: { id: "user-example" } },
    profile: { role: options.role ?? "member" },
    sessionRevision: 1,
  };
  let writes = 0;
  const screen = mountScreen("src/screens/app/CreateScheduleScreen.tsx", {
    useAuthStore: {
      useAuthStore: Object.assign(() => auth, { getState: () => auth }),
    },
    ministryService: {
      getManageableMinistries:
        options.read ??
        (async () => ({ data: options.ministries ?? [ministry], error: null })),
    },
    monthlyScheduleService: {
      saveMonthlyDraft: async () => {
        writes++;
        return options.save
          ? options.save()
          : { data: { id: "example" }, error: null };
      },
    },
  });
  return { screen, auth, writes: () => writes };
}
const button = (screen: ReturnType<typeof mountScreen>, label: string) =>
  screen
    .findAll("DefaultButton")
    .find((node) => textContent(node).includes(label))!;
const picker = (screen: ReturnType<typeof mountScreen>) =>
  screen.findAll("ScheduleDatePicker")[0].props;

test("church date and civil month arithmetic handle midnight and leap years", () => {
  assert.equal(getChurchDate(new Date("2028-03-01T02:59:59Z")), "2028-02-29");
  assert.equal(getChurchDate(new Date("2028-03-01T03:00:00Z")), "2028-03-01");
  assert.equal(getMonthDays("2028-02").length, 29);
  assert.equal(getMonthDays("2027-02").length, 28);
  assert.deepEqual(getMonthDays("2028-13"), []);
});
test("one led ministry is fixed; no dates means continuing cannot write", async () => {
  const { screen, writes } = setup();
  await screen.flush();
  assert.equal(
    screen
      .findAll("View")
      .filter((node) => node.props.testID === "fixed-ministry").length,
    1,
  );
  assert.ok(
    screen
      .findAll("Text")
      .some(
        (node) =>
          textContent(node).replace(/\s+/g, " ") === "Escala de Louvor exemplo",
      ),
  );
  assert.equal(screen.findAll("SelectField").length, 0);
  assert.equal(button(screen, "Montar equipes").props.disabled, true);
  button(screen, "Montar equipes").props.onPress();
  await screen.flush();
  assert.equal(writes(), 0);
  screen.cleanup();
});
test("admin chooses a ministry and nonleaders cannot prepare a draft", async () => {
  const { screen } = setup({ role: "admin", ministries: [ministry, other] });
  await screen.flush();
  assert.equal(screen.findAll("SelectField")[0].props.value, null);
  screen.findAll("SelectField")[0].props.onValueChange(other.id);
  await screen.flush();
  assert.equal(screen.findAll("SelectField")[0].props.value, other.id);
  assert.ok(picker(screen));
  screen.cleanup();
  const member = setup({
    role: "leader",
    ministries: [{ ...ministry, is_leader: false }],
  }).screen;
  await member.flush();
  assert.equal(member.findAll("ScheduleDatePicker").length, 0);
  assert.ok(
    member
      .findAll("Text")
      .some((node) => textContent(node).includes("Sem permissão")),
  );
  member.cleanup();
});
test("selecting dates is local and continue creates once then replaces the creation route", async () => {
  const write = deferred<any>();
  const { screen, writes } = setup({ save: () => write.promise });
  const destinations: unknown[] = [];
  screen.navigation.replace = (...args: any[]) => {
    destinations.push(args);
  };
  await screen.flush();
  picker(screen).onMonthChange("2099-02");
  await screen.flush();
  picker(screen).onDatesChange(["2099-02-06"]);
  await screen.flush();
  assert.equal(writes(), 0);
  const proceed = button(screen, "Montar equipes").props.onPress;
  proceed();
  proceed();
  await screen.flush();
  assert.equal(writes(), 1);
  write.resolve({ data: { id: "saved-example" }, error: null });
  await screen.flush();
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(
    JSON.stringify(destinations[0]),
    JSON.stringify(["MonthlyPlan", { planId: "saved-example" }]),
  );
  screen.cleanup();
});
test("save errors keep selected dates and allow retry", async () => {
  const { screen } = setup({
    save: async () => ({ data: null, error: "Falha ao salvar." }),
  });
  await screen.flush();
  picker(screen).onMonthChange("2099-02");
  await screen.flush();
  picker(screen).onDatesChange(["2099-02-06"]);
  await screen.flush();
  button(screen, "Montar equipes").props.onPress();
  await screen.flush();
  assert.deepEqual(Array.from(picker(screen).dates), ["2099-02-06"]);
  assert.ok(
    screen
      .findAll("Text")
      .some((node) => textContent(node).includes("Falha ao salvar")),
  );
  assert.equal(screen.preventRemove.enabled, true);
  screen.cleanup();
});
test("late ministry response cannot restore an old account; refocus preserves valid dates", async () => {
  const old = deferred<any>();
  let reads = 0;
  const { screen, auth } = setup({
    read: async () =>
      ++reads === 1 ? old.promise : { data: [], error: "Falha" },
  });
  await screen.flush();
  auth.sessionRevision++;
  auth.session.user.id = "other-user";
  screen.rerender();
  await screen.flush();
  old.resolve({ data: [ministry], error: null });
  await screen.flush();
  assert.equal(screen.findAll("ScheduleDatePicker").length, 0);
  screen.cleanup();
  const again = setup().screen;
  await again.flush();
  picker(again).onMonthChange("2099-02");
  await again.flush();
  picker(again).onDatesChange(["2099-02-06"]);
  await again.flush();
  again.focus(false);
  await again.flush();
  again.focus(true);
  await again.flush();
  assert.deepEqual(Array.from(picker(again).dates), ["2099-02-06"]);
  again.cleanup();
});
test("a confirmed background save is resumed without creating a second draft", async () => {
  const write = deferred<any>();
  const { screen, writes } = setup({ save: () => write.promise });
  let destinations = 0;
  screen.navigation.replace = () => {
    destinations++;
  };
  await screen.flush();
  picker(screen).onMonthChange("2099-02");
  await screen.flush();
  picker(screen).onDatesChange(["2099-02-06"]);
  await screen.flush();
  button(screen, "Montar equipes").props.onPress();
  await screen.flush();
  screen.focus(false);
  await screen.flush();
  write.resolve({ data: { id: "background-example" }, error: null });
  await screen.flush();
  assert.equal(destinations, 0);
  screen.focus(true);
  await screen.flush();
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(destinations, 1);
  assert.equal(writes(), 1);
  screen.cleanup();
});
test("changing context asks before clearing selected dates", async () => {
  const { screen } = setup();
  await screen.flush();
  picker(screen).onMonthChange("2099-02");
  await screen.flush();
  picker(screen).onDatesChange(["2099-02-06"]);
  await screen.flush();
  picker(screen).onMonthChange("2099-03");
  await screen.flush();
  assert.equal(picker(screen).month, "2099-02");
  button(screen, "Alterar e limpar dias").props.onPress();
  await screen.flush();
  assert.equal(picker(screen).month, "2099-03");
  assert.equal(picker(screen).dates.length, 0);
  screen.cleanup();
});
