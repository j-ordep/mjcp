import { useCallback, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { Text } from "../../components/ui/text";
import { Input } from "../../components/ui/input";
import { SelectField } from "../../components/ui/select-field";
import DefaultButton from "../../components/button/DefaultButton";
import { useAuthStore } from "../../stores/useAuthStore";
import { getChurchDate } from "../../utils/monthlySchedule";
import { getManageableMinistries } from "../../services/ministryService";
import { getMonthlyPlan, listMonthlyPlans, type MonthlyPlan } from "../../services/monthlyScheduleService";
import type { RootStackParamList } from "../../types/navigation";

export default function MonthlySchedulesScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { session, profile, sessionRevision } = useAuthStore();
  const [plans, setPlans] = useState<MonthlyPlan[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [canCreate, setCanCreate] = useState(false);
  const [view, setView] = useState("mine");
  const [period, setPeriod] = useState("upcoming");
  const [date, setDate] = useState(getChurchDate());
  const revision = useRef(0);
  const load = useCallback(async () => {
    const request = ++revision.current;
    setLoading(true); setError(null);
    const [list, ministries] = await Promise.all([listMonthlyPlans(), getManageableMinistries({ userId: session?.user.id ?? "", isAdmin: profile?.id === session?.user.id && profile?.role === "admin" })]);
    if (request !== revision.current || useAuthStore.getState().sessionRevision !== sessionRevision) return;
    if (list.error) { setError(list.error); setLoading(false); return; }
    const details = await Promise.all((list.data ?? []).map((plan) => getMonthlyPlan(plan.id)));
    if (request !== revision.current || useAuthStore.getState().sessionRevision !== sessionRevision) return;
    setPlans(details.flatMap((result) => result.data ? [result.data] : []));
    setCanCreate(!!ministries.data?.length);
    setError(details.find((result) => result.error)?.error ?? ministries.error);
    setLoading(false);
  }, [sessionRevision, session?.user.id, profile?.id, profile?.role]);
  useFocusEffect(useCallback(() => {
    setPlans([]); void load(); return () => { revision.current++; };
  }, [load]));
  function matches(day: string) {
    if (period === "upcoming") return day >= getChurchDate();
    if (period === "past") return day < getChurchDate();
    if (period === "day") return day === date;
    if (period === "month") return day.slice(0, 7) === date.slice(0, 7);
    const start = Date.parse(`${date}T12:00:00Z`), value = Date.parse(`${day}T12:00:00Z`);
    return value >= start && value < start + 7 * 86400000;
  }
  const shown = plans.filter((plan) => (view !== "managed" || plan.can_manage) && (view !== "ministry" || plan.status === "published")).map((plan) => ({ ...plan,
    occurrences: plan.occurrences.filter((item) => matches(item.date) &&
      (view !== "mine" || (plan.status === "published" && item.assignments.some((assignment) => assignment.user_id === session?.user.id && !["declined", "swapped"].includes(assignment.status))))),
  })).filter((plan) => plan.occurrences.length || (view === "managed" && plan.status === "draft"));
  return <SafeAreaView className="flex-1 bg-background" edges={["left", "right"]}>
    <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
      <SelectField label="Mostrar" value={view} onValueChange={setView} options={[
        { value: "mine", label: "Minhas participações" }, { value: "ministry", label: "Escalas dos ministérios" },
        { value: "managed", label: "Gerenciar e rascunhos" }]} />
      <SelectField label="Período" value={period} onValueChange={setPeriod} options={[
        { value: "upcoming", label: "Próximas" }, { value: "past", label: "Anteriores" },
        { value: "day", label: "Dia" }, { value: "week", label: "7 dias" }, { value: "month", label: "Mês" }]} />
      {["day", "week", "month"].includes(period) ? <Input label="Data de referência" value={date} onChangeText={setDate} placeholder="AAAA-MM-DD" /> : null}
      {canCreate ? <DefaultButton onPress={() => navigation.navigate("CreateSchedule")}>Criar escala mensal</DefaultButton> : null}
      <DefaultButton variant="outline" onPress={() => navigation.navigate("MonthlySwaps")}>Pedidos de troca</DefaultButton>
      <DefaultButton variant="outline" onPress={() => navigation.navigate("BlockDatesScreen")}>Minhas indisponibilidades</DefaultButton>
      <DefaultButton variant="outline" isLoading={loading} onPress={() => void load()}>Atualizar</DefaultButton>
      {error ? <Text className="text-destructive">{error}</Text> : null}
      {!loading && !shown.length ? <Text>Nenhuma escala para este filtro.</Text> : null}
      {shown.map((plan) => <View key={plan.id} className="rounded-xl border border-border bg-card p-4 gap-3">
        <Text className="text-lg font-semibold">{plan.ministry_name} · {plan.reference_month.slice(0, 7)}</Text>
        <Text>{plan.status === "draft" ? "Rascunho privado" : "Publicada"}</Text>
        {plan.occurrences.map((item) => <Text key={item.id}>{item.date.split("-").reverse().join("/")} {item.time?.slice(0, 5) ?? ""} · {item.assignments.length} integrantes</Text>)}
        <DefaultButton variant="outline" onPress={() => navigation.navigate("MonthlyPlan", { planId: plan.id })}>Abrir escala</DefaultButton>
      </View>)}
    </ScrollView>
  </SafeAreaView>;
}
