import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { Plus } from "lucide-react-native";
import { Text } from "../../components/ui/text";
import DefaultButton from "../../components/button/DefaultButton";
import ScheduleDatePicker from "../../components/schedule/ScheduleDatePicker";
import { useAuthStore } from "../../stores/useAuthStore";
import { useColors } from "../../theme/useColors";
import { getChurchDate } from "../../utils/monthlySchedule";
import {
  filterMonthlyPlans,
  formatScheduleDate,
  formatScheduleMonth,
  getNextParticipation,
  getOwnAssignment,
  participationLabel,
  type SchedulePeriod,
  type ScheduleView,
} from "../../utils/monthlySchedulePresentation";
import { getManageableMinistries } from "../../services/ministryService";
import {
  getMonthlyPlan,
  listMonthlyPlans,
  type MonthlyPlan,
} from "../../services/monthlyScheduleService";
import type { RootStackParamList } from "../../types/navigation";

const periods: { value: SchedulePeriod; label: string }[] = [
  { value: "upcoming", label: "Próximas" },
  { value: "past", label: "Anteriores" },
  { value: "day", label: "Dia" },
  { value: "week", label: "7 dias" },
  { value: "month", label: "Mês" },
];

export default function MonthlySchedulesScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const colors = useColors();
  const { session, profile, sessionRevision } = useAuthStore();
  const userId = session?.user.id ?? "";
  const [plans, setPlans] = useState<MonthlyPlan[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [canCreate, setCanCreate] = useState(false);
  const [view, setView] = useState<ScheduleView>("mine");
  const [period, setPeriod] = useState<SchedulePeriod>("upcoming");
  const [date, setDate] = useState(getChurchDate());
  const [calendarMonth, setCalendarMonth] = useState(date.slice(0, 7));
  const [periodOpen, setPeriodOpen] = useState(false);
  const revision = useRef(0);
  const owner = useRef<string | null>(null);
  const load = useCallback(async () => {
    const request = ++revision.current;
    if (!userId) {
      setPlans([]);
      setCanCreate(false);
      setLoading(false);
      return;
    }
    const isCurrent = () =>
      request === revision.current &&
      useAuthStore.getState().sessionRevision === sessionRevision;
    setLoading(true);
    setError(null);
    try {
      const [list, ministries] = await Promise.all([
        listMonthlyPlans(),
        getManageableMinistries({
          userId,
          isAdmin: profile?.id === userId && profile?.role === "admin",
        }),
      ]);
      if (!isCurrent()) return;
      setCanCreate(!ministries.error && !!ministries.data?.length);
      if (list.error) {
        setError(list.error);
        setLoading(false);
        return;
      }
      const summaries = list.data ?? [];
      const details = await Promise.all(
        summaries.map((plan) => getMonthlyPlan(plan.id)),
      );
      if (!isCurrent()) return;
      // Retain a previously loaded plan only while it remains in the authorized list.
      setPlans((previous) =>
        details.flatMap((result, index) => {
          if (result.data) return [result.data];
          const retained = previous.find(
            (plan) => plan.id === summaries[index].id,
          );
          return retained ? [{ ...retained, ...summaries[index] }] : [];
        }),
      );
      setError(
        details.find((result) => result.error)?.error ?? ministries.error,
      );
      setLoading(false);
    } catch {
      if (isCurrent()) {
        setError("Não foi possível conectar. Tente novamente.");
        setLoading(false);
      }
    }
  }, [sessionRevision, userId, profile?.id, profile?.role]);
  useFocusEffect(
    useCallback(() => {
      const currentOwner = `${sessionRevision}:${userId}`;
      if (owner.current !== currentOwner) {
        setPlans([]);
        setCanCreate(false);
        owner.current = currentOwner;
      }
      void load();
      return () => {
        revision.current++;
      };
    }, [load, sessionRevision, userId]),
  );

  const shown = filterMonthlyPlans(plans, {
    view,
    period,
    referenceDate: date,
    userId,
  });
  const shownOccurrences = shown
    .flatMap((plan) =>
      plan.occurrences.map((occurrence) => ({ plan, occurrence })),
    )
    .sort((a, b) =>
      `${a.occurrence.date}T${a.occurrence.time ?? "23:59"}`.localeCompare(
        `${b.occurrence.date}T${b.occurrence.time ?? "23:59"}`,
      ),
    );
  const next = getNextParticipation(plans, userId);
  const draftsCount = plans.filter(
    (plan) => plan.status === "draft" && plan.can_manage,
  ).length;
  const firstName =
    profile?.id === userId ? profile.full_name?.trim().split(/\s+/)[0] : null;
  const tabs: { value: ScheduleView; label: string }[] = [
    { value: "mine", label: "Minhas" },
    { value: "ministry", label: "Ministérios" },
    {
      value: "drafts",
      label: `Rascunhos${draftsCount ? ` · ${draftsCount}` : ""}`,
    },
  ];
  const referencePeriod = ["day", "week", "month"].includes(period);
  const openPlan = (planId: string, occurrenceId?: string) =>
    navigation.navigate("MonthlyPlan", {
      planId,
      ...(occurrenceId ? { occurrenceId } : {}),
    });
  return (
    <SafeAreaView className="flex-1 bg-background" edges={["left", "right"]}>
      <ScrollView
        contentContainerStyle={{
          padding: 20,
          paddingTop: 12,
          paddingBottom: 32,
          gap: 24,
        }}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => void load()}
            tintColor={colors.foreground}
          />
        }
      >
        <View className="gap-3">
          <Text className="text-muted-foreground">
            {firstName ? `Olá, ${firstName}.` : "Olá!"}
          </Text>
          <Text
            accessibilityRole="header"
            style={{
              fontSize: 34,
              lineHeight: 40,
              fontWeight: "800",
              letterSpacing: -1.1,
            }}
          >
            Servir começa{"\n"}com organização.
          </Text>
          <Text className="text-base text-muted-foreground">
            Sua equipe e seus próximos dias, aqui.
          </Text>
        </View>

        {next ? (
          <View
            testID="next-participation"
            className="rounded-2xl border border-primary-border bg-ink p-5 gap-5"
          >
            <Text
              style={{
                color: colors.highlight,
                fontSize: 11,
                fontWeight: "700",
                letterSpacing: 1.2,
              }}
            >
              SUA PRÓXIMA PARTICIPAÇÃO
            </Text>
            <View className="flex-row items-center gap-5">
              <View style={{ minWidth: 56, alignItems: "center" }}>
                <Text
                  style={{
                    color: colors.inkForeground,
                    fontSize: 42,
                    lineHeight: 48,
                    fontWeight: "500",
                  }}
                >
                  {next.occurrence.date.slice(8, 10)}
                </Text>
                <Text
                  style={{
                    color: colors.inkMuted,
                    fontSize: 11,
                    fontWeight: "600",
                    textTransform: "uppercase",
                  }}
                >
                  {new Intl.DateTimeFormat("pt-BR", {
                    timeZone: "UTC",
                    month: "short",
                    weekday: "short",
                  }).format(new Date(`${next.occurrence.date}T12:00:00Z`))}
                </Text>
              </View>
              <View className="flex-1 gap-1">
                <Text
                  style={{
                    color: colors.inkForeground,
                    fontSize: 19,
                    lineHeight: 25,
                    fontWeight: "700",
                  }}
                >
                  {next.occurrence.title || "Dia de servir"}
                </Text>
                <Text style={{ color: colors.inkMuted }}>
                  {next.plan.ministry_name} · {next.assignment.position_name}
                </Text>
                <Text style={{ color: colors.inkMuted }}>
                  {next.occurrence.time?.slice(0, 5) ?? "Horário a definir"} ·{" "}
                  {participationLabel(
                    next.assignment.status,
                    next.assignment.pending_swap_id,
                  )}
                </Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ver escala e confirmar"
              onPress={() => openPlan(next.plan.id, next.occurrence.id)}
              className="active:opacity-75"
              style={{
                minHeight: 48,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: colors.inkMuted,
                padding: 12,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ color: colors.inkForeground, fontWeight: "600" }}>
                {next.assignment.status === "confirmed"
                  ? "Ver minha escala →"
                  : "Ver escala e confirmar →"}
              </Text>
            </Pressable>
          </View>
        ) : !loading && !error ? (
          <View className="rounded-2xl border border-border bg-card p-5 gap-2">
            <Text className="font-semibold text-lg">
              Seus próximos dias de serviço
            </Text>
            <Text className="text-muted-foreground">
              Quando você estiver em uma escala publicada, sua próxima
              participação aparece aqui.
            </Text>
          </View>
        ) : null}

        {canCreate ? (
          <Pressable
            testID="create-monthly-schedule"
            accessibilityRole="button"
            accessibilityLabel="Criar escala mensal"
            onPress={() => navigation.navigate("CreateSchedule")}
            className="min-h-20 flex-row items-center justify-between gap-3 rounded-2xl border border-highlight bg-highlight p-5 active:bg-highlight-pressed"
          >
            <View className="flex-1 gap-1">
              <Text
                style={{
                  color: colors.highlightForeground,
                  fontSize: 18,
                  fontWeight: "700",
                }}
              >
                Criar escala
              </Text>
              <Text style={{ color: colors.highlightForeground }}>
                Organize os próximos dias
              </Text>
            </View>
            <View
              className="h-12 w-12 items-center justify-center rounded-full bg-ink"
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Plus size={26} strokeWidth={2.5} color={colors.highlight} />
            </View>
          </Pressable>
        ) : null}

        <View
          accessibilityRole="tablist"
          className="flex-row rounded-xl bg-secondary p-1 gap-1"
        >
          {tabs.map((tab) => (
            <Pressable
              key={tab.value}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: view === tab.value }}
              onPress={() => setView(tab.value)}
              style={{
                flex: 1,
                minHeight: 48,
                paddingVertical: 12,
                paddingHorizontal: 4,
                borderRadius: 9,
                justifyContent: "center",
                alignItems: "center",
                backgroundColor:
                  view === tab.value ? colors.ink : "transparent",
              }}
            >
              <Text
                style={{
                  color:
                    view === tab.value
                      ? colors.inkForeground
                      : colors.secondaryForeground,
                  fontSize: 13,
                  fontWeight: "600",
                  textAlign: "center",
                }}
              >
                {tab.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <View className="gap-3">
          <View className="flex-row justify-between items-center gap-3">
            <Text
              accessibilityRole="header"
              className="text-xl font-bold flex-1"
            >
              {view === "drafts"
                ? "Em construção"
                : period === "past"
                  ? "Escalas anteriores"
                  : "Suas escalas"}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Alterar período"
              accessibilityState={{ expanded: periodOpen }}
              onPress={() => setPeriodOpen(!periodOpen)}
              className="min-h-12 justify-center px-2"
            >
              <Text className="text-sm font-semibold">
                {periods.find((item) => item.value === period)?.label} ⌄
              </Text>
            </Pressable>
          </View>
          {referencePeriod ? (
            <Text className="text-sm text-muted-foreground">
              {period === "month"
                ? formatScheduleMonth(date)
                : formatScheduleDate(date)}
            </Text>
          ) : null}
          {periodOpen ? (
            <View className="rounded-2xl border border-border bg-card p-3 gap-4">
              <View className="flex-row flex-wrap gap-2">
                {periods.map((item) => (
                  <Pressable
                    key={item.value}
                    accessibilityRole="button"
                    accessibilityLabel={`Período: ${item.label}`}
                    accessibilityState={{ selected: period === item.value }}
                    onPress={() => {
                      setPeriod(item.value);
                      if (item.value === "upcoming" || item.value === "past")
                        setPeriodOpen(false);
                    }}
                    style={{
                      paddingHorizontal: 14,
                      paddingVertical: 12,
                      minHeight: 44,
                      borderRadius: 10,
                      backgroundColor:
                        period === item.value ? colors.ink : colors.secondary,
                    }}
                  >
                    <Text
                      style={{
                        color:
                          period === item.value
                            ? colors.inkForeground
                            : colors.secondaryForeground,
                      }}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              {referencePeriod ? (
                <>
                  <ScheduleDatePicker
                    month={calendarMonth}
                    dates={[date]}
                    onMonthChange={setCalendarMonth}
                    onDatesChange={(dates) => {
                      if (dates[0]) setDate(dates[0]);
                    }}
                    single
                    showSundayShortcut={false}
                  />
                  <DefaultButton
                    variant="outline"
                    onPress={() => setPeriodOpen(false)}
                  >
                    Aplicar período
                  </DefaultButton>
                </>
              ) : null}
            </View>
          ) : null}
        </View>

        {error ? (
          <View
            accessibilityLiveRegion="polite"
            className="rounded-xl border border-border bg-muted p-4 gap-3"
          >
            <Text>{error}</Text>
            {plans.length ? (
              <Text className="text-sm text-muted-foreground">
                Alguns dados podem estar desatualizados. Tente atualizar.
              </Text>
            ) : null}
            <DefaultButton
              variant="outline"
              isLoading={loading}
              onPress={() => void load()}
            >
              Tentar novamente
            </DefaultButton>
          </View>
        ) : null}
        {loading && !plans.length ? (
          <View className="items-center gap-3 py-6">
            <ActivityIndicator color={colors.foreground} />
            <Text className="text-muted-foreground">
              Buscando suas escalas…
            </Text>
          </View>
        ) : null}
        {!loading && !shown.length ? (
          <View className="rounded-2xl border border-border bg-card p-5 gap-2">
            <Text className="font-semibold">
              {view === "drafts"
                ? "Nenhum rascunho por aqui"
                : "Nenhuma escala neste período"}
            </Text>
            <Text className="text-muted-foreground">
              {view === "drafts"
                ? "Os rascunhos dos ministérios que você gerencia aparecem aqui."
                : "Experimente outro período ou veja as escalas dos ministérios."}
            </Text>
          </View>
        ) : null}

        <View className="gap-3">
          {view === "drafts"
            ? shown.map((plan) => (
                <Pressable
                  key={plan.id}
                  testID={`draft-${plan.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Continuar rascunho de ${plan.ministry_name}`}
                  onPress={() => openPlan(plan.id)}
                  className="rounded-2xl border border-border bg-card p-5 gap-3"
                >
                  <Text className="text-xs text-muted-foreground uppercase font-semibold">
                    {plan.ministry_name} /{" "}
                    {formatScheduleMonth(plan.reference_month)}
                  </Text>
                  <Text className="text-sm font-semibold">
                    Rascunho privado
                  </Text>
                  <Text className="text-xl font-bold">
                    Continue de onde parou
                  </Text>
                  <Text className="text-muted-foreground">
                    {plan.occurrences.length}{" "}
                    {plan.occurrences.length === 1
                      ? "dia selecionado"
                      : "dias selecionados"}{" "}
                    · equipe em montagem
                  </Text>
                  <Text className="font-semibold">Continuar →</Text>
                </Pressable>
              ))
            : shownOccurrences.map(({ plan, occurrence }) => {
                const own = getOwnAssignment(occurrence, userId);
                const highlighted = own && own.status !== "confirmed";
                return (
                  <Pressable
                    key={occurrence.id}
                    testID={`occurrence-${occurrence.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Abrir ${occurrence.title || "escala"}, ${formatScheduleDate(occurrence.date)}, ${plan.ministry_name}`}
                    onPress={() => openPlan(plan.id, occurrence.id)}
                    className="rounded-2xl border border-border bg-card p-5 gap-3"
                  >
                    <View className="flex-row flex-wrap justify-between items-center gap-2">
                      <Text className="text-xs text-muted-foreground uppercase font-semibold">
                        {plan.ministry_name}
                      </Text>
                      <View
                        style={{
                          borderRadius: 20,
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          backgroundColor: highlighted
                            ? colors.highlight
                            : colors.secondary,
                        }}
                      >
                        <Text
                          style={{
                            color: highlighted
                              ? colors.highlightForeground
                              : colors.secondaryForeground,
                            fontSize: 11,
                            fontWeight: "600",
                          }}
                        >
                          {own
                            ? participationLabel(
                                own.status,
                                own.pending_swap_id,
                              )
                            : "Publicada"}
                        </Text>
                      </View>
                    </View>
                    <Text className="text-xl font-bold">
                      {occurrence.title || "Dia de servir"}
                    </Text>
                    <Text className="text-muted-foreground">
                      {formatScheduleDate(occurrence.date)} ·{" "}
                      {occurrence.time?.slice(0, 5) ?? "Horário a definir"}
                    </Text>
                    <View className="flex-row flex-wrap justify-between items-center gap-2 pt-2">
                      <Text className="text-sm text-muted-foreground">
                        {
                          occurrence.assignments.filter(
                            (assignment) =>
                              !["declined", "swapped"].includes(
                                assignment.status,
                              ),
                          ).length
                        }{" "}
                        integrantes
                      </Text>
                      <Text className="text-sm font-semibold">
                        Ver equipe →
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
        </View>

        <View className="flex-row gap-3">
          {[
            { label: "Pedidos de troca", route: "MonthlySwaps" },
            { label: "Indisponibilidades", route: "BlockDatesScreen" },
          ].map((item) => (
            <Pressable
              key={item.route}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              onPress={() =>
                navigation.navigate(
                  item.route as "MonthlySwaps" | "BlockDatesScreen",
                )
              }
              className="flex-1 min-h-20 rounded-xl border border-border bg-card p-4 justify-center gap-2"
            >
              <Text style={{ fontSize: 20 }}>
                {item.route === "MonthlySwaps" ? "⇄" : "⊘"}
              </Text>
              <Text className="text-sm font-semibold">{item.label}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
