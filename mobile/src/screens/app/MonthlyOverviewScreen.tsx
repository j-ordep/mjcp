import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type RouteProp,
} from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import HeaderSecondary from "../../components/Header/HeaderSecondary";
import DefaultButton from "../../components/button/DefaultButton";
import { Text } from "../../components/ui/text";
import { useAuthStore } from "../../stores/useAuthStore";
import { useColors } from "../../theme/useColors";
import {
  getMonthlyPlan,
  type MonthlyPlan,
} from "../../services/monthlyScheduleService";
import { getChurchDate } from "../../utils/monthlySchedule";
import {
  formatScheduleDate,
  formatScheduleMonth,
  getOwnAssignment,
  participationLabel,
} from "../../utils/monthlySchedulePresentation";
import type { RootStackParamList } from "../../types/navigation";

export default function MonthlyOverviewScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {
    params: { planId },
  } = useRoute<RouteProp<RootStackParamList, "MonthlyOverview">>();
  const { session, sessionRevision } = useAuthStore();
  const userId = session?.user.id ?? "";
  const colors = useColors();
  const [plan, setPlan] = useState<MonthlyPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "mine">("all");
  const active = useRef(false);
  const revision = useRef(0);

  const load = useCallback(async () => {
    const request = ++revision.current;
    setPlan(null);
    setError(null);
    if (!userId) {
      setLoading(false);
      return;
    }
    const isCurrent = () =>
      active.current &&
      request === revision.current &&
      useAuthStore.getState().sessionRevision === sessionRevision &&
      useAuthStore.getState().session?.user.id === userId;
    setLoading(true);
    try {
      const result = await getMonthlyPlan(planId);
      if (!isCurrent()) return;
      if (result.error || !result.data) {
        setError(result.error ?? "Não foi possível encontrar esta escala.");
      } else {
        setPlan(result.data);
      }
      setLoading(false);
    } catch {
      if (isCurrent()) {
        setError("Não foi possível conectar. Tente novamente.");
        setLoading(false);
      }
    }
  }, [planId, sessionRevision, userId]);

  useFocusEffect(
    useCallback(() => {
      active.current = true;
      setFilter("all");
      void load();
      return () => {
        active.current = false;
        revision.current++;
      };
    }, [load]),
  );

  const today = getChurchDate();
  const ownDays =
    plan?.occurrences.filter((day) => getOwnAssignment(day, userId)).length ??
    0;
  const days = [...(plan?.occurrences ?? [])]
    .filter((day) => filter === "all" || getOwnAssignment(day, userId))
    .sort((a, b) =>
      `${a.date}T${a.time ?? "23:59"}`.localeCompare(
        `${b.date}T${b.time ?? "23:59"}`,
      ),
    );
  const canAdd =
    plan?.status === "published" &&
    plan.can_manage &&
    plan.reference_month.slice(0, 7) >= today.slice(0, 7);

  return (
    <SafeAreaView
      className="flex-1 bg-background"
      edges={["top", "left", "right"]}
    >
      <HeaderSecondary
        title="Escala mensal"
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 32, gap: 24 }}
      >
        {loading ? (
          <View className="items-center gap-3 py-8">
            <ActivityIndicator color={colors.foreground} />
            <Text className="text-muted-foreground">
              Buscando a escala do mês…
            </Text>
          </View>
        ) : error ? (
          <View className="gap-4 rounded-2xl border border-border bg-card p-5">
            <Text accessibilityRole="alert">{error}</Text>
            <DefaultButton variant="outline" onPress={() => void load()}>
              Tentar novamente
            </DefaultButton>
          </View>
        ) : plan ? (
          <>
            <View className="gap-4">
              <Text className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                Escala mensal
              </Text>
              <Text
                accessibilityRole="header"
                className="text-4xl font-bold capitalize"
              >
                {formatScheduleMonth(plan.reference_month)}
              </Text>
              <View className="flex-row flex-wrap items-center gap-3">
                <View className="rounded-full bg-ink px-4 py-2">
                  <Text className="font-semibold text-ink-foreground">
                    {plan.ministry_name}
                  </Text>
                </View>
                <Text className="text-sm text-muted-foreground">
                  {`${plan.occurrences.length} ${plan.occurrences.length === 1 ? "dia" : "dias"} · Você em ${ownDays}`}
                </Text>
              </View>
              {plan.reference_month.slice(0, 7) < today.slice(0, 7) ? (
                <Text className="text-sm text-muted-foreground">
                  Histórico de participação deste mês.
                </Text>
              ) : null}
            </View>
            {canAdd ? (
              <DefaultButton
                variant="highlight"
                onPress={() =>
                  navigation.navigate("CreateSchedule", {
                    ministryId: plan.ministry_id,
                    month: plan.reference_month.slice(0, 7),
                  })
                }
              >
                Adicionar dias
              </DefaultButton>
            ) : null}
            <View
              accessibilityRole="tablist"
              className="flex-row gap-1 rounded-xl bg-secondary p-1"
            >
              {(
                [
                  { value: "all", label: "Todos os dias" },
                  { value: "mine", label: "Com você" },
                ] as const
              ).map((item) => (
                <Pressable
                  key={item.value}
                  accessibilityRole="tab"
                  accessibilityLabel={item.label}
                  accessibilityState={{ selected: filter === item.value }}
                  onPress={() => setFilter(item.value)}
                  className={`min-h-12 flex-1 items-center justify-center rounded-lg px-3 py-3 ${filter === item.value ? "bg-ink" : "bg-secondary"}`}
                >
                  <Text
                    className={`text-center text-sm font-semibold ${filter === item.value ? "text-ink-foreground" : "text-secondary-foreground"}`}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <View className="gap-3">
              {days.map((day) => {
                const own = getOwnAssignment(day, userId);
                const historical = day.date < today;
                const people = new Set(
                  day.assignments
                    .filter(
                      (assignment) =>
                        !["declined", "swapped"].includes(assignment.status),
                    )
                    .map((assignment) => assignment.user_id),
                ).size;
                return (
                  <Pressable
                    key={day.id}
                    testID={`monthly-day-${day.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Abrir ${formatScheduleDate(day.date)}${own ? ", você participa" : ""}${historical ? ", realizado" : ""}`}
                    onPress={() =>
                      navigation.navigate("MonthlyPlan", {
                        planId: plan.id,
                        occurrenceId: day.id,
                      })
                    }
                    className={`flex-row items-center gap-4 rounded-2xl border bg-card p-4 active:bg-secondary ${own ? "border-highlight" : "border-border"}`}
                  >
                    <View
                      className={`min-h-16 min-w-14 items-center justify-center rounded-xl px-3 py-3 ${own ? "bg-highlight" : "bg-muted"}`}
                    >
                      <Text
                        className={`text-2xl font-bold ${own ? "text-highlight-foreground" : "text-foreground"}`}
                      >
                        {day.date.slice(8, 10)}
                      </Text>
                    </View>
                    <View className="flex-1 gap-2">
                      <Text className="font-bold capitalize">
                        {formatScheduleDate(day.date)}
                      </Text>
                      {day.title ? (
                        <Text className="text-sm">{day.title}</Text>
                      ) : null}
                      <Text className="text-sm text-muted-foreground">
                        {day.time?.slice(0, 5) ?? "Horário a definir"} ·{" "}
                        {people} {people === 1 ? "integrante" : "integrantes"}
                      </Text>
                      {historical ? (
                        <Text className="text-xs font-semibold text-muted-foreground">
                          Realizado
                        </Text>
                      ) : null}
                      {own ? (
                        <>
                          <View className="self-start rounded-lg bg-highlight px-2 py-1">
                            <Text className="text-sm font-semibold text-highlight-foreground">
                              Você · {own.position_name}
                            </Text>
                          </View>
                          <Text className="text-xs text-muted-foreground">
                            {participationLabel(
                              own.status,
                              own.pending_swap_id,
                            )}
                          </Text>
                        </>
                      ) : null}
                    </View>
                    <Text
                      className="text-2xl text-muted-foreground"
                      accessible={false}
                    >
                      ›
                    </Text>
                  </Pressable>
                );
              })}
              {!days.length ? (
                <View className="gap-2 rounded-2xl border border-border bg-card p-5">
                  <Text className="font-semibold">
                    {filter === "mine"
                      ? "Você não está escalado neste mês."
                      : "Nenhum dia nesta escala."}
                  </Text>
                  <Text className="text-sm text-muted-foreground">
                    {filter === "mine"
                      ? "Veja a programação completa em Todos os dias."
                      : "Os dias publicados aparecerão aqui."}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text className="text-center text-sm text-muted-foreground">
              Toque em um dia para ver a equipe.{"\n"}O dourado destaca a sua
              participação.
            </Text>
          </>
        ) : (
          <Text className="text-muted-foreground">
            Esta escala não está disponível.
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
