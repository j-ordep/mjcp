import { StatusBar } from "expo-status-bar";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import {
  useFocusEffect,
  useIsFocused,
  useNavigation,
  useRoute,
  usePreventRemove,
  type RouteProp,
} from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Check } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import ScheduleWizardHeader from "../../components/schedule/ScheduleWizardHeader";
import ScheduleDatePicker from "../../components/schedule/ScheduleDatePicker";
import MonthlyOccurrenceEditor from "../../components/schedule/MonthlyOccurrenceEditor";
import { Text } from "../../components/ui/text";
import { Input } from "../../components/ui/input";
import DefaultButton from "../../components/button/DefaultButton";
import { useAuthStore } from "../../stores/useAuthStore";
import { useColors } from "../../theme/useColors";
import { getChurchDate, getMonthDays } from "../../utils/monthlySchedule";
import {
  formatScheduleDate,
  formatScheduleMonth,
} from "../../utils/monthlySchedulePresentation";
import {
  toMonthlyOccurrenceInput,
  validateMonthlyInputs,
} from "../../utils/monthlyScheduleDraft";
import {
  getMonthlyPlan,
  saveMonthlyDraft,
  publishMonthlyPlan,
  saveMonthlyOccurrence,
  addMonthlyOccurrence,
  participateMonthly,
  type MonthlyPlan,
  type MonthlyOccurrenceInput,
} from "../../services/monthlyScheduleService";
import type { RootStackParamList } from "../../types/navigation";

