import { useCallback, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import HeaderSecondary from "../../components/Header/HeaderSecondary";
import DefaultButton from "../../components/button/DefaultButton";
import { Text } from "../../components/ui/text";
import { useAuthStore } from "../../stores/useAuthStore";
import { listMonthlySwaps, acceptMonthlySwap, participateMonthly, type MonthlySwap } from "../../services/monthlyScheduleService";

export default function MonthlySwapsScreen() {
  const navigation = useNavigation();
  const { sessionRevision } = useAuthStore();
  const [items, setItems] = useState<MonthlySwap[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const active = useRef(false), revision = useRef(0), lock = useRef(false);
  const load = useCallback(async () => {
    const request = ++revision.current;
    const result = await listMonthlySwaps();
    if (!active.current || request !== revision.current || useAuthStore.getState().sessionRevision !== sessionRevision) return;
    setItems(result.data ?? []); setError(result.error);
  }, [sessionRevision]);
  useFocusEffect(useCallback(() => {
    active.current = true; setBusy(lock.current); setItems([]); void load();
    return () => { active.current = false; revision.current++; };
  }, [load]));
  async function submit(item: MonthlySwap, accept: boolean) {
    if (lock.current || !active.current || useAuthStore.getState().sessionRevision !== sessionRevision) return;
    lock.current = true; setBusy(true);
    const result = accept ? await acceptMonthlySwap(item.id) : await participateMonthly(item.assignment_id, "cancel_swap");
    lock.current = false;
    if (!active.current || useAuthStore.getState().sessionRevision !== sessionRevision) return;
    setBusy(false); setError(result.error); if (!result.error) await load();
  }
  return <SafeAreaView className="flex-1 bg-background" edges={["top", "left", "right"]}>
    <HeaderSecondary title="Pedidos de troca" onBack={() => navigation.goBack()} />
    <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
      <DefaultButton variant="outline" onPress={() => void load()}>Atualizar pedidos</DefaultButton>
      {error ? <Text className="text-destructive">{error}</Text> : null}
      {!items.length ? <Text>Nenhum pedido disponível.</Text> : null}
      {items.map((item) => <View key={item.id} className="gap-3 rounded-xl border border-border bg-card p-4">
        <Text className="font-semibold">{item.ministry_name} · {item.date.split("-").reverse().join("/")}</Text>
        <Text>{item.requester_name} · {item.position_name} {item.time?.slice(0, 5) ?? ""}</Text>
        {item.reason ? <Text>{item.reason}</Text> : null}
        {item.can_accept ? <DefaultButton isLoading={busy} onPress={() => void submit(item, true)}>Assumir esta participação</DefaultButton> : null}
        {item.can_cancel ? <DefaultButton variant="outline" disabled={busy} onPress={() => void submit(item, false)}>Cancelar meu pedido</DefaultButton> : null}
      </View>)}
    </ScrollView>
  </SafeAreaView>;
}
