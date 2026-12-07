import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import {
  useFocusEffect,
  useIsFocused,
  useNavigation,
  usePreventRemove,
  useRoute,
  type RouteProp,
} from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import DefaultButton from "../../components/button/DefaultButton";
import MonthlyOccurrenceEditor from "../../components/schedule/MonthlyOccurrenceEditor";
import ScheduleWizardHeader from "../../components/schedule/ScheduleWizardHeader";
import ScheduleDatePicker from "../../components/schedule/ScheduleDatePicker";
import { Text } from "../../components/ui/text";
import {
  addMonthlyOccurrences,
  getMonthlyPlan,
  type MonthlyOccurrenceInput,
  type MonthlyPlan,
} from "../../services/monthlyScheduleService";
import { useAuthStore } from "../../stores/useAuthStore";
import { useColors } from "../../theme/useColors";
import type { RootStackParamList } from "../../types/navigation";
import { getChurchDate, getMonthDays } from "../../utils/monthlySchedule";
import { validateMonthlyInputs } from "../../utils/monthlyScheduleDraft";
import {
  formatScheduleDate,
  formatScheduleMonth,
} from "../../utils/monthlySchedulePresentation";

export default function AddMonthlyDaysScreen() {
  const { params } =
    useRoute<RouteProp<RootStackParamList, "AddMonthlyDays">>();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { sessionRevision } = useAuthStore();
  const colors = useColors();
  const focused = useIsFocused();
  const [plan, setPlan] = useState<MonthlyPlan | null>(null);
  const [inputs, setInputs] = useState<MonthlyOccurrenceInput[]>([]);
  const [selectedDate, setSelectedDate] = useState("");
  const [stage, setStage] = useState<"dates" | "teams" | "review">("teams");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsCheck, setNeedsCheck] = useState(false);
  const [duplicates, setDuplicates] = useState<string[]>([]);
  const [allowLeave, setAllowLeave] = useState(false);
  const [leaveAction, setLeaveAction] = useState<(() => void) | null>(null);
  const [dialog, setDialog] = useState<"copy" | "publish" | null>(null);
  const active = useRef(false),
    lock = useRef(false),
    visit = useRef(0);
  const initialized = useRef(false),
    saved = useRef(false),
    owner = useRef(sessionRevision);
  const inputsRef = useRef(inputs),
    planRef = useRef(plan),
    checkRef = useRef(needsCheck);
  const confirmation = useRef<{ revision: string; inputs: string } | null>(
    null,
  );
  inputsRef.current = inputs;
  planRef.current = plan;
  checkRef.current = needsCheck;
  const current = () =>
    active.current &&
    useAuthStore.getState().sessionRevision === sessionRevision;
  function finish() {
    setAllowLeave(true);
    setTimeout(() => {
      if (current())
        navigation.popTo("MonthlyOverview", { planId: params.planId });
    }, 0);
  }
  usePreventRemove(!allowLeave && (inputs.length > 0 || busy), ({ data }) => {
    if (!lock.current)
      setLeaveAction(() => () => navigation.dispatch(data.action));
  });
  const load = useCallback(async () => {
    const request = ++visit.current;
    setLoading(true);
    setError(null);
    try {
      const result = await getMonthlyPlan(params.planId);
      if (
        !active.current ||
        request !== visit.current ||
        useAuthStore.getState().sessionRevision !== sessionRevision
      )
        return;
      setPlan(result.data);
      planRef.current = result.data;
      if (!result.data) {
        setError(result.error || "Não foi possível abrir a escala.");
        return;
      }
      const loaded = result.data;
      if (!loaded.can_manage || loaded.status !== "published") {
        setError("Sem permissão para acrescentar dias nesta escala publicada.");
        return;
      }
      const existingDates = new Set(loaded.occurrences.map((day) => day.date));
      if (!initialized.current) {
        const allowed = new Set(
          getMonthDays(loaded.reference_month.slice(0, 7)).map(
            (day) => day.date,
          ),
        );
        const dates = [...new Set(params.dates)]
          .filter((date) => allowed.has(date) && date >= getChurchDate())
          .sort();
        const fresh = dates.filter((date) => !existingDates.has(date));
        const next = fresh.map((date) => ({
          date,
          time: null,
          title: null,
          notes: null,
          assignments: [],
        }));
        inputsRef.current = next;
        setInputs(next);
        setSelectedDate(fresh[0] || "");
        initialized.current = true;
        if (!fresh.length)
          setError(
            "Esses dias já estão na escala ou não estão mais disponíveis para inclusão. Confira o mês.",
          );
      } else {
        const included = inputsRef.current
          .filter((input) => existingDates.has(input.date))
          .map((input) => input.date);
        setDuplicates(included);
        if (included.length)
          setError(
            "Alguns dias selecionados já estão na escala. Confira o mês ou revise apenas os dias que faltam.",
          );
      }
      setNeedsCheck(false);
      checkRef.current = false;
      confirmation.current = null;
      setDialog(null);
    } catch {
      if (current() && request === visit.current)
        setError(
          "Não foi possível conectar. Suas equipes continuam nesta tela.",
        );
    } finally {
      if (current() && request === visit.current) setLoading(false);
    }
  }, [params.planId, params.dates, sessionRevision]);
  useFocusEffect(
    useCallback(() => {
      active.current = true;
      if (owner.current !== sessionRevision) {
        owner.current = sessionRevision;
        initialized.current = false;
        saved.current = false;
        planRef.current = null;
        inputsRef.current = [];
        setPlan(null);
        setInputs([]);
        setDuplicates([]);
      }
      setBusy(lock.current);
      if (saved.current) finish();
      else if (!planRef.current && !lock.current) void load();
      return () => {
        active.current = false;
        visit.current++;
      };
    }, [load, sessionRevision]),
  );
  const selected =
    inputs.find((input) => input.date === selectedDate) ?? inputs[0];
  const canEdit =
    !!plan?.can_manage && plan.status === "published" && !busy && !loading;
  function change(next: MonthlyOccurrenceInput) {
    if (!current() || lock.current || !canEdit || !selected) return;
    const updated = inputsRef.current.map((input) =>
      input.date === selected.date ? next : input,
    );
    inputsRef.current = updated;
    setInputs(updated);
    setError(null);
    setStage("teams");
    setDialog(null);
    confirmation.current = null;
  }
  function showPublication() {
    if (
      !current() ||
      !canEdit ||
      !plan ||
      needsCheck ||
      duplicates.length ||
      !inputs.length
    )
      return;
    const invalid = validateMonthlyInputs(
      inputsRef.current,
      plan.reference_month.slice(0, 7),
    );
    if (invalid) {
      setError(invalid);
      return;
    }
    confirmation.current = {
      revision: plan.revision,
      inputs: JSON.stringify(inputsRef.current),
    };
    setDialog("publish");
  }
  async function publish() {
    const loaded = planRef.current,
      token = confirmation.current;
    if (
      !current() ||
      lock.current ||
      checkRef.current ||
      !loaded ||
      !token ||
      token.revision !== loaded.revision ||
      token.inputs !== JSON.stringify(inputsRef.current)
    )
      return;
    lock.current = true;
    setBusy(true);
    setError(null);
    setDialog(null);
    confirmation.current = null;
    try {
      const result = await addMonthlyOccurrences(
        loaded.id,
        inputsRef.current,
        loaded.revision,
      );
      if (useAuthStore.getState().sessionRevision !== sessionRevision) return;
      if (result.error || result.data?.id !== loaded.id) {
        checkRef.current = true;
        setNeedsCheck(true);
        setError(
          `${result.error || "Não foi possível confirmar a inclusão."} Atualize os dados antes de tentar publicar novamente.`,
        );
        return;
      }
      saved.current = true;
      if (current()) finish();
    } catch {
      if (useAuthStore.getState().sessionRevision === sessionRevision) {
        checkRef.current = true;
        setNeedsCheck(true);
        setError(
          "Não foi possível confirmar a resposta. Confira os dados da escala antes de tentar novamente.",
        );
      }
    } finally {
      lock.current = false;
      if (useAuthStore.getState().sessionRevision === sessionRevision)
        setBusy(false);
    }
  }
  function keepNewDays() {
    const remaining = inputsRef.current.filter(
      (input) => !duplicates.includes(input.date),
    );
    inputsRef.current = remaining;
    setInputs(remaining);
    setDuplicates([]);
    setError(null);
    setStage("teams");
    confirmation.current = null;
  }
  function viewMonth() {
    if (inputsRef.current.some((input) => !duplicates.includes(input.date)))
      setLeaveAction(() => finish);
    else finish();
  }
  function changeDates(dates: string[]) {
    if (!canEdit || lock.current || !plan) return;
    const days = new Set(
      getMonthDays(plan.reference_month.slice(0, 7)).map((day) => day.date),
    );
    const existingDates = new Set(plan.occurrences.map((day) => day.date));
    const updated = [...new Set(dates)]
      .filter(
        (date) =>
          days.has(date) && date >= getChurchDate() && !existingDates.has(date),
      )
      .sort()
      .map(
        (date) =>
          inputsRef.current.find((input) => input.date === date) || {
            date,
            time: null,
            title: null,
            notes: null,
            assignments: [],
          },
      );
    inputsRef.current = updated;
    setInputs(updated);
    setError(null);
    setDuplicates([]);
    confirmation.current = null;
  }
  const notices = (input: MonthlyOccurrenceInput) =>
    plan?.warnings.filter(
      (warning) =>
        warning.date === input.date &&
        input.assignments.some((person) => person.user_id === warning.user_id),
    ) ?? [];
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.ink }}
      edges={["top", "left", "right"]}
    >
      <View className="flex-1 bg-background">
        {focused ? <StatusBar style="light" /> : null}
        <ScheduleWizardHeader
          title="Novos dias"
          step={stage === "dates" ? 0 : stage === "teams" ? 1 : 2}
          disabled={busy}
          onBack={() =>
            stage === "review"
              ? setStage("teams")
              : stage === "teams"
                ? setStage("dates")
                : navigation.goBack()
          }
        />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 20, gap: 20 }}
        >
          <Text className="text-3xl font-bold tracking-tight">
            {stage === "dates"
              ? "Escolha os dias novos."
              : stage === "teams"
                ? "Quem vai servir nos novos dias?"
                : "Confira o que vai entrar no mês."}
          </Text>
          {loading ? (
            <ActivityIndicator
              accessibilityLabel="Carregando escala"
              color={colors.foreground}
            />
          ) : null}
          {plan ? (
            <>
              <Text className="text-muted-foreground">
                {plan.ministry_name} ·{" "}
                {formatScheduleMonth(plan.reference_month)}
              </Text>
              <View className="rounded-xl bg-muted p-4">
                <Text>
                  {plan.occurrences.length} dias existentes serão mantidos com
                  suas equipes. Você está acrescentando {inputs.length}{" "}
                  {inputs.length === 1 ? "novo dia" : "novos dias"}.
                </Text>
              </View>
              {stage === "dates" ? (
                <ScheduleDatePicker
                  month={plan.reference_month.slice(0, 7)}
                  dates={inputs.map((input) => input.date)}
                  existingDates={plan.occurrences.map((input) => input.date)}
                  minimumDate={getChurchDate()}
                  maximumDate={
                    getMonthDays(plan.reference_month.slice(0, 7)).at(-1)?.date
                  }
                  disabled={!canEdit}
                  onDatesChange={changeDates}
                />
              ) : null}
              {stage === "teams" && selected && canEdit ? (
                <>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8 }}
                  >
                    {inputs.map((input) => (
                      <Pressable
                        key={input.date}
                        accessibilityRole="button"
                        accessibilityState={{
                          selected: input.date === selected.date,
                        }}
                        accessibilityLabel={`Montar ${formatScheduleDate(input.date)}`}
                        onPress={() => setSelectedDate(input.date)}
                        className="rounded-xl border border-border px-4 py-3"
                        style={{
                          backgroundColor:
                            input.date === selected.date
                              ? colors.ink
                              : colors.surface,
                        }}
                      >
                        <Text
                          style={{
                            color:
                              input.date === selected.date
                                ? colors.inkForeground
                                : colors.foreground,
                          }}
                        >
                          {input.date.slice(8)}/{input.date.slice(5, 7)}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                  <MonthlyOccurrenceEditor
                    key={selected.date}
                    value={selected}
                    plan={plan}
                    disabled={!canEdit}
                    onChange={change}
                  />
                  {inputs.length > 1 ? (
                    <DefaultButton
                      variant="outline"
                      onPress={() => setDialog("copy")}
                    >
                      Usar esta equipe nos outros dias novos
                    </DefaultButton>
                  ) : null}
                  {notices(selected).map((notice, index) => (
                    <Text
                      key={index}
                      className="text-warning"
                      accessibilityRole="alert"
                    >
                      {notice.message}
                    </Text>
                  ))}
                </>
              ) : stage === "review" ? (
                inputs.map((input) => (
                  <View
                    key={input.date}
                    className="gap-3 rounded-2xl border border-border bg-card p-4"
                  >
                    <Text className="text-lg font-semibold">
                      {formatScheduleDate(input.date)}
                    </Text>
                    <Text className="text-muted-foreground">
                      {input.time || "Horário a definir"}
                      {input.title ? ` · ${input.title}` : ""}
                    </Text>
                    {input.assignments.map((person) => (
                      <Text key={person.user_id}>
                        {plan.members.find(
                          (member) => member.user_id === person.user_id,
                        )?.full_name || "Integrante"}{" "}
                        ·{" "}
                        {plan.positions.find(
                          (position) => position.id === person.position_id,
                        )?.name || "Função"}
                      </Text>
                    ))}
                    {!input.assignments.length ? (
                      <Text className="text-muted-foreground">
                        Equipe ainda não definida. Nenhum integrante será
                        avisado deste dia.
                      </Text>
                    ) : null}
                    {input.notes ? <Text>{input.notes}</Text> : null}
                    {notices(input).map((notice, index) => (
                      <Text
                        key={index}
                        className="text-warning"
                        accessibilityRole="alert"
                      >
                        {notice.message}
                      </Text>
                    ))}
                  </View>
                ))
              ) : null}
            </>
          ) : null}
          {error ? (
            <Text accessibilityRole="alert" className="text-destructive">
              {error}
            </Text>
          ) : null}
          {duplicates.length && duplicates.length < inputs.length ? (
            <DefaultButton variant="outline" onPress={keepNewDays}>
              Revisar apenas os dias que faltam
            </DefaultButton>
          ) : null}
        </ScrollView>
        <SafeAreaView
          edges={["bottom"]}
          className="gap-3 border-t border-border bg-card px-5 pt-4 pb-4"
        >
          {needsCheck || !plan ? (
            <DefaultButton
              variant="outline"
              isLoading={loading}
              disabled={busy}
              onPress={() => void load()}
            >
              Atualizar dados da escala
            </DefaultButton>
          ) : null}
          {!inputs.length || duplicates.length ? (
            <DefaultButton
              variant="highlight"
              disabled={busy || loading}
              onPress={viewMonth}
            >
              Ver escala do mês
            </DefaultButton>
          ) : canEdit && !needsCheck ? (
            <>
              <Text className="text-center text-xs text-muted-foreground">
                {stage === "teams"
                  ? "Os dias novos ainda não foram publicados."
                  : "Apenas os integrantes dos novos dias serão avisados ao publicar."}
              </Text>
              <DefaultButton
                variant="highlight"
                onPress={
                  stage === "dates"
                    ? () => setStage("teams")
                    : stage === "teams"
                      ? () => {
                          const invalid = validateMonthlyInputs(
                            inputsRef.current,
                            plan!.reference_month.slice(0, 7),
                          );
                          if (invalid) setError(invalid);
                          else setStage("review");
                        }
                      : showPublication
                }
              >
                {stage === "dates"
                  ? "Montar equipes"
                  : stage === "teams"
                    ? "Revisar novos dias"
                    : `Publicar ${inputs.length} ${inputs.length === 1 ? "novo dia" : "novos dias"}`}
              </DefaultButton>
            </>
          ) : null}
        </SafeAreaView>
      </View>
      <Modal
        visible={!!dialog || !!leaveAction}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setDialog(null);
          setLeaveAction(null);
          confirmation.current = null;
        }}
      >
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            padding: 24,
            backgroundColor: colors.overlay,
          }}
        >
          <View className="gap-4 rounded-2xl bg-card p-5">
            <Text className="text-xl font-semibold">
              {leaveAction
                ? "Sair da preparação?"
                : dialog === "copy"
                  ? "Usar a mesma equipe?"
                  : "Adicionar os novos dias?"}
            </Text>
            <Text className="text-muted-foreground">
              {leaveAction
                ? "Há dias ou equipes preparados nesta tela que ainda não foram adicionados à escala."
                : dialog === "copy"
                  ? "Esta equipe será copiada somente para os outros dias novos. As equipes existentes no mês serão mantidas."
                  : "Os novos dias serão publicados juntos. Os dias e as equipes atuais serão mantidos."}
            </Text>
            <DefaultButton
              variant="highlight"
              disabled={busy}
              onPress={() => {
                if (lock.current) return;
                if (leaveAction) {
                  const action = leaveAction;
                  setAllowLeave(true);
                  setLeaveAction(null);
                  setTimeout(() => {
                    if (current()) action();
                  }, 0);
                } else if (dialog === "copy" && selected) {
                  const updated = inputsRef.current.map((input) => ({
                    ...input,
                    assignments: selected.assignments.map((person) => ({
                      ...person,
                    })),
                  }));
                  inputsRef.current = updated;
                  setInputs(updated);
                  setDialog(null);
                  confirmation.current = null;
                } else if (dialog === "publish") void publish();
              }}
            >
              {leaveAction
                ? "Descartar e sair"
                : dialog === "copy"
                  ? "Usar nos novos dias"
                  : "Adicionar e avisar equipe"}
            </DefaultButton>
            <DefaultButton
              variant="outline"
              disabled={busy}
              onPress={() => {
                setDialog(null);
                setLeaveAction(null);
                confirmation.current = null;
              }}
            >
              Continuar preparando
            </DefaultButton>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
