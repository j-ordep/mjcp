import { Pressable, View } from "react-native";
import { Text } from "../ui/text";
import type { MonthlyPlan } from "../../services/monthlyScheduleService";
import { getChurchDate } from "../../utils/monthlySchedule";
import {
  formatScheduleMonth,
  getOwnAssignment,
} from "../../utils/monthlySchedulePresentation";

interface MonthlyPlanCardProps {
  plan: MonthlyPlan;
  userId: string;
  onPress: () => void;
  testID?: string;
}

export default function MonthlyPlanCard({
  plan,
  userId,
  onPress,
  testID,
}: MonthlyPlanCardProps) {
  const month = formatScheduleMonth(plan.reference_month);
  const ownDays = plan.occurrences.filter((occurrence) =>
    getOwnAssignment(occurrence, userId),
  ).length;
  const historical =
    plan.reference_month.slice(0, 7) < getChurchDate().slice(0, 7);
  const ownLabel = `${historical ? "Você serviu em" : "Você em"} ${ownDays} ${ownDays === 1 ? "dia" : "dias"}`;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`Abrir ${month}, ${plan.ministry_name}, ${plan.occurrences.length} dias. ${ownLabel}`}
      onPress={onPress}
      className="flex-row items-center gap-4 rounded-2xl border border-border bg-card p-5 active:bg-secondary"
    >
      <View className="min-h-20 min-w-16 items-center justify-center rounded-xl bg-muted px-3 py-4">
        <Text className="text-lg font-bold uppercase">{month.slice(0, 3)}</Text>
        <Text className="text-sm text-muted-foreground">
          {plan.reference_month.slice(0, 4)}
        </Text>
      </View>
      <View className="flex-1 gap-2">
        <Text className="text-xl font-bold capitalize">{month}</Text>
        <Text className="text-sm text-muted-foreground">
          {plan.ministry_name} · {plan.occurrences.length}{" "}
          {plan.occurrences.length === 1 ? "dia" : "dias"}
          {historical ? " · Histórico" : ""}
        </Text>
        <View className="flex-row items-center gap-2">
          <View className="h-2 w-2 rounded-full bg-highlight" />
          <Text className="flex-1 text-sm font-semibold">{ownLabel}</Text>
        </View>
      </View>
      <Text className="text-2xl text-muted-foreground" accessible={false}>
        ›
      </Text>
    </Pressable>
  );
}
