import { useCallback, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { useFocusEffect, useNavigation, useRoute, usePreventRemove, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import HeaderSecondary from "../../components/Header/HeaderSecondary";
import MonthlyOccurrenceEditor from "../../components/schedule/MonthlyOccurrenceEditor";
import { Text } from "../../components/ui/text";
import { Input } from "../../components/ui/input";
import DefaultButton from "../../components/button/DefaultButton";
import { useAuthStore } from "../../stores/useAuthStore";
import { getChurchDate } from "../../utils/monthlySchedule";
import { getMonthlyPlan, saveMonthlyDraft, publishMonthlyPlan, saveMonthlyOccurrence, addMonthlyOccurrence, participateMonthly,
  type MonthlyPlan, type MonthlyOccurrenceInput } from "../../services/monthlyScheduleService";
import type { RootStackParamList } from "../../types/navigation";

export default function MonthlyPlanScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { params: { planId } } = useRoute<RouteProp<RootStackParamList, "MonthlyPlan">>();
  const { session, sessionRevision } = useAuthStore();
  const [plan, setPlan] = useState<MonthlyPlan | null>(null);
  const [draft, setDraft] = useState<Record<string, MonthlyOccurrenceInput>>({});
  const [removed, setRemoved] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mustReload, setMustReload] = useState(false);
  const [reason, setReason] = useState("");
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [discard, setDiscard] = useState<(() => void) | null>(null);
  const [newDate, setNewDate] = useState("");
  const active = useRef(false), lock = useRef(false), revision = useRef(0);
  const dirty = Object.keys(draft).length > 0 || removed.length > 0;
  const current = () => active.current && useAuthStore.getState().sessionRevision === sessionRevision;
  usePreventRemove(dirty || busy, ({ data }) => {
    if (!lock.current) setDiscard(() => () => navigation.dispatch(data.action));
  });
  const load = useCallback(async () => {
    const request = ++revision.current;
    const result = await getMonthlyPlan(planId);
    if (!active.current || request !== revision.current || useAuthStore.getState().sessionRevision !== sessionRevision) return;
    setPlan(result.data); setError(result.error); if (result.data) setMustReload(false);
  }, [planId, sessionRevision]);
  useFocusEffect(useCallback(() => {
    active.current = true; setBusy(lock.current); if (!dirty) void load();
    return () => { active.current = false; revision.current++; };
  }, [load, dirty]));
  async function mutate(work: () => Promise<{ data: unknown; error: string | null }>, clearDraft: boolean | string = false) {
    if (lock.current || !current() || mustReload) return;
    lock.current = true; setBusy(true); setError(null);
    revision.current++;
    const result = await work();
    if (useAuthStore.getState().sessionRevision !== sessionRevision) { lock.current = false; return; }
    if (result.error) { lock.current = false; setBusy(false); setError(result.error); return; }
    const returned = result.data as Partial<MonthlyPlan> | null;
    const refreshed = returned?.id === planId && Array.isArray(returned.occurrences) && typeof returned.revision === "string"
      ? { data: returned as MonthlyPlan, error: null } : await getMonthlyPlan(planId);
    revision.current++;
    lock.current = false;
    if (useAuthStore.getState().sessionRevision !== sessionRevision) return;
    if (refreshed.data) { setPlan(refreshed.data); setMustReload(false); }
    else { setMustReload(true); setError("Alteração salva. Recarregue a escala antes de continuar."); }
    if (clearDraft === true) { setDraft({}); setRemoved([]); }
    else if (typeof clearDraft === "string") setDraft((previous) => {
      const next = { ...previous }; delete next[clearDraft]; return next;
    });
    setConfirmPublish(false); setBusy(false);
  }
  function occurrenceInput(item: MonthlyPlan["occurrences"][number]): MonthlyOccurrenceInput {
    return { date: item.date, time: item.time?.slice(0, 5) ?? null, title: item.title, notes: item.notes,
      assignments: item.assignments.filter((assignment) => !["declined", "swapped"].includes(assignment.status))
        .map(({ user_id, position_id }) => ({ user_id, position_id })) };
  }
  const inputs = plan?.occurrences.filter((item) => !removed.includes(item.id)).map((item) => draft[item.id] ?? occurrenceInput(item)) ?? [];
  return <SafeAreaView className="flex-1 bg-background" edges={["top", "left", "right"]}>
    <HeaderSecondary title="Escala mensal" onBack={() => navigation.goBack()} />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 16 }}>
      {error ? <Text className="text-destructive">{error}</Text> : null}
      {!plan ? <DefaultButton onPress={() => void load()}>Carregar escala</DefaultButton> : <>
        <Text className="text-xl font-semibold">{plan.ministry_name} · {plan.reference_month.slice(0, 7)}</Text>
        <Text>{plan.status === "draft" ? "Rascunho privado · salvar não avisa a equipe" : "Publicada"}</Text>
        {plan.occurrences.filter((item) => !removed.includes(item.id)).map((item) => {
          const editable = plan.can_manage && item.date >= getChurchDate() && !mustReload;
          const mine = item.assignments.find((assignment) => assignment.user_id === session?.user.id && !["declined", "swapped"].includes(assignment.status));
          return <View key={item.id} className="gap-3 rounded-xl border border-border bg-card p-4">
            <Text className="text-lg font-semibold">{item.date.split("-").reverse().join("/")} {item.time?.slice(0, 5) ?? ""}</Text>
            {editable ? <MonthlyOccurrenceEditor value={draft[item.id] ?? occurrenceInput(item)} plan={plan}
              disabled={busy || (plan.status === "published" && dirty && !draft[item.id])}
              onChange={(value) => {
                if (lock.current || (plan.status === "published" && dirty && !draft[item.id])) return;
                setDraft((previous) => ({ ...previous, [item.id]: value }));
              }} /> : <>
              {item.title ? <Text>{item.title}</Text> : null}{item.notes ? <Text>{item.notes}</Text> : null}
              {item.assignments.filter((assignment) => !["declined", "swapped"].includes(assignment.status)).map((assignment) =>
                <Text key={assignment.id}>{assignment.full_name} · {assignment.position_name} · {assignment.status === "confirmed" ? "Confirmado" : "Pendente"}</Text>)}
            </>}
            {editable && plan.status === "published" ? <DefaultButton disabled={!draft[item.id]} isLoading={busy}
              onPress={() => void mutate(() => saveMonthlyOccurrence(item.id, draft[item.id], plan.revision), item.id)}>Salvar esta ocorrência</DefaultButton> : null}
            {plan.can_manage && plan.status === "draft" ? <DefaultButton variant="outline" disabled={busy}
              onPress={() => setRemoved((previous) => [...previous, item.id])}>Remover ocorrência do rascunho</DefaultButton> : null}
            {editable && plan.status === "draft" ? <DefaultButton variant="outline" disabled={busy}
              onPress={() => setDraft(Object.fromEntries(plan.occurrences.map((target) => [target.id, {
                ...(draft[target.id] ?? occurrenceInput(target)), assignments: (draft[item.id] ?? occurrenceInput(item)).assignments.map((assignment) => ({ ...assignment })),
              }])))}>Copiar equipe para todos os dias</DefaultButton> : null}
            {mine && plan.status === "published" && item.date >= getChurchDate() ? <>
              <Text>Sua participação: {mine.status === "confirmed" ? "confirmada" : "pendente"}</Text>
              <DefaultButton disabled={busy || dirty || mine.status === "confirmed" || !!mine.pending_swap_id}
                onPress={() => void mutate(() => participateMonthly(mine.id, "confirm"))}>Confirmar participação</DefaultButton>
              <Input label="Motivo da troca (opcional)" value={reason} maxLength={500} onChangeText={setReason} />
              <DefaultButton variant="outline" disabled={busy || dirty} onPress={() => void mutate(() => participateMonthly(mine.id,
                mine.pending_swap_id ? "cancel_swap" : "request_swap", reason || null))}>{mine.pending_swap_id ? "Cancelar pedido de troca" : "Pedir troca"}</DefaultButton>
            </> : null}
          </View>;
        })}
        {plan.can_manage ? <>
          <Input label="Adicionar outra data do mês" placeholder="AAAA-MM-DD" value={newDate} onChangeText={setNewDate} />
          <DefaultButton variant="outline" disabled={busy || dirty} onPress={() => {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate) || newDate.slice(0, 7) !== plan.reference_month.slice(0, 7)) { setError("Informe uma data deste mês."); return; }
            const occurrence = { date: newDate, time: null, title: null, notes: null, assignments: [] };
            void mutate(() => plan.status === "published" ? addMonthlyOccurrence(planId, occurrence, plan.revision) : saveMonthlyDraft({ planId, ministryId: plan.ministry_id, referenceMonth: plan.reference_month, revision: plan.revision,
              occurrences: [...inputs, occurrence] }), true);
          }}>Adicionar ocorrência</DefaultButton>
        </> : null}
        {plan.can_manage && plan.status === "draft" ? <>
          <DefaultButton isLoading={busy} disabled={!dirty} onPress={() => void mutate(() => saveMonthlyDraft({ planId,
            ministryId: plan.ministry_id, referenceMonth: plan.reference_month, revision: plan.revision, occurrences: inputs }), true)}>Salvar rascunho</DefaultButton>
          <DefaultButton disabled={busy || dirty} onPress={() => setConfirmPublish(true)}>Publicar mês</DefaultButton>
          {dirty ? <Text>Salve as alterações antes de publicar.</Text> : null}
          {confirmPublish ? <View className="gap-2"><Text>Publicar todas as ocorrências e avisar os integrantes?</Text>
            <DefaultButton disabled={busy || dirty} onPress={() => { if (!dirty) void mutate(() => publishMonthlyPlan(planId, plan.revision)); }}>Confirmar publicação</DefaultButton>
            <DefaultButton variant="outline" disabled={busy} onPress={() => setConfirmPublish(false)}>Voltar</DefaultButton></View> : null}
        </> : null}
        {plan.warnings.map((warning, index) => <Text key={index} className="text-warning">{warning.date}: {warning.message}</Text>)}
        <DefaultButton variant="outline" disabled={busy} onPress={() => { setDraft({}); setRemoved([]); void load(); }}>
          {dirty ? "Descartar alterações e recarregar" : "Recarregar escala"}
        </DefaultButton>
      </>}
      {discard ? <View className="gap-2"><Text>Descartar alterações não salvas?</Text>
        <DefaultButton onPress={() => { setDraft({}); setRemoved([]); const action = discard; setDiscard(null); setTimeout(action, 0); }}>Descartar</DefaultButton>
        <DefaultButton variant="outline" onPress={() => setDiscard(null)}>Continuar editando</DefaultButton></View> : null}
    </ScrollView>
  </SafeAreaView>;
}
