import { View } from "react-native";
import { Text } from "../ui/text";
import { Input } from "../ui/input";
import { SelectField } from "../ui/select-field";
import DefaultButton from "../button/DefaultButton";
import type { MonthlyOccurrenceInput, MonthlyPlan } from "../../services/monthlyScheduleService";

export default function MonthlyOccurrenceEditor({ value, plan, disabled, onChange }: {
  value: MonthlyOccurrenceInput; plan: MonthlyPlan; disabled: boolean; onChange: (value: MonthlyOccurrenceInput) => void;
}) {
  const update = (index: number, patch: Partial<MonthlyOccurrenceInput["assignments"][number]>) =>
    onChange({ ...value, assignments: value.assignments.map((item, i) => i === index ? { ...item, ...patch } : item) });
  return <View className="gap-3">
    <Input label="Data" placeholder="AAAA-MM-DD" value={value.date} editable={!disabled} onChangeText={(date) => onChange({ ...value, date })} />
    <Input label="Horário opcional" placeholder="HH:mm" value={value.time ?? ""} maxLength={5} editable={!disabled} onChangeText={(time) => onChange({ ...value, time: time || null })} />
    <Input label="Título opcional" value={value.title ?? ""} maxLength={120} editable={!disabled} onChangeText={(title) => onChange({ ...value, title: title || null })} />
    <Input label="Observações" value={value.notes ?? ""} maxLength={2000} multiline editable={!disabled} onChangeText={(notes) => onChange({ ...value, notes: notes || null })} />
    {value.assignments.map((assignment, index) => {
      const member = plan.members.find((item) => item.user_id === assignment.user_id);
      return <View key={index} className="gap-2 border border-border rounded-xl p-3">
        <SelectField label="Integrante" value={assignment.user_id} disabled={disabled}
          options={plan.members.filter((item) => item.user_id === assignment.user_id ||
            (item.position_ids.length > 0 && (!assignment.position_id || item.position_ids.includes(assignment.position_id)) &&
              !value.assignments.some((other) => other.user_id === item.user_id) &&
              !plan.warnings.some((warning) => warning.kind === "conflict" && warning.date === value.date && warning.user_id === item.user_id)))
            .map((item) => ({ value: item.user_id, label: item.full_name || "Integrante" }))}
          onValueChange={(user_id) => update(index, { user_id, position_id: plan.members.find((item) => item.user_id === user_id)?.position_ids.includes(assignment.position_id) ? assignment.position_id : "" })} />
        <SelectField label="Função habilitada" value={assignment.position_id} disabled={disabled}
          options={plan.positions.filter((position) => !member || member.position_ids.includes(position.id))
            .map((position) => ({ value: position.id, label: position.name }))}
          onValueChange={(position_id) => update(index, { position_id })} />
        <DefaultButton variant="outline" disabled={disabled} onPress={() => onChange({ ...value, assignments: value.assignments.filter((_, i) => i !== index) })}>Remover integrante</DefaultButton>
      </View>;
    })}
    <DefaultButton variant="outline" disabled={disabled || value.assignments.length >= plan.members.length}
      onPress={() => onChange({ ...value, assignments: [...value.assignments, { user_id: "", position_id: "" }] })}>Adicionar integrante</DefaultButton>
    {plan.warnings.filter((warning) => warning.date === value.date).map((warning, index) => <Text key={index} className="text-warning">{warning.message}</Text>)}
  </View>;
}
