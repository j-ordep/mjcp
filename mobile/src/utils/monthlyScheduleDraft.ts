import type {
  MonthlyOccurrence,
  MonthlyOccurrenceInput,
} from "../services/monthlyScheduleService";
import { getMonthDays } from "./monthlySchedule";

export function toMonthlyOccurrenceInput(
  item: MonthlyOccurrence,
): MonthlyOccurrenceInput {
  return {
    date: item.date,
    time: item.time?.slice(0, 5) ?? null,
    title: item.title,
    notes: item.notes,
    assignments: item.assignments
      .filter(
        (assignment) => !["declined", "swapped"].includes(assignment.status),
      )
      .map(({ user_id, position_id }) => ({ user_id, position_id })),
  };
}

// Keep incomplete/invalid edits visible; don't send them to the RPC as a valid draft.
export function validateMonthlyInputs(
  inputs: MonthlyOccurrenceInput[],
  month: string,
): string | null {
  const days = new Set(getMonthDays(month).map((day) => day.date));
  const dates = new Set<string>();
  for (const input of inputs) {
    if (!days.has(input.date)) return "Escolha uma data válida deste mês.";
    if (dates.has(input.date))
      return "Cada dia pode aparecer apenas uma vez na escala.";
    dates.add(input.date);
    if (input.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time))
      return "Corrija o horário. Use HH:mm, como 19:30.";
    if ((input.title?.length ?? 0) > 120 || (input.notes?.length ?? 0) > 2000)
      return "O título ou as observações excedem o limite.";
    if (
      input.assignments.some((person) => !person.user_id || !person.position_id)
    )
      return "Escolha a pessoa e sua função antes de salvar.";
    if (
      new Set(input.assignments.map((person) => person.user_id)).size !==
      input.assignments.length
    )
      return "Uma pessoa só pode participar uma vez por dia.";
  }
  return null;
}
