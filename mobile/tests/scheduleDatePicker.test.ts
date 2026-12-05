import test from "node:test";
import assert from "node:assert/strict";
import { mountScreen, textContent } from "./screenTestHelpers";

test("weekly selection includes leap day but rejects out-of-month and expired dates", async () => {
  let dates: string[] = [];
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
      dates,
      minimumDate: "2028-02-02",
      onDatesChange: (next: string[]) => {
        dates = next;
      },
    },
  );
  await screen.flush();
  screen
    .findAll("DefaultButton")
    .find((node) => textContent(node) === "Outros dias da semana")!
    .props.onPress();
  await screen.flush();
  screen
    .findAll("DefaultButton")
    .find((node) => textContent(node) === "Selecionar terças-feiras")!
    .props.onPress();
  assert.deepEqual(Array.from(dates), [
    "2028-02-08",
    "2028-02-15",
    "2028-02-22",
    "2028-02-29",
  ]);
  const change = screen.findAll("Calendar")[0].props.onDayPress;
  change({ dateString: "2028-02-01" });
  change({ dateString: "2028-02-30" });
  change({ dateString: "2028-03-01" });
  assert.equal(dates.length, 4);
  screen.cleanup();
});

test("single-date picker and disabled callbacks preserve valid selection", async () => {
  let dates: string[] = [];
  const props = {
    month: "2028-02",
    dates,
    single: true,
    disabled: false,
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
  screen.findAll("Calendar")[0].props.onDayPress({ dateString: "2028-02-29" });
  assert.deepEqual(Array.from(dates), ["2028-02-29"]);
  props.disabled = true;
  screen.rerender();
  await screen.flush();
  screen.findAll("Calendar")[0].props.onDayPress({ dateString: "2028-02-28" });
  assert.deepEqual(Array.from(dates), ["2028-02-29"]);
  screen.cleanup();
});
