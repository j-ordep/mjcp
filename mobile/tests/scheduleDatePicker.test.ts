import test from "node:test";
import assert from "node:assert/strict";
import { mountScreen, textContent } from "./screenTestHelpers";

test("Sunday shortcut preserves manual dates and allows calendar exceptions within date limits", async () => {
  const props = {
    month: "2028-02",
    dates: [] as string[],
    minimumDate: "2028-02-07",
    onDatesChange: (next: string[]) => {
      props.dates = next;
    },
  };
  const screen = mountScreen(
    "src/components/schedule/ScheduleDatePicker.tsx",
    {
      "react-native-calendars": {
        Calendar: "Calendar",
        LocaleConfig: { locales: {} },
      },
    },
    {},
    props,
  );
  await screen.flush();
  assert.deepEqual(screen.findAll("DefaultButton").map(textContent), [
    "Selecionar todos os domingos",
  ]);
  const selectSundays = async () => {
    screen.findAll("DefaultButton")[0].props.onPress();
    screen.rerender();
    await screen.flush();
  };
  const selectDate = async (dateString: string) => {
    screen.findAll("Calendar")[0].props.onDayPress({ dateString });
    screen.rerender();
    await screen.flush();
  };
  await selectSundays();
  assert.deepEqual(Array.from(props.dates), [
    "2028-02-13",
    "2028-02-20",
    "2028-02-27",
  ]);
  await selectDate("2028-02-29");
  await selectDate("2028-02-20");
  assert.deepEqual(Array.from(props.dates), [
    "2028-02-13",
    "2028-02-27",
    "2028-02-29",
  ]);
  await selectSundays();
  assert.equal(props.dates.length, 4);
  await selectSundays();
  assert.deepEqual(Array.from(props.dates), ["2028-02-29"]);
  await selectDate("2028-02-06");
  await selectDate("2028-02-30");
  await selectDate("2028-03-01");
  assert.deepEqual(Array.from(props.dates), ["2028-02-29"]);
  screen.cleanup();
});

test("single-date picker and disabled callbacks preserve valid selection", async () => {
  let dates: string[] = [];
  const months: string[] = [];
  const props = {
    month: "2028-02",
    dates,
    single: true,
    disabled: false,
    onMonthChange: (month: string) => { months.push(month); },
    onDatesChange: (next: string[]) => {
      dates = next;
    },
  };
  const screen = mountScreen(
    "src/components/schedule/ScheduleDatePicker.tsx",
    {
      "react-native-calendars": {
        Calendar: "Calendar",
        LocaleConfig: { locales: {} },
      },
    },
    {},
    props,
  );
  await screen.flush();
  assert.equal(screen.findAll("DefaultButton").length, 0);
  assert.equal(screen.findAll("Calendar")[0].props.disableArrowRight, false);
  screen.findAll("Calendar")[0].props.onDayPress({ dateString: "2028-02-29" });
  assert.deepEqual(Array.from(dates), ["2028-02-29"]);
  props.disabled = true;
  screen.rerender();
  await screen.flush();
  assert.equal(screen.findAll("Calendar")[0].props.disableArrowLeft, true);
  assert.equal(screen.findAll("Calendar")[0].props.disableArrowRight, true);
  screen.findAll("Calendar")[0].props.onMonthChange({ dateString: "2028-03-01" });
  assert.equal(months.length, 0);
  screen.findAll("Calendar")[0].props.onDayPress({ dateString: "2028-02-28" });
  assert.deepEqual(Array.from(dates), ["2028-02-29"]);
  screen.cleanup();
});

test("occupied days stay marked and cannot be selected by the calendar or Sunday shortcut", async () => {
  let selected: string[] = [];
  const screen = mountScreen(
    "src/components/schedule/ScheduleDatePicker.tsx",
    {
      "react-native-calendars": {
        Calendar: "Calendar",
        LocaleConfig: { locales: {} },
      },
    },
    {},
    {
      month: "2028-02",
      minimumDate: "2028-02-07",
      dates: [],
      existingDates: ["2028-02-13"],
      onDatesChange: (dates: string[]) => {
        selected = dates;
      },
    },
  );
  await screen.flush();
  const calendar = screen.findAll("Calendar")[0].props;
  assert.equal(calendar.markedDates["2028-02-13"].disableTouchEvent, true);
  calendar.onDayPress({ dateString: "2028-02-13" });
  assert.equal(selected.length, 0);
  screen.findAll("DefaultButton")[0].props.onPress();
  assert.deepEqual(Array.from(selected), ["2028-02-20", "2028-02-27"]);
  screen.cleanup();
});
