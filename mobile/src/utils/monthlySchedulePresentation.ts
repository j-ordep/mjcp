import type {
  MonthlyAssignment,
  MonthlyOccurrence,
  MonthlyPlan,
} from "../services/monthlyScheduleService";
import { getChurchDate } from "./monthlySchedule";

export type ScheduleView = "mine" | "ministry" | "drafts";
export type SchedulePeriod = "upcoming" | "past" | "day" | "week" | "month";

/** Civil dates are formatted in UTC so device timezone cannot move the calendar day. */
export function formatScheduleDate(date: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(`${date}T12:00:00Z`));
}

export function formatScheduleMonth(month: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(new Date(`${month.slice(0, 7)}-01T12:00:00Z`));
}

export function matchesSchedulePeriod(
  date: string,
  period: SchedulePeriod,
  referenceDate: string,
  today = getChurchDate(),
): boolean {
  if (period === "upcoming") return date >= today;
  if (period === "past") return date < today;
  if (period === "day") return date === referenceDate;
  if (period === "month") return date.slice(0, 7) === referenceDate.slice(0, 7);
  const start = Date.parse(`${referenceDate}T12:00:00Z`),
    day = Date.parse(`${date}T12:00:00Z`);
  return day >= start && day < start + 7 * 86400000;
}

export function getOwnAssignment(
  occurrence: MonthlyOccurrence,
  userId: string,
): MonthlyAssignment | undefined {
  return occurrence.assignments.find(
    (assignment) =>
      assignment.user_id === userId &&
      !["declined", "swapped"].includes(assignment.status),
  );
}

export function filterMonthlyPlans(
  plans: MonthlyPlan[],
  options: {
    view: ScheduleView;
    period: SchedulePeriod;
    referenceDate: string;
    userId: string;
    today?: string;
  },
): MonthlyPlan[] {
  const { view, period, referenceDate, userId, today } = options;
  // Drafts remain resumable even before they contain dates or after their dates pass.
  if (view === "drafts")
    return plans.filter((plan) => plan.status === "draft" && plan.can_manage);
  return plans
    .filter((plan) => plan.status === "published")
    .map((plan) => ({
      ...plan,
      occurrences: plan.occurrences.filter(
        (occurrence) =>
          matchesSchedulePeriod(
            occurrence.date,
            period,
            referenceDate,
            today,
          ) &&
          (view !== "mine" || !!getOwnAssignment(occurrence, userId)),
      ),
    }))
    .filter((plan) => plan.occurrences.length > 0);
}

export function getNextParticipation(
  plans: MonthlyPlan[],
  userId: string,
  now = new Date(),
): {
  plan: MonthlyPlan;
  occurrence: MonthlyOccurrence;
  assignment: MonthlyAssignment;
} | null {
  const today = getChurchDate(now);
  const churchTime = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);
  const upcoming = plans
    .filter((plan) => plan.status === "published")
    .flatMap((plan) =>
      plan.occurrences.flatMap((occurrence) => {
        const assignment = getOwnAssignment(occurrence, userId);
        if (
          !assignment ||
          occurrence.date < today ||
          (occurrence.date === today &&
            occurrence.time &&
            occurrence.time.slice(0, 5) < churchTime)
        )
          return [];
        return [{ plan, occurrence, assignment }];
      }),
    );
  upcoming.sort((a, b) =>
    `${a.occurrence.date}T${a.occurrence.time ?? "23:59"}`.localeCompare(
      `${b.occurrence.date}T${b.occurrence.time ?? "23:59"}`,
    ),
  );
  return upcoming[0] ?? null;
}

export function participationLabel(
  status: string,
  pendingSwapId?: string | null,
): string {
  if (pendingSwapId) return "Troca solicitada";
  if (status === "confirmed") return "Presença confirmada";
  return "Aguardando sua confirmação";
}
