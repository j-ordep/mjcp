import { supabase } from "../lib/supabase";

export interface MonthlyAssignment {
  id: string; user_id: string; position_id: string; full_name: string; position_name: string;
  status: string; pending_swap_id: string | null; requester_user_id: string | null;
}
export interface MonthlyOccurrence {
  id: string; date: string; time: string | null; title: string | null; notes: string | null;
  assignments: MonthlyAssignment[];
}
export interface MonthlyPlanSummary {
  id: string; ministry_id: string; ministry_name: string; reference_month: string;
  status: "draft" | "published"; created_by_user_id: string; published_at: string | null; can_manage: boolean;
}
export interface MonthlyPlan extends MonthlyPlanSummary {
  revision: string;
  occurrences: MonthlyOccurrence[];
  members: { user_id: string; full_name: string; position_ids: string[] }[];
  positions: { id: string; name: string }[];
  warnings: { user_id: string; date: string; message: string; kind?: "blocked" | "conflict" }[];
}
export interface MonthlyOccurrenceInput {
  date: string; time: string | null; title: string | null; notes: string | null;
  assignments: { user_id: string; position_id: string }[];
}
export interface MonthlySwap {
  id: string; assignment_id: string; occurrence_id: string; plan_id: string;
  ministry_name: string; date: string; time: string | null; position_name: string;
  requester_name: string; reason: string | null; can_accept: boolean; can_cancel: boolean;
}

// Business errors use P0001; database diagnostics and SQL never enter the UI.
async function call<T>(name: string, args?: Record<string, unknown>): Promise<{ data: T | null; error: string | null }> {
  try {
    const { data, error } = await supabase.rpc(name, args);
    if (error) return { data: null, error: error.code === "P0001" ? error.message : "Não foi possível concluir. Verifique sua permissão e tente novamente." };
    if (data == null) return { data: null, error: "Não foi possível encontrar os dados solicitados." };
    return { data: data as T, error: null };
  } catch {
    return { data: null, error: "Não foi possível conectar. Tente novamente." };
  }
}
export const listMonthlyPlans = () => call<MonthlyPlanSummary[]>("monthly_schedule_list");
export const getMonthlyPlan = (id: string) => call<MonthlyPlan>("monthly_schedule_detail", { p_plan_id: id });
export async function getMonthlyPlanForMonth(ministryId: string, month: string) {
  const result = await call<{ plan: MonthlyPlan | null }>("monthly_schedule_context", { p_ministry_id: ministryId, p_reference_month: `${month}-01` });
  return { data: result.data?.plan ?? null, error: result.error };
}
export const addMonthlyOccurrences = (id: string, occurrences: MonthlyOccurrenceInput[], revision: string) =>
  call<MonthlyPlan>("monthly_schedule_add_occurrences", { p_plan_id: id, p_occurrences: occurrences, p_expected_revision: revision });
export const saveMonthlyDraft = (input: { planId: string | null; ministryId: string; referenceMonth: string; occurrences: MonthlyOccurrenceInput[]; revision?: string }) =>
  call<MonthlyPlan>("monthly_schedule_save_draft", { p_plan_id: input.planId, p_ministry_id: input.ministryId,
    p_reference_month: input.referenceMonth, p_occurrences: input.occurrences, p_expected_revision: input.revision ?? null });
export const publishMonthlyPlan = (id: string, revision: string) => call<MonthlyPlan>("monthly_schedule_publish", { p_plan_id: id, p_expected_revision: revision });
export const addMonthlyOccurrence = (id: string, input: MonthlyOccurrenceInput, revision: string) =>
  call<MonthlyPlan>("monthly_schedule_add_occurrence", { p_plan_id: id, p_date: input.date,
    p_time: input.time, p_title: input.title, p_notes: input.notes, p_assignments: input.assignments, p_expected_revision: revision });
export const saveMonthlyOccurrence = (id: string, input: MonthlyOccurrenceInput, revision: string) =>
  call<MonthlyPlan>("monthly_schedule_save_occurrence", { p_occurrence_id: id, p_date: input.date,
    p_time: input.time, p_title: input.title, p_notes: input.notes, p_assignments: input.assignments, p_expected_revision: revision });
export const participateMonthly = (assignmentId: string, action: "confirm" | "request_swap" | "cancel_swap", reason: string | null = null) =>
  call<{ ok: boolean }>("monthly_schedule_participate", { p_assignment_id: assignmentId, p_action: action, p_reason: reason });
export const listMonthlySwaps = () => call<MonthlySwap[]>("monthly_schedule_swaps");
export const acceptMonthlySwap = (id: string) => call<{ ok: boolean }>("monthly_schedule_accept_swap", { p_swap_id: id });
