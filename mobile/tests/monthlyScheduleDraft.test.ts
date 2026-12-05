import test from "node:test";
import assert from "node:assert/strict";
import {
  toMonthlyOccurrenceInput,
  validateMonthlyInputs,
} from "../src/utils/monthlyScheduleDraft";

test("draft conversion preserves civil time and excludes historical assignments", () => {
  const occurrence: any = {
    date: "2099-03-02",
    time: "19:30:00",
    title: null,
    notes: "Ensaio",
    assignments: [
      { user_id: "a", position_id: "voice", status: "confirmed" },
      { user_id: "b", position_id: "voice", status: "swapped" },
    ],
  };
  assert.deepEqual(toMonthlyOccurrenceInput(occurrence), {
    date: "2099-03-02",
    time: "19:30",
    title: null,
    notes: "Ensaio",
    assignments: [{ user_id: "a", position_id: "voice" }],
  });
});
test("invalid civil dates, duplicate people and incomplete roles cannot be submitted", () => {
  const valid = {
    date: "2099-03-02",
    time: null,
    title: null,
    notes: null,
    assignments: [],
  };
  assert.equal(validateMonthlyInputs([valid], "2099-03"), null);
  assert.ok(
    validateMonthlyInputs([{ ...valid, date: "2099-02-30" }], "2099-03"),
  );
  assert.ok(validateMonthlyInputs([{ ...valid, time: "25:00" }], "2099-03"));
  assert.ok(
    validateMonthlyInputs(
      [{ ...valid, assignments: [{ user_id: "a", position_id: "" }] }],
      "2099-03",
    ),
  );
  assert.ok(
    validateMonthlyInputs(
      [
        {
          ...valid,
          assignments: [
            { user_id: "a", position_id: "voice" },
            { user_id: "a", position_id: "guitar" },
          ],
        },
      ],
      "2099-03",
    ),
  );
});
