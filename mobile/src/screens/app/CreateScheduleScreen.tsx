import { StatusBar } from "expo-status-bar";
import {
  useFocusEffect,
  useIsFocused,
  useNavigation,
  usePreventRemove,
  useRoute,
  type RouteProp,
} from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Modal, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import DefaultButton from "../../components/button/DefaultButton";
import ScheduleDatePicker from "../../components/schedule/ScheduleDatePicker";
import ScheduleWizardHeader from "../../components/schedule/ScheduleWizardHeader";
import { SelectField } from "../../components/ui/select-field";
import { Text } from "../../components/ui/text";
import { getManageableMinistries } from "../../services/ministryService";
import {
  getMonthlyPlanForMonth,
  saveMonthlyDraft,
  type MonthlyPlan,
} from "../../services/monthlyScheduleService";
import { toMonthlyOccurrenceInput } from "../../utils/monthlyScheduleDraft";
import { formatScheduleMonth } from "../../utils/monthlySchedulePresentation";
import { useAuthStore } from "../../stores/useAuthStore";
import { useColors } from "../../theme/useColors";
import type { Ministry } from "../../types/models";
import type { RootStackParamList } from "../../types/navigation";
import { getChurchDate } from "../../utils/monthlySchedule";

export default function CreateScheduleScreen() {
  const colors = useColors();
  const focused = useIsFocused();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { profile, session, sessionRevision } = useAuthStore();
  const initial =
    useRoute<RouteProp<RootStackParamList, "CreateSchedule">>().params;
  const today = getChurchDate();
  const [month, setMonth] = useState(() => initial?.month || today.slice(0, 7));
  const [dates, setDates] = useState<string[]>([]);
  const [ministries, setMinistries] = useState<Ministry[]>([]);
  const [ministryId, setMinistryId] = useState<string | null>(
    initial?.ministryId ?? null,
  );
  const [existing, setExisting] = useState<MonthlyPlan | null>(null);
  const [checkedContext, setCheckedContext] = useState<string | null>(null);
  const [contextLoading, setContextLoading] = useState(false);
  const [contextError, setContextError] = useState<string | null>(null);
  const [contextAttempt, setContextAttempt] = useState(0);
  const contextRequest = useRef(0);
  const verifiedContextKey = useRef<string | null>(null);
  const canCreateRef = useRef(false);
  const selectedDatesRef = useRef<string[]>([]);
  const [loadedRevision, setLoadedRevision] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [allowLeave, setAllowLeave] = useState(false);
  const [discard, setDiscard] = useState<(() => void) | null>(null);
  const [changeContext, setChangeContext] = useState<(() => void) | null>(null);
  const active = useRef(false),
    requestRevision = useRef(0),
    saveLock = useRef(false);
  const owner = useRef({
    sessionRevision,
    ministryId: initial?.ministryId ?? null,
  });
  const saved = useRef<{ id: string; home: boolean } | null>(null);
  const prepared = useRef<{ id: string; dates: string[] } | null>(null);
  const isAdmin = profile?.role === "admin";
  const current = () =>
    active.current &&
    useAuthStore.getState().sessionRevision === sessionRevision;
  function finish(id: string, home: boolean) {
    setAllowLeave(true);
    setTimeout(() => {
      if (!current()) return;
      if (home) navigation.goBack();
      else navigation.replace("MonthlyPlan", { planId: id });
    }, 0);
  }
  function finishAdding(id: string, selected: string[]) {
    prepared.current = { id, dates: selected };
    setAllowLeave(true);
    setTimeout(() => {
      if (current())
        navigation.replace("AddMonthlyDays", { planId: id, dates: selected });
    }, 0);
  }
  function openExisting(plan: MonthlyPlan) {
    const action = () => {
      if (plan.status === "draft") finish(plan.id, false);
      else {
        setAllowLeave(true);
        setTimeout(() => {
          if (current())
            navigation.popTo("MonthlyOverview", { planId: plan.id });
        }, 0);
      }
    };
    if (selectedDates.length) setDiscard(() => action);
    else action();
  }
  usePreventRemove(!allowLeave && (dates.length > 0 || saving), ({ data }) => {
    if (!saveLock.current)
      setDiscard(() => () => navigation.dispatch(data.action));
  });
  const load = useCallback(async () => {
    canCreateRef.current = false;
    const request = ++requestRevision.current;
    const valid = () =>
      active.current &&
      request === requestRevision.current &&
      sessionRevision === useAuthStore.getState().sessionRevision;
    if (owner.current.sessionRevision !== sessionRevision) {
      owner.current = { sessionRevision, ministryId: null };
      saved.current = null;
      prepared.current = null;
      setDates([]);
      setMinistryId(null);
      setAllowLeave(false);
    }
    if (prepared.current) {
      finishAdding(prepared.current.id, prepared.current.dates);
      return;
    }
    if (saved.current) {
      finish(saved.current.id, saved.current.home);
      return;
    }
    setLoading(true);
    setSaving(saveLock.current);
    setError(null);
    setLoadedRevision(null);
    try {
      if (!session?.user.id) {
        if (valid()) setMinistries([]);
        return;
      }
      const result = await getManageableMinistries({
        userId: session.user.id,
        isAdmin,
      });
      if (!valid()) return;
      if (result.error) {
        setError("Não foi possível carregar os ministérios. Tente novamente.");
        setMinistries([]);
        return;
      }
      const available = (result.data ?? []).filter(
        (ministry) =>
          isAdmin || ("is_leader" in ministry && ministry.is_leader),
      );
      const previous = owner.current.ministryId;
      const next =
        available.length === 1
          ? available[0].id
          : available.some((ministry) => ministry.id === previous)
            ? previous
            : null;
      if (previous !== next) setDates([]);
      owner.current.ministryId = next;
      setMinistryId(next);
      setMinistries(available);
      setLoadedRevision(sessionRevision);
    } catch {
      if (valid())
        setError("Não foi possível carregar os ministérios. Tente novamente.");
    } finally {
      if (valid()) setLoading(false);
    }
  }, [session?.user.id, sessionRevision, isAdmin]);
  useFocusEffect(
    useCallback(() => {
      active.current = true;
      void load();
      return () => {
        active.current = false;
        requestRevision.current++;
      };
    }, [load]),
  );
  const contextKey = `${ministryId}:${month}:${sessionRevision}`;
  useFocusEffect(
    useCallback(() => {
      const request = ++contextRequest.current;
      verifiedContextKey.current = null;
      let visiting = true;
      setCheckedContext(null);
      setExisting(null);
      setContextError(null);
      if (!ministryId) {
        setContextLoading(false);
        return;
      }
      setContextLoading(true);
      void getMonthlyPlanForMonth(ministryId, month)
        .then((result) => {
          if (
            !visiting ||
            request !== contextRequest.current ||
            useAuthStore.getState().sessionRevision !== sessionRevision
          )
            return;
          setExisting(result.data);
          setContextError(result.error);
          setContextLoading(false);
          if (!result.error) {
            verifiedContextKey.current = contextKey;
            setCheckedContext(contextKey);
          }
        })
        .catch(() => {
          if (
            visiting &&
            request === contextRequest.current &&
            useAuthStore.getState().sessionRevision === sessionRevision
          ) {
            setContextLoading(false);
            setContextError(
              "Não foi possível verificar a escala deste mês. Tente novamente.",
            );
          }
        });
      return () => {
        visiting = false;
      };
    }, [ministryId, month, sessionRevision, contextAttempt]),
  );
  const planForMonth = checkedContext === contextKey ? existing : null;
  const existingDates =
    planForMonth?.occurrences.map((item) => item.date) ?? [];
  const selected = ministries.find((ministry) => ministry.id === ministryId);
  const expiredDraft =
    planForMonth?.status === "draft" &&
    existingDates.some((date) => date < today);
  const selectedDates = dates
    .filter(
      (date) =>
        date >= today &&
        date.startsWith(month) &&
        !existingDates.includes(date),
    )
    .sort();
  const canCreate =
    loadedRevision === sessionRevision &&
    !loading &&
    !!selected &&
    !saving &&
    checkedContext === contextKey &&
    (!planForMonth || planForMonth.can_manage) &&
    !expiredDraft;
  canCreateRef.current = canCreate;
  selectedDatesRef.current = selectedDates;
  function change(action: () => void) {
    if (saveLock.current) return;
    const apply = () => {
      verifiedContextKey.current = null;
      canCreateRef.current = false;
      action();
    };
    if (dates.length) setChangeContext(() => apply);
    else apply();
  }
  async function persist(home = false) {
    if (
      saveLock.current ||
      !current() ||
      !canCreate ||
      !canCreateRef.current ||
      verifiedContextKey.current !== contextKey ||
      selectedDates.join(",") !== selectedDatesRef.current.join(",") ||
      !ministryId ||
      !selectedDates.length ||
      prepared.current
    )
      return;
    if (saved.current) {
      finish(saved.current.id, home);
      return;
    }
    saveLock.current = true;
    setSaving(true);
    setError(null);
    const visit = requestRevision.current;
    try {
      if (planForMonth?.status === "published") {
        if (!home) finishAdding(planForMonth.id, selectedDates);
        return;
      }
      const result = await saveMonthlyDraft({
        planId: planForMonth?.id ?? null,
        ministryId,
        referenceMonth: `${month}-01`,
        revision: planForMonth?.revision,
        occurrences: [
          ...(planForMonth?.occurrences.map(toMonthlyOccurrenceInput) ?? []),
          ...selectedDates.map((date) => ({
            date,
            time: null,
            title: null,
            notes: null,
            assignments: [],
          })),
        ],
      });
      if (useAuthStore.getState().sessionRevision !== sessionRevision) return;
      if (result.data?.id) saved.current = { id: result.data.id, home };
      if (!active.current || requestRevision.current !== visit) return;
      if (result.error || !result.data?.id) {
        setError(result.error || "Não foi possível salvar o rascunho.");
        setCheckedContext(null);
        verifiedContextKey.current = null;
        canCreateRef.current = false;
        setContextError("Verifique a escala do mês antes de tentar novamente.");
      } else finish(result.data.id, home);
    } catch {
      if (current() && requestRevision.current === visit) {
        setError(
          "Não foi possível conectar. Seus dias continuam selecionados.",
        );
        setCheckedContext(null);
        verifiedContextKey.current = null;
        canCreateRef.current = false;
        setContextError("Verifique a escala do mês antes de tentar novamente.");
      }
    } finally {
      saveLock.current = false;
      if (current()) setSaving(false);
    }
  }
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.ink }}
      edges={["top", "left", "right"]}
    >
      <View className="flex-1 bg-background">
        {focused ? <StatusBar style="light" /> : null}
        <ScheduleWizardHeader
          title="Criar escala"
          step={0}
          onBack={() => navigation.goBack()}
          onSave={
            planForMonth?.status === "published"
              ? undefined
              : () => void persist(true)
          }
          disabled={saving}
        />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 20, gap: 20 }}
        >
          <View className="gap-2">
            <Text className="text-3xl font-bold tracking-tight">
              {planForMonth
                ? "Mais dias para o mesmo mês."
                : "Quando vamos servir?"}
            </Text>
            <Text className="text-base text-muted-foreground">
              {planForMonth
                ? "Escolha os novos dias. As equipes atuais serão mantidas."
                : "Selecione os dias da escala deste mês."}
            </Text>
          </View>
          {loading ? (
            <ActivityIndicator
              color={colors.foreground}
              accessibilityLabel="Carregando ministérios"
            />
          ) : null}
          {!loading && ministries.length > 0 ? (
            <>
              {ministries.length === 1 ? (
                <View
                  testID="fixed-ministry"
                  style={{
                    backgroundColor: colors.ink,
                    borderRadius: 16,
                    padding: 18,
                    gap: 6,
                  }}
                >
                  <Text
                    style={{
                      color: colors.inkForeground,
                      fontSize: 17,
                      fontWeight: "600",
                    }}
                  >
                    Escala de {selected?.name}
                  </Text>
                </View>
              ) : (
                <SelectField
                  label="Ministério"
                  value={ministryId}
                  disabled={saving}
                  options={ministries.map((ministry) => ({
                    value: ministry.id,
                    label: ministry.name,
                  }))}
                  onValueChange={(id) => {
                    if (
                      id !== ministryId &&
                      ministries.some((ministry) => ministry.id === id)
                    )
                      change(() => {
                        owner.current.ministryId = id;
                        setMinistryId(id);
                        setDates([]);
                      });
                  }}
                />
              )}
              {selected ? (
                <>
                  {contextLoading ? (
                    <ActivityIndicator
                      color={colors.foreground}
                      accessibilityLabel="Verificando escala do mês"
                    />
                  ) : planForMonth ? (
                    <View className="gap-2 rounded-2xl bg-ink p-4">
                      <Text
                        style={{
                          color: colors.inkForeground,
                          fontWeight: "700",
                        }}
                      >
                        {formatScheduleMonth(planForMonth.reference_month)} já
                        tem uma escala
                      </Text>
                      <Text style={{ color: colors.inkMuted }}>
                        {existingDates.length} dias já incluídos. Selecione
                        apenas os novos dias no calendário.
                      </Text>
                    </View>
                  ) : null}
                  <ScheduleDatePicker
                    key={`${month}-${!!changeContext}`}
                    month={month}
                    dates={selectedDates}
                    existingDates={existingDates}
                    minimumDate={today}
                    disabled={
                      saving || contextLoading || checkedContext !== contextKey
                    }
                    onDatesChange={(next) => {
                      if (!saveLock.current) {
                        setDates(next);
                        setError(null);
                      }
                    }}
                    onMonthChange={(next) =>
                      change(() => {
                        setMonth(next);
                        setDates([]);
                      })
                    }
                  />
                  {planForMonth ? (
                    <>
                      <Text className="text-sm text-muted-foreground">
                        Preto: dias já incluídos. Dourado: dias novos.
                      </Text>
                      {expiredDraft ? (
                        <Text className="text-warning">
                          Este rascunho contém dias encerrados. Abra a escala
                          para revisar esses dias antes de acrescentar outros.
                        </Text>
                      ) : null}
                      {!selectedDates.length || expiredDraft ? (
                        <DefaultButton
                          variant="outline"
                          onPress={() => openExisting(planForMonth)}
                        >
                          {planForMonth.status === "published"
                            ? "Ver escala do mês"
                            : "Continuar escala existente"}
                        </DefaultButton>
                      ) : null}
                    </>
                  ) : null}
                </>
              ) : null}
            </>
          ) : !loading && !error ? (
            <Text className="text-muted-foreground">
              Sem permissão para criar escala. É preciso ser admin ou líder de
              um ministério.
            </Text>
          ) : null}
          {error || contextError ? (
            <View className="gap-3">
              <Text accessibilityRole="alert" className="text-destructive">
                {error || contextError}
              </Text>
              {!loadedRevision ? (
                <DefaultButton variant="outline" onPress={() => void load()}>
                  Tentar novamente
                </DefaultButton>
              ) : null}
              {contextError ? (
                <DefaultButton
                  variant="outline"
                  onPress={() => {
                    setError(null);
                    setContextAttempt((value) => value + 1);
                  }}
                >
                  Verificar mês novamente
                </DefaultButton>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
        <SafeAreaView
          edges={["bottom"]}
          className="gap-3 border-t border-border bg-card px-5 pt-4 pb-4"
        >
          <Text className="text-center text-xs text-muted-foreground">
            {planForMonth?.status === "published"
              ? "Você vai montar e revisar somente os dias novos antes de publicá-los."
              : "Continuar guarda um rascunho privado. A equipe só será avisada na publicação."}
          </Text>
          <DefaultButton
            variant="highlight"
            isLoading={saving}
            disabled={!canCreate || !selectedDates.length}
            onPress={() => void persist()}
          >{`Montar equipes · ${selectedDates.length} ${selectedDates.length === 1 ? "dia" : "dias"}`}</DefaultButton>
        </SafeAreaView>
      </View>
      <Modal
        visible={!!discard || !!changeContext}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setDiscard(null);
          setChangeContext(null);
        }}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: colors.overlay,
            justifyContent: "center",
            padding: 24,
          }}
        >
          <View className="gap-4 rounded-2xl bg-card p-5">
            <Text className="text-xl font-semibold">
              {changeContext
                ? "Alterar mês ou ministério?"
                : "Sair da criação?"}
            </Text>
            <Text className="text-muted-foreground">
              {changeContext
                ? "Os dias selecionados serão limpos."
                : "Os dias selecionados ainda não foram salvos."}
            </Text>
            <DefaultButton
              variant="highlight"
              onPress={() => {
                if (saveLock.current) return;
                if (changeContext) {
                  const action = changeContext;
                  setChangeContext(null);
                  action();
                } else if (discard) {
                  const action = discard;
                  setAllowLeave(true);
                  setDiscard(null);
                  setTimeout(action, 0);
                }
              }}
            >
              {changeContext ? "Alterar e limpar dias" : "Descartar e sair"}
            </DefaultButton>
            <DefaultButton
              variant="outline"
              onPress={() => {
                setDiscard(null);
                setChangeContext(null);
              }}
            >
              Continuar criando
            </DefaultButton>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