type Stage = "dates" | "teams" | "review";
export default function MonthlyPlanScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {
    params: { planId, occurrenceId },
  } = useRoute<RouteProp<RootStackParamList, "MonthlyPlan">>();
  const { session, sessionRevision } = useAuthStore();
  const colors = useColors();
  const focused = useIsFocused();
  const [plan, setPlan] = useState<MonthlyPlan | null>(null);
  const [draft, setDraft] = useState<Record<string, MonthlyOccurrenceInput>>(
    {},
  );
  const [added, setAdded] = useState<Record<string, MonthlyOccurrenceInput>>(
    {},
  );
  const [removed, setRemoved] = useState<string[]>([]);
  const [stage, setStage] = useState<Stage>("teams");
  const [selectedId, setSelectedId] = useState<string | null>(
    occurrenceId ?? null,
  );
  const [editingPublished, setEditingPublished] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [mustReload, setMustReload] = useState(false);
  const [reason, setReason] = useState("");
  const [swapDialog, setSwapDialog] = useState(false);
  const [confirmationRevision, setConfirmationRevision] = useState<
    string | null
  >(null);
  const [copyFrom, setCopyFrom] = useState<string | null>(null);
  const [discard, setDiscard] = useState<(() => void) | null>(null);
  const [allowLeave, setAllowLeave] = useState(false);
  const [newDate, setNewDate] = useState("");
  const [addDateOpen, setAddDateOpen] = useState(false);
  const [publishedNow, setPublishedNow] = useState(false);
  const active = useRef(false),
    lock = useRef(false),
    revision = useRef(0);
  const dirty =
    Object.keys(draft).length > 0 ||
    removed.length > 0 ||
    Object.keys(added).length > 0;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const planRef = useRef(plan);
  planRef.current = plan;
  const current = () =>
    active.current &&
    useAuthStore.getState().sessionRevision === sessionRevision;
  usePreventRemove(!allowLeave && (dirty || busy), ({ data }) => {
    if (!lock.current) setDiscard(() => () => navigation.dispatch(data.action));
  });
  const load = useCallback(async () => {
    const request = ++revision.current;
    setLoading(true);
    setError(null);
    const result = await getMonthlyPlan(planId);
    if (
      !active.current ||
      request !== revision.current ||
      useAuthStore.getState().sessionRevision !== sessionRevision
    )
      return;
    setPlan(result.data);
    setError(result.error);
    setLoading(false);
    if (result.data) {
      setMustReload(false);
      setSelectedId((previous) =>
        result.data!.occurrences.some(
          (item) => item.id === (occurrenceId ?? previous),
        )
          ? (occurrenceId ?? previous)
          : (result.data!.occurrences.find(
              (item) => item.date >= getChurchDate(),
            )?.id ??
            result.data!.occurrences[0]?.id ??
            null),
      );
    }
  }, [planId, occurrenceId, sessionRevision]);
  useFocusEffect(
    useCallback(() => {
      active.current = true;
      setBusy(lock.current);
      if (!dirtyRef.current && !lock.current) void load();
      return () => {
        active.current = false;
        revision.current++;
      };
    }, [load]),
  );
  async function mutate(
    work: () => Promise<{ data: unknown; error: string | null }>,
    clearDraft: boolean | string = false,
  ): Promise<boolean> {
    if (lock.current || !current() || mustReload) return false;
    lock.current = true;
    setBusy(true);
    setError(null);
    revision.current++;
    try {
      const result = await work();
      if (useAuthStore.getState().sessionRevision !== sessionRevision)
        return false;
      if (result.error) {
        setError(result.error);
        return false;
      }
      const returned = result.data as Partial<MonthlyPlan> | null;
      const refreshed =
        returned?.id === planId &&
        Array.isArray(returned.occurrences) &&
        typeof returned.revision === "string"
          ? { data: returned as MonthlyPlan, error: null }
          : await getMonthlyPlan(planId);
      if (useAuthStore.getState().sessionRevision !== sessionRevision)
        return false;
      revision.current++;
      if (refreshed.data) {
        setPlan(refreshed.data);
        setMustReload(false);
      } else {
        setMustReload(true);
        setError("Alteração salva. Atualize os dados para continuar.");
      }
      if (clearDraft === true) {
        setDraft({});
        setRemoved([]);
        setAdded({});
      } else if (typeof clearDraft === "string")
        setDraft((previous) => {
          const next = { ...previous };
          delete next[clearDraft];
          return next;
        });
      setConfirmationRevision(null);
      return !!refreshed.data;
    } catch {
      if (useAuthStore.getState().sessionRevision === sessionRevision)
        setError(
          "Não foi possível conectar. Suas alterações continuam nesta tela.",
        );
      return false;
    } finally {
      lock.current = false;
      if (useAuthStore.getState().sessionRevision === sessionRevision)
        setBusy(false);
    }
  }
  const entries = plan
    ? [
        ...plan.occurrences
          .filter((item) => !removed.includes(item.id))
          .map((item) => ({
            key: item.id,
            input: draft[item.id] ?? toMonthlyOccurrenceInput(item),
            original: item,
          })),
        ...Object.entries(added).map(([key, input]) => ({
          key,
          input,
          original: undefined,
        })),
      ].sort((a, b) => a.input.date.localeCompare(b.input.date))
    : [];
  const selected =
    entries.find((entry) => entry.key === selectedId) ?? entries[0];
  const inputs = entries.map((entry) => entry.input);
  const isDraft = plan?.status === "draft";
  const canEdit = !!plan?.can_manage && !mustReload;
  const mine = selected?.original?.assignments.find(
    (assignment) =>
      assignment.user_id === session?.user.id &&
      !["declined", "swapped"].includes(assignment.status),
  );
  function update(key: string, value: MonthlyOccurrenceInput) {
    if (
      !current() ||
      lock.current ||
      !canEdit ||
      (!isDraft && dirty && !draft[key])
    )
      return;
    dirtyRef.current = true;
    setError(null);
    setConfirmationRevision(null);
    if (key.startsWith("new:"))
      setAdded((previous) => ({ ...previous, [key]: value }));
    else setDraft((previous) => ({ ...previous, [key]: value }));
  }
  function leave() {
    setAllowLeave(true);
    setTimeout(() => {
      if (current()) navigation.goBack();
    }, 0);
  }
  async function saveDraft(nextStage?: Stage, exit = false) {
    if (!plan || !isDraft || !canEdit || lock.current) return;
    const invalid = validateMonthlyInputs(
      inputs,
      plan.reference_month.slice(0, 7),
    );
    if (invalid) {
      setError(invalid);
      return;
    }
    if (!dirty) {
      if (nextStage) setStage(nextStage);
      if (exit) leave();
      return;
    }
    const ok = await mutate(
      () =>
        saveMonthlyDraft({
          planId,
          ministryId: plan.ministry_id,
          referenceMonth: plan.reference_month,
          revision: plan.revision,
          occurrences: inputs,
        }),
      true,
    );
    if (ok && current()) {
      if (nextStage) setStage(nextStage);
      if (exit) leave();
    }
  }
  function changeDates(dates: string[]) {
    if (!plan || lock.current || !canEdit) return;
    dirtyRef.current = true;
    const wanted = new Set(dates);
    setRemoved(
      plan.occurrences
        .filter((item) => !wanted.has(item.date))
        .map((item) => item.id),
    );
    setAdded((previous) =>
      Object.fromEntries(
        dates
          .filter(
            (date) => !plan.occurrences.some((item) => item.date === date),
          )
          .map((date) => {
            const key = `new:${date}`;
            return [
              key,
              previous[key] ?? {
                date,
                time: null,
                title: null,
                notes: null,
                assignments: [],
              },
            ];
          }),
      ),
    );
    setError(null);
    setConfirmationRevision(null);
  }
  function removeDay(key: string) {
    if (lock.current || !isDraft || !canEdit) return;
    dirtyRef.current = true;
    if (key.startsWith("new:"))
      setAdded((previous) => {
        const next = { ...previous };
        delete next[key];
        return next;
      });
    else setRemoved((previous) => [...previous, key]);
  }
  function reload() {
    if (lock.current) return;
    const action = () => {
      setDraft({});
      setAdded({});
      setRemoved([]);
      setEditingPublished(false);
      void load();
    };
    if (dirty) setDiscard(() => action);
    else action();
  }
  function roster(input: MonthlyOccurrenceInput) {
    return input.assignments.map((assignment) => {
      const saved = plan?.occurrences
        .flatMap((item) => item.assignments)
        .find((item) => item.user_id === assignment.user_id);
      return {
        ...assignment,
        name:
          plan?.members.find((member) => member.user_id === assignment.user_id)
            ?.full_name ||
          saved?.full_name ||
          "Integrante",
        position:
          plan?.positions.find(
            (position) => position.id === assignment.position_id,
          )?.name || "Função indisponível",
      };
    });
  }
  function reviewCards() {
    return entries.map(({ key, input }) => (
      <View
        key={key}
        className="gap-3 rounded-2xl border border-border bg-card p-4"
      >
        <View className="flex-row items-center justify-between gap-2">
          <Text className="flex-1 text-lg font-semibold">
            {formatScheduleDate(input.date)}
          </Text>
          <Text className="text-sm text-muted-foreground">
            {input.time || "Sem horário"}
          </Text>
        </View>
        {input.title ? (
          <Text className="font-semibold">{input.title}</Text>
        ) : null}
        {roster(input).map((person) => (
          <Text key={person.user_id} className="text-muted-foreground">
            {person.name} · {person.position}
          </Text>
        ))}
        {!input.assignments.length ? (
          <Text className="text-muted-foreground">
            Equipe ainda não definida.
          </Text>
        ) : null}
        {input.notes ? (
          <Text className="text-sm text-muted-foreground">{input.notes}</Text>
        ) : null}
        {plan?.warnings
          .filter((warning) => warning.date === input.date)
          .map((warning, index) => (
            <View
              key={index}
              className="gap-1 rounded-xl border border-border bg-muted p-3"
            >
              <Text className="text-sm font-semibold">
                {warning.kind === "conflict"
                  ? "Conflito de agenda neste dia"
                  : "Indisponibilidade informada"}
              </Text>
              <Text accessibilityRole="alert" className="text-sm text-warning">
                {warning.message}
              </Text>
            </View>
          ))}
        {canEdit && !publishedNow ? (
          <DefaultButton
            variant="outline"
            disabled={busy}
            onPress={() => {
              setSelectedId(key);
              setStage("teams");
            }}
          >
            Editar este dia
          </DefaultButton>
        ) : null}
      </View>
    ));
  }
  const next = selected
    ? entries[entries.findIndex((entry) => entry.key === selected.key) + 1]
    : undefined;
  const stageNumber = stage === "dates" ? 0 : stage === "teams" ? 1 : 2;
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.ink }}
      edges={["top", "left", "right"]}
    >
      <KeyboardAvoidingView
        className="flex-1 bg-background"
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {focused ? <StatusBar style="light" /> : null}
        <ScheduleWizardHeader
          title={
            publishedNow
              ? "Escala publicada"
              : isDraft
                ? "Criar escala"
                : "Escala mensal"
          }
          step={isDraft ? stageNumber : undefined}
          disabled={busy}
          onBack={() => {
            if (isDraft && stage === "review") setStage("teams");
            else if (isDraft && stage === "dates") setStage("teams");
            else navigation.goBack();
          }}
          onSave={
            isDraft && canEdit
              ? () => void saveDraft(undefined, true)
              : undefined
          }
        />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 20, gap: 20 }}
        >
          {loading ? (
            <ActivityIndicator
              accessibilityLabel="Carregando escala"
              color={colors.foreground}
            />
          ) : null}
          {!plan && !loading ? (
            <DefaultButton variant="outline" onPress={() => void load()}>
              Tentar novamente
            </DefaultButton>
          ) : null}
          {plan && publishedNow ? (
            <View className="gap-5">
              <View
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 32,
                  backgroundColor: colors.highlight,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Check size={30} color={colors.highlightForeground} />
              </View>
              <Text className="text-3xl font-bold">
                Escala pronta para a equipe.
              </Text>
              <Text className="text-muted-foreground">
                {plan.ministry_name} ·{" "}
                {formatScheduleMonth(plan.reference_month)}. As pessoas
                escaladas foram notificadas.
              </Text>
              {reviewCards()}
            </View>
          ) : plan ? (
            <>
              <View className="gap-2">
                <Text className="text-3xl font-bold tracking-tight">
                  {isDraft
                    ? stage === "dates"
                      ? "Ajuste os dias"
                      : stage === "teams"
                        ? "Monte as equipes"
                        : "Confira sua escala"
                    : plan.ministry_name}
                </Text>
                <Text className="text-base text-muted-foreground">
                  {isDraft
                    ? `${plan.ministry_name} · ${formatScheduleMonth(plan.reference_month)}`
                    : `${formatScheduleMonth(plan.reference_month)} · Publicada`}
                </Text>
                {isDraft ? (
                  <Text className="text-sm text-muted-foreground">
                    {stage === "teams"
                      ? "Um dia de cada vez. Você pode copiar a equipe para outras datas."
                      : stage === "review"
                        ? "Confira as pessoas e os dias antes de publicar."
                        : "Toque nas datas para incluir ou remover dias."}
                  </Text>
                ) : null}
              </View>
              {isDraft && stage === "dates" ? (
                <>
                  <ScheduleDatePicker
                    month={plan.reference_month.slice(0, 7)}
                    dates={inputs.map((input) => input.date)}
                    disabled={busy || !canEdit}
                    minimumDate={getChurchDate()}
                    maximumDate={
                      getMonthDays(plan.reference_month.slice(0, 7)).at(-1)
                        ?.date
                    }
                    onDatesChange={changeDates}
                  />
                  {entries.map((entry) => (
                    <View
                      key={entry.key}
                      className="gap-2 rounded-2xl border border-border p-4"
                    >
                      <Text>{formatScheduleDate(entry.input.date)}</Text>
                      <DefaultButton
                        variant="outline"
                        disabled={busy || !canEdit}
                        onPress={() => removeDay(entry.key)}
                      >
                        Remover este dia
                      </DefaultButton>
                    </View>
                  ))}
                </>
              ) : isDraft && stage === "review" ? (
                <>
                  {reviewCards()}
                  <Text className="text-sm text-muted-foreground">
                    Rascunho privado. Publicar torna os dias visíveis para o
                    ministério e avisa os integrantes escalados.
                  </Text>
                </>
              ) : (
                <>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 10, paddingVertical: 3 }}
                  >
                    {entries.map((entry) => (
                      <Pressable
                        key={entry.key}
                        disabled={
                          busy ||
                          (!isDraft && dirty && selected?.key !== entry.key)
                        }
                        accessibilityRole="button"
                        accessibilityLabel={`Abrir ${formatScheduleDate(entry.input.date)}`}
                        accessibilityState={{
                          selected: selected?.key === entry.key,
                        }}
                        onPress={() => {
                          if (
                            !current() ||
                            lock.current ||
                            entry.key === selected?.key ||
                            (!isDraft && dirtyRef.current)
                          )
                            return;
                          setSelectedId(entry.key);
                          setEditingPublished(false);
                          setReason("");
                        }}
                        style={{
                          minWidth: 90,
                          minHeight: 82,
                          borderRadius: 16,
                          borderWidth: 1,
                          padding: 12,
                          gap: 7,
                          alignItems: "center",
                          backgroundColor:
                            selected?.key === entry.key
                              ? colors.ink
                              : colors.surface,
                          borderColor:
                            selected?.key === entry.key
                              ? colors.ink
                              : colors.border,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            color:
                              selected?.key === entry.key
                                ? colors.inkMuted
                                : colors.mutedForeground,
                          }}
                        >
                          {formatScheduleDate(entry.input.date).split(",")[0]}
                        </Text>
                        <Text
                          style={{
                            fontSize: 23,
                            fontWeight: "600",
                            color:
                              selected?.key === entry.key
                                ? colors.inkForeground
                                : colors.foreground,
                          }}
                        >
                          {entry.input.date.slice(8)}
                        </Text>
                        <Text
                          style={{
                            fontSize: 11,
                            color:
                              selected?.key === entry.key
                                ? colors.inkMuted
                                : colors.mutedForeground,
                          }}
                        >
                          {entry.input.assignments.length} pessoas
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                  {!entries.length ? (
                    <Text className="text-muted-foreground">
                      Nenhum dia neste rascunho. Inclua uma data para continuar.
                    </Text>
                  ) : null}
                  {selected ? (
                    <View className="gap-4">
                      {!isDraft ? (
                        <View
                          style={{
                            padding: 20,
                            backgroundColor: colors.ink,
                            borderRadius: 20,
                            gap: 10,
                          }}
                        >
                          <Text
                            style={{ fontSize: 12, color: colors.highlight }}
                          >
                            PUBLICADA
                          </Text>
                          <Text
                            style={{
                              fontSize: 24,
                              fontWeight: "600",
                              color: colors.inkForeground,
                            }}
                          >
                            {selected.input.title ||
                              formatScheduleDate(selected.input.date)}
                          </Text>
                          <Text style={{ color: colors.inkMuted }}>
                            {formatScheduleDate(selected.input.date)} ·{" "}
                            {selected.input.time || "Sem horário definido"}
                          </Text>
                        </View>
                      ) : (
                        <Text className="text-xl font-semibold">
                          {formatScheduleDate(selected.input.date)}
                        </Text>
                      )}
                      {canEdit &&
                      selected.input.date >= getChurchDate() &&
                      (isDraft || editingPublished) ? (
                        <MonthlyOccurrenceEditor
                          key={selected.key}
                          value={selected.input}
                          plan={plan}
                          disabled={busy}
                          allowDateChange={!isDraft}
                          onChange={(value) => update(selected.key, value)}
                        />
                      ) : (
                        <View className="gap-4">
                          <Text className="text-lg font-semibold">
                            Equipe deste dia
                          </Text>
                          {roster(selected.input).map((person) => (
                            <View
                              key={person.user_id}
                              className="gap-1 border-b border-border py-3"
                            >
                              <Text className="font-semibold">
                                {person.name}
                              </Text>
                              <Text className="text-sm text-muted-foreground">
                                {person.position} ·{" "}
                                {selected.original?.assignments.find(
                                  (item) => item.user_id === person.user_id,
                                )?.status === "confirmed"
                                  ? "Confirmado"
                                  : "Pendente"}
                              </Text>
                            </View>
                          ))}
                          {!selected.input.assignments.length ? (
                            <Text className="text-muted-foreground">
                              Equipe ainda não definida.
                            </Text>
                          ) : null}
                          {selected.input.notes ? (
                            <Text className="text-muted-foreground">
                              {selected.input.notes}
                            </Text>
                          ) : null}
                        </View>
                      )}
                      {isDraft && canEdit ? (
                        <>
                          <DefaultButton
                            variant="outline"
                            disabled={busy || entries.length < 2}
                            onPress={() => setCopyFrom(selected.key)}
                          >
                            Copiar equipe para outros dias
                          </DefaultButton>
                          <DefaultButton
                            variant="outline"
                            disabled={busy}
                            onPress={() => removeDay(selected.key)}
                          >
                            Remover este dia
                          </DefaultButton>
                        </>
                      ) : canEdit && selected.input.date >= getChurchDate() ? (
                        editingPublished ? (
                          <>
                            <DefaultButton
                              variant="highlight"
                              isLoading={busy}
                              disabled={!draft[selected.key]}
                              onPress={() => {
                                const invalid = validateMonthlyInputs(
                                  [selected.input],
                                  plan.reference_month.slice(0, 7),
                                );
                                if (invalid) {
                                  setError(invalid);
                                  return;
                                }
                                void mutate(
                                  () =>
                                    saveMonthlyOccurrence(
                                      selected.key,
                                      selected.input,
                                      plan.revision,
                                    ),
                                  selected.key,
                                ).then((ok) => {
                                  if (ok) setEditingPublished(false);
                                });
                              }}
                            >
                              Salvar alterações deste dia
                            </DefaultButton>
                          </>
                        ) : (
                          <DefaultButton
                            variant="outline"
                            disabled={busy || dirty}
                            onPress={() => setEditingPublished(true)}
                          >
                            Editar equipe e detalhes
                          </DefaultButton>
                        )
                      ) : null}
                      {!isDraft &&
                      mine &&
                      selected.input.date >= getChurchDate() ? (
                        <View className="gap-3 rounded-2xl border border-border p-4">
                          <Text className="font-semibold">
                            Sua participação:{" "}
                            {mine.status === "confirmed"
                              ? "confirmada"
                              : "pendente"}
                          </Text>
                          <DefaultButton
                            variant="highlight"
                            disabled={
                              busy ||
                              dirty ||
                              mine.status === "confirmed" ||
                              !!mine.pending_swap_id
                            }
                            onPress={() => {
                              if (!dirty)
                                void mutate(() =>
                                  participateMonthly(mine.id, "confirm"),
                                );
                            }}
                          >
                            Confirmar minha presença
                          </DefaultButton>
                          <DefaultButton
                            variant="outline"
                            disabled={busy || dirty}
                            onPress={() => {
                              if (mine.pending_swap_id)
                                void mutate(() =>
                                  participateMonthly(mine.id, "cancel_swap"),
                                );
                              else {
                                setReason("");
                                setSwapDialog(true);
                              }
                            }}
                          >
                            {mine.pending_swap_id
                              ? "Cancelar pedido de troca"
                              : "Preciso de uma troca"}
                          </DefaultButton>
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                  {isDraft ? (
                    <DefaultButton
                      variant="outline"
                      disabled={busy || !canEdit}
                      onPress={() => setStage("dates")}
                    >
                      Alterar dias da escala
                    </DefaultButton>
                  ) : canEdit ? (
                    <DefaultButton
                      variant="outline"
                      disabled={busy || dirty}
                      onPress={() => {
                        setNewDate("");
                        setAddDateOpen(true);
                      }}
                    >
                      Adicionar outro dia
                    </DefaultButton>
                  ) : null}
                </>
              )}
              {plan.warnings
                .filter(
                  (warning) =>
                    warning.date === selected?.input.date && !isDraft,
                )
                .map((warning, index) => (
                  <Text key={index} className="text-warning">
                    {warning.message}
                  </Text>
                ))}
            </>
          ) : null}
        </ScrollView>
        <SafeAreaView
          edges={["bottom"]}
          className="gap-3 border-t border-border bg-card px-5 pt-4 pb-4"
        >
          {error ? (
            <>
              <Text
                accessibilityRole="alert"
                className="text-sm text-destructive"
              >
                {error}
              </Text>
              {plan ? (
                <DefaultButton
                  variant="outline"
                  disabled={busy || loading}
                  onPress={reload}
                >
                  Atualizar dados
                </DefaultButton>
              ) : null}
            </>
          ) : null}
          {publishedNow ? (
            <DefaultButton variant="highlight" onPress={leave}>
              Voltar às minhas escalas
            </DefaultButton>
          ) : plan && isDraft && canEdit ? (
            <>
              {stage === "teams" ? (
                <Text className="text-center text-xs text-muted-foreground">
                  {
                    entries.filter(
                      (entry) => entry.input.assignments.length > 0,
                    ).length
                  }{" "}
                  de {entries.length} dias com equipe. Ir à revisão salva o
                  rascunho.
                </Text>
              ) : null}
              <DefaultButton
                variant="highlight"
                isLoading={busy}
                disabled={!entries.length || (stage === "review" && dirty)}
                onPress={() => {
                  if (lock.current) return;
                  if (stage === "dates") {
                    setStage("teams");
                    return;
                  }
                  if (stage === "review") {
                    if (!dirty) setConfirmationRevision(plan.revision);
                    return;
                  }
                  if (next) setSelectedId(next.key);
                  else void saveDraft("review");
                }}
              >
                {stage === "dates"
                  ? "Montar equipes"
                  : stage === "review"
                    ? "Publicar escala"
                    : next
                      ? "Próximo dia"
                      : "Revisar escala"}
              </DefaultButton>
              {stage === "teams" && next ? (
                <DefaultButton
                  variant="outline"
                  disabled={busy || !entries.length}
                  onPress={() => void saveDraft("review")}
                >
                  Ir para revisão
                </DefaultButton>
              ) : null}
              {stage === "review" ? (
                <DefaultButton
                  variant="outline"
                  disabled={busy}
                  onPress={() => void saveDraft(undefined, true)}
                >
                  Salvar rascunho e sair
                </DefaultButton>
              ) : null}
            </>
          ) : !busy ? (
            <DefaultButton
              variant="outline"
              onPress={() => navigation.goBack()}
            >
              Voltar às escalas
            </DefaultButton>
          ) : null}
        </SafeAreaView>
      </KeyboardAvoidingView>
      <Modal
        visible={
          confirmationRevision !== null ||
          copyFrom !== null ||
          !!discard ||
          swapDialog ||
          addDateOpen
        }
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!lock.current) {
            setConfirmationRevision(null);
            setCopyFrom(null);
            setDiscard(null);
            setSwapDialog(false);
            setAddDateOpen(false);
          }
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={{
            flex: 1,
            padding: 20,
            backgroundColor: colors.overlay,
            justifyContent: "center",
          }}
        >
          <SafeAreaView
            edges={["bottom", "top"]}
            style={{
              maxHeight: "90%",
              padding: 20,
              borderRadius: 24,
              backgroundColor: colors.surface,
            }}
          >
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: 16 }}
            >
              {confirmationRevision !== null ? (
                <>
                  <Text className="text-xl font-semibold">
                    Publicar esta escala?
                  </Text>
                  <Text className="text-muted-foreground">
                    Os {entries.length} dias ficarão visíveis para o ministério
                    e os integrantes escalados serão notificados.
                  </Text>
                  <DefaultButton
                    variant="highlight"
                    isLoading={busy}
                    disabled={dirty || confirmationRevision !== plan?.revision}
                    onPress={() => {
                      if (
                        !plan ||
                        dirtyRef.current ||
                        confirmationRevision !== planRef.current?.revision ||
                        lock.current
                      )
                        return;
                      void mutate(() =>
                        publishMonthlyPlan(planId, plan.revision),
                      ).then((ok) => {
                        if (ok && current()) setPublishedNow(true);
                      });
                    }}
                  >
                    Confirmar publicação
                  </DefaultButton>
                  <DefaultButton
                    variant="outline"
                    disabled={busy}
                    onPress={() => setConfirmationRevision(null)}
                  >
                    Continuar revisando
                  </DefaultButton>
                </>
              ) : copyFrom !== null ? (
                <>
                  <Text className="text-xl font-semibold">
                    Copiar esta equipe?
                  </Text>
                  <Text className="text-muted-foreground">
                    A equipe deste dia substituirá a dos outros dias futuros
                    selecionados. Você pode ajustar as exceções depois.
                  </Text>
                  <DefaultButton
                    variant="highlight"
                    disabled={busy}
                    onPress={() => {
                      if (lock.current || !canEdit || !isDraft) return;
                      const source = entries.find(
                        (entry) => entry.key === copyFrom,
                      );
                      if (source)
                        entries
                          .filter(
                            (entry) => entry.input.date >= getChurchDate(),
                          )
                          .forEach((entry) =>
                            update(entry.key, {
                              ...entry.input,
                              assignments: source.input.assignments.map(
                                (person) => ({ ...person }),
                              ),
                            }),
                          );
                      setCopyFrom(null);
                    }}
                  >
                    Copiar para os outros dias
                  </DefaultButton>
                  <DefaultButton
                    variant="outline"
                    onPress={() => setCopyFrom(null)}
                  >
                    Cancelar
                  </DefaultButton>
                </>
              ) : discard ? (
                <>
                  <Text className="text-xl font-semibold">
                    Descartar alterações não salvas?
                  </Text>
                  <Text className="text-muted-foreground">
                    As alterações feitas nesta visita serão perdidas.
                  </Text>
                  <DefaultButton
                    variant="highlight"
                    onPress={() => {
                      if (lock.current) return;
                      const action = discard;
                      setDraft({});
                      setAdded({});
                      setRemoved([]);
                      setAllowLeave(true);
                      setDiscard(null);
                      setTimeout(() => {
                        if (current()) {
                          action();
                          setAllowLeave(false);
                        }
                      }, 0);
                    }}
                  >
                    Descartar alterações
                  </DefaultButton>
                  <DefaultButton
                    variant="outline"
                    onPress={() => setDiscard(null)}
                  >
                    Continuar editando
                  </DefaultButton>
                </>
              ) : swapDialog && mine ? (
                <>
                  <Text className="text-xl font-semibold">Pedir uma troca</Text>
                  <Input
                    label="Motivo (opcional)"
                    value={reason}
                    maxLength={500}
                    multiline
                    editable={!busy}
                    onChangeText={setReason}
                  />
                  <DefaultButton
                    variant="highlight"
                    isLoading={busy}
                    disabled={dirty}
                    onPress={() => {
                      if (!dirty)
                        void mutate(() =>
                          participateMonthly(
                            mine.id,
                            "request_swap",
                            reason || null,
                          ),
                        ).then((ok) => {
                          if (ok) setSwapDialog(false);
                        });
                    }}
                  >
                    Enviar pedido de troca
                  </DefaultButton>
                  <DefaultButton
                    variant="outline"
                    disabled={busy}
                    onPress={() => setSwapDialog(false)}
                  >
                    Cancelar
                  </DefaultButton>
                </>
              ) : addDateOpen && plan ? (
                <>
                  <Text className="text-xl font-semibold">
                    Adicionar outro dia
                  </Text>
                  <ScheduleDatePicker
                    month={plan.reference_month.slice(0, 7)}
                    dates={newDate ? [newDate] : []}
                    single
                    showSundayShortcut={false}
                    disabled={busy}
                    minimumDate={getChurchDate()}
                    maximumDate={
                      getMonthDays(plan.reference_month.slice(0, 7)).at(-1)
                        ?.date
                    }
                    onDatesChange={([date]) => setNewDate(date)}
                  />
                  <DefaultButton
                    variant="highlight"
                    isLoading={busy}
                    disabled={!newDate || dirty}
                    onPress={() => {
                      if (dirty || lock.current) return;
                      if (
                        plan.occurrences.some((item) => item.date === newDate)
                      ) {
                        setError("Este dia já faz parte da escala.");
                        setAddDateOpen(false);
                        return;
                      }
                      const value = {
                        date: newDate,
                        time: null,
                        title: null,
                        notes: null,
                        assignments: [],
                      };
                      const invalid = validateMonthlyInputs(
                        [value],
                        plan.reference_month.slice(0, 7),
                      );
                      if (invalid) {
                        setError(invalid);
                        return;
                      }
                      void mutate(() =>
                        addMonthlyOccurrence(planId, value, plan.revision),
                      ).then((ok) => {
                        if (ok) {
                          setAddDateOpen(false);
                          setNewDate("");
                        }
                      });
                    }}
                  >
                    Adicionar dia
                  </DefaultButton>
                  <DefaultButton
                    variant="outline"
                    disabled={busy}
                    onPress={() => setAddDateOpen(false)}
                  >
                    Cancelar
                  </DefaultButton>
                </>
              ) : null}
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}
