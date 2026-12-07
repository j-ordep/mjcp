import { useEffect, useState } from "react";
import { Clock3, MoreHorizontal, Search, Trash2, X } from "lucide-react-native";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Text } from "../ui/text";
import { Input } from "../ui/input";
import DefaultButton from "../button/DefaultButton";
import ScheduleDatePicker from "./ScheduleDatePicker";
import { useColors } from "../../theme/useColors";
import { getChurchDate, getMonthDays } from "../../utils/monthlySchedule";
import { formatScheduleDate } from "../../utils/monthlySchedulePresentation";
import type {
  MonthlyOccurrenceInput,
  MonthlyPlan,
} from "../../services/monthlyScheduleService";

export default function MonthlyOccurrenceEditor({
  value,
  plan,
  disabled,
  onChange,
  allowDateChange = false,
}: {
  value: MonthlyOccurrenceInput;
  plan: MonthlyPlan;
  disabled: boolean;
  onChange: (value: MonthlyOccurrenceInput) => void;
  allowDateChange?: boolean;
}) {
  const colors = useColors();
  const [picker, setPicker] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [pendingUser, setPendingUser] = useState<string | null>(null);
  const [showTime, setShowTime] = useState(false);
  const [details, setDetails] = useState(false);
  const [changeDate, setChangeDate] = useState(false);
  useEffect(() => {
    setPicker(false);
    setShowTime(false);
    setDetails(false);
    setChangeDate(false);
  }, [value.date]);
  const normalize = (text: string) =>
    text
      .toLocaleLowerCase("pt-BR")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  const selectedUser =
    editing === null ? null : value.assignments[editing]?.user_id;
  const available = plan.members.filter(
    (member) =>
      member.position_ids.length > 0 &&
      !value.assignments.some(
        (assignment, index) =>
          index !== editing && assignment.user_id === member.user_id,
      ) &&
      (member.user_id === selectedUser ||
        !plan.warnings.some(
          (warning) =>
            warning.kind === "conflict" &&
            warning.date === value.date &&
            warning.user_id === member.user_id,
        )),
  );
  const results = available.filter((member) =>
    normalize(member.full_name).includes(normalize(search)),
  );
  const candidate = plan.members.find(
    (member) => member.user_id === pendingUser,
  );
  function open(index: number | null) {
    if (disabled) return;
    setEditing(index);
    setSearch("");
    setPendingUser(null);
    setPicker(true);
  }
  function choose(userId: string, positionId: string) {
    if (
      disabled ||
      !available.some(
        (member) =>
          member.user_id === userId && member.position_ids.includes(positionId),
      ) ||
      !plan.positions.some((position) => position.id === positionId)
    )
      return;
    const assignment = { user_id: userId, position_id: positionId };
    const assignments =
      editing === null
        ? [...value.assignments, assignment]
        : value.assignments.map((item, index) =>
            index === editing ? assignment : item,
          );
    onChange({ ...value, assignments });
    setPicker(false);
  }
  return (
    <View className="gap-4">
      {allowDateChange ? (
        <>
          <DefaultButton
            variant="outline"
            disabled={disabled}
            onPress={() => setChangeDate((shown) => !shown)}
          >{`Alterar data · ${formatScheduleDate(value.date)}`}</DefaultButton>
          {changeDate ? (
            <ScheduleDatePicker
              month={plan.reference_month.slice(0, 7)}
              dates={[value.date]}
              single
              showSundayShortcut={false}
              minimumDate={getChurchDate()}
              maximumDate={
                getMonthDays(plan.reference_month.slice(0, 7)).at(-1)?.date
              }
              disabled={disabled}
              onDatesChange={([date]) => {
                if (!disabled && date) {
                  onChange({ ...value, date });
                  setChangeDate(false);
                }
              }}
            />
          ) : null}
        </>
      ) : null}
      <Pressable
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel="Editar horário"
        onPress={() => setShowTime((shown) => !shown)}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          minHeight: 44,
        }}
      >
        <Clock3 size={18} color={colors.mutedForeground} />
        <Text className="text-sm text-muted-foreground">
          {value.time || "Adicionar horário (opcional)"}
        </Text>
      </Pressable>
      {showTime ? (
        <Input
          label="Horário (opcional)"
          placeholder="19:30"
          value={value.time ?? ""}
          maxLength={5}
          autoCorrect={false}
          keyboardType="numbers-and-punctuation"
          editable={!disabled}
          onChangeText={(time) => onChange({ ...value, time: time || null })}
          error={
            !!value.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(value.time)
              ? "Use HH:mm, como 19:30."
              : undefined
          }
        />
      ) : null}
      <View className="flex-row items-center justify-between gap-2">
        <Text className="text-lg font-semibold">Equipe deste dia</Text>
        <Text className="text-sm text-muted-foreground">
          {value.assignments.length} pessoas
        </Text>
      </View>
      {!value.assignments.length ? (
        <View className="rounded-2xl border border-dashed border-border p-5">
          <Text className="text-center text-muted-foreground">
            Quem vai servir neste dia? Adicione a primeira pessoa à equipe.
          </Text>
        </View>
      ) : null}
      {value.assignments.map((assignment, index) => {
        const member = plan.members.find(
          (item) => item.user_id === assignment.user_id,
        );
        const position = plan.positions.find(
          (item) => item.id === assignment.position_id,
        );
        const name = member?.full_name || "Integrante indisponível";
        return (
          <View
            key={`${assignment.user_id}-${index}`}
            className="flex-row items-center gap-3 border-b border-border pb-4"
          >
            <View className="h-11 w-11 items-center justify-center rounded-full bg-secondary">
              <Text className="text-sm font-semibold">
                {name
                  .split(" ")
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((word) => word[0])
                  .join("")}
              </Text>
            </View>
            <Pressable
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={`Editar ${name}`}
              onPress={() => open(index)}
              style={{
                flex: 1,
                minHeight: 48,
                justifyContent: "center",
                gap: 5,
              }}
            >
              <Text className="font-semibold">{name}</Text>
              <Text className="text-sm text-muted-foreground">
                {position?.name || "Escolha uma função habilitada"}
              </Text>
            </Pressable>
            <Pressable
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={`Remover ${name}`}
              onPress={() => {
                if (!disabled)
                  onChange({
                    ...value,
                    assignments: value.assignments.filter(
                      (_, i) => i !== index,
                    ),
                  });
              }}
              style={{
                width: 44,
                height: 44,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Trash2 color={colors.mutedForeground} size={19} />
            </Pressable>
          </View>
        );
      })}
      <DefaultButton
        variant="outline"
        disabled={
          disabled ||
          value.assignments.length >=
            plan.members.filter((member) => member.position_ids.length > 0)
              .length
        }
        onPress={() => open(null)}
      >
        Adicionar integrante
      </DefaultButton>
      <Pressable
        disabled={disabled}
        accessibilityRole="button"
        accessibilityState={{ expanded: details }}
        onPress={() => setDetails((shown) => !shown)}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          minHeight: 48,
        }}
      >
        <MoreHorizontal color={colors.mutedForeground} size={20} />
        <Text className="text-sm text-muted-foreground">
          {details ? "Ocultar detalhes opcionais" : "Mais detalhes"}
        </Text>
      </Pressable>
      {details ? (
        <View className="gap-4">
          <Input
            label="Título (opcional)"
            value={value.title ?? ""}
            maxLength={120}
            editable={!disabled}
            onChangeText={(title) =>
              onChange({ ...value, title: title || null })
            }
          />
          <Input
            label="Observações (opcional)"
            value={value.notes ?? ""}
            maxLength={2000}
            multiline
            editable={!disabled}
            onChangeText={(notes) =>
              onChange({ ...value, notes: notes || null })
            }
          />
        </View>
      ) : null}
      {plan.warnings
        .filter((warning) => warning.date === value.date)
        .map((warning, index) => (
          <Text
            key={index}
            accessibilityRole="alert"
            className="text-sm text-warning"
          >
            {warning.message}
          </Text>
        ))}
      <Modal
        visible={picker}
        transparent
        animationType="fade"
        onRequestClose={() => setPicker(false)}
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
              borderRadius: 24,
              padding: 20,
              backgroundColor: colors.surface,
            }}
          >
            <View className="mb-4 flex-row items-center justify-between gap-3">
              <Text className="flex-1 text-xl font-semibold">
                {candidate
                  ? "Escolha a função"
                  : editing === null
                    ? "Adicionar integrante"
                    : "Alterar integrante"}
              </Text>
              <Pressable
                onPress={() => setPicker(false)}
                accessibilityRole="button"
                accessibilityLabel="Fechar seleção"
                style={{
                  minWidth: 44,
                  minHeight: 44,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <X size={22} color={colors.foreground} />
              </Pressable>
            </View>
            {candidate ? (
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: 12, paddingBottom: 8 }}
              >
                <Text className="text-muted-foreground">
                  {candidate.full_name}
                </Text>
                {plan.positions
                  .filter((position) =>
                    candidate.position_ids.includes(position.id),
                  )
                  .map((position) => (
                    <DefaultButton
                      key={position.id}
                      variant="outline"
                      disabled={disabled}
                      onPress={() => choose(candidate.user_id, position.id)}
                    >
                      {position.name}
                    </DefaultButton>
                  ))}
                <DefaultButton
                  variant="outline"
                  onPress={() => setPendingUser(null)}
                >
                  Escolher outra pessoa
                </DefaultButton>
              </ScrollView>
            ) : (
              <>
                <Input
                  accessibilityLabel="Buscar integrante"
                  placeholder="Buscar pelo nome"
                  value={search}
                  onChangeText={setSearch}
                  autoCorrect={false}
                  left={<Search size={18} color={colors.mutedForeground} />}
                />
                <ScrollView
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={{ paddingTop: 12, gap: 8 }}
                >
                  {results.map((member) => (
                    <Pressable
                      key={member.user_id}
                      disabled={disabled}
                      accessibilityRole="button"
                      accessibilityLabel={`Selecionar ${member.full_name}`}
                      onPress={() => {
                        if (disabled) return;
                        const positions = plan.positions.filter((position) =>
                          member.position_ids.includes(position.id),
                        );
                        if (positions.length === 1)
                          choose(member.user_id, positions[0].id);
                        else setPendingUser(member.user_id);
                      }}
                      style={{
                        paddingVertical: 16,
                        borderBottomWidth: 1,
                        borderColor: colors.border,
                        minHeight: 64,
                        gap: 5,
                      }}
                    >
                      <Text className="font-semibold">
                        {member.full_name || "Integrante"}
                      </Text>
                      <Text className="text-sm text-muted-foreground">
                        {plan.positions
                          .filter((position) =>
                            member.position_ids.includes(position.id),
                          )
                          .map((position) => position.name)
                          .join(" · ")}
                      </Text>
                    </Pressable>
                  ))}
                  {!results.length ? (
                    <Text className="py-5 text-muted-foreground">
                      Nenhum integrante disponível para esta busca. Pessoas já
                      escaladas ou com conflito neste dia não aparecem aqui.
                    </Text>
                  ) : null}
                </ScrollView>
              </>
            )}
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
