import { ChevronLeft } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { Text } from "../ui/text";
import { useColors } from "../../theme/useColors";

export default function ScheduleWizardHeader({
  title,
  step,
  onBack,
  onSave,
  disabled,
}: {
  title: string;
  step?: 0 | 1 | 2;
  onBack: () => void;
  onSave?: () => void;
  disabled?: boolean;
}) {
  const colors = useColors();
  return (
    <>
      <View
        style={{
          backgroundColor: colors.ink,
          paddingHorizontal: 16,
          paddingVertical: 10,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
        }}
      >
        <Pressable
          onPress={onBack}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          style={{
            minWidth: 44,
            minHeight: 44,
            alignItems: "center",
            justifyContent: "center",
            opacity: disabled ? 0.5 : 1,
          }}
        >
          <ChevronLeft color={colors.inkForeground} size={24} />
        </Pressable>
        <Text
          style={{
            flex: 1,
            fontSize: 17,
            fontWeight: "600",
            color: colors.inkForeground,
          }}
        >
          {title}
        </Text>
        {onSave ? (
          <Pressable
            onPress={onSave}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel="Salvar rascunho"
            style={{
              padding: 8,
              minHeight: 44,
              justifyContent: "center",
              opacity: disabled ? 0.5 : 1,
            }}
          >
            <Text
              style={{
                color: colors.inkForeground,
                fontSize: 13,
                fontWeight: "600",
              }}
            >
              Rascunho
            </Text>
          </Pressable>
        ) : null}
      </View>
      {step !== undefined ? (
        <View className="gap-3 bg-background px-5 pt-5 pb-1">
          <View className="flex-row gap-2">
            {[0, 1, 2].map((index) => (
              <View
                key={index}
                style={{
                  flex: 1,
                  height: 3,
                  borderRadius: 2,
                  backgroundColor:
                    index === step
                      ? colors.highlight
                      : index < step
                        ? colors.foreground
                        : colors.border,
                }}
              />
            ))}
          </View>
          <Text className="text-xs font-semibold text-muted-foreground">
            {step + 1} DE 3 · {["DATAS", "EQUIPES", "REVISÃO"][step]}
          </Text>
        </View>
      ) : null}
    </>
  );
}
