import { useColors } from "../../theme/useColors";
import { CalendarDays } from "lucide-react-native";
import { TouchableOpacity, View } from "react-native";
import { Text } from "../ui/text";
import { SelectField } from "../ui/select-field";
import type { UserMinistry } from "../../services/ministryService";
import type { Event, Ministry } from "../../types/models";
import DefaultButton from "../button/DefaultButton";
import ScheduleSummaryCard from "./ScheduleSummaryCard";

type ManageableMinistry = Ministry | UserMinistry;

interface ScheduleContextSectionProps {
  events: Event[];
  ministries: ManageableMinistry[];
  selectedEventId: string | null;
  selectedMinistryId: string | null;
  selectedEvent?: Event;
  selectedMinistry?: ManageableMinistry;
  isLoadingMinistries: boolean;
  isLoadingSchedule: boolean;
  submitDisabled?: boolean;
  scheduleId: string | null;
  onSelectEvent: (eventId: string) => void;
  onSelectMinistry: (ministryId: string) => void;
  onSubmit: () => void;
  formatDateTime: (value: string) => string;
}

export default function ScheduleContextSection({
  events,
  ministries,
  selectedEventId,
  selectedMinistryId,
  selectedEvent,
  selectedMinistry,
  isLoadingMinistries,
  isLoadingSchedule,
  submitDisabled,
  scheduleId,
  onSelectEvent,
  onSelectMinistry,
  onSubmit,
  formatDateTime,
}: ScheduleContextSectionProps) {
  const colors = useColors();
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: 24,
        padding: 18,
        marginBottom: 18,
        borderWidth: 1,
        borderColor: colors.border,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 14 }}>
        <View
          style={{
            width: 28,
            height: 28,
            borderRadius: 14,
            backgroundColor: colors.primary,
            alignItems: "center",
            justifyContent: "center",
            marginRight: 10,
          }}
        >
          <Text style={{ color: colors.primaryForeground, fontWeight: "700", fontSize: 13 }}>1</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: "700", fontSize: 17 }}>Contexto da escala</Text>
          <Text style={{ color: colors.mutedForeground }}>
            Escolha o evento e o ministerio antes de escalar pessoas.
          </Text>
        </View>
      </View>

      <Text style={{ fontWeight: "600", marginBottom: 10 }}>Evento</Text>
      <View style={{ marginBottom: 18 }}>
        {events.length === 0 ? (
          <Text style={{ color: colors.mutedForeground }}>Nenhum evento futuro encontrado.</Text>
        ) : (
          events.map((event) => {
            const selected = selectedEventId === event.id;
            return (
              <TouchableOpacity
                key={event.id}
                onPress={() => onSelectEvent(event.id)}
                activeOpacity={0.85}
                style={{
                  borderWidth: 1.5,
                  borderColor: selected ? colors.primary : colors.border,
                  borderRadius: 18,
                  padding: 14,
                  marginBottom: 10,
                  backgroundColor: selected ? colors.muted : colors.surface,
                }}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: "700", marginBottom: 4, fontSize: 15 }}>
                      {event.title}
                    </Text>
                    <View style={{ flexDirection: "row", alignItems: "center" }}>
                      <CalendarDays size={14} color={colors.mutedForeground} />
                      <Text style={{ color: colors.mutedForeground, fontSize: 13, marginLeft: 6 }}>
                        {formatDateTime(event.start_at)}
                      </Text>
                    </View>
                  </View>
                  {selected ? (
                    <View
                      style={{
                        alignSelf: "flex-start",
                        backgroundColor: colors.primary,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 999,
                      }}
                    >
                      <Text style={{ color: colors.primaryForeground, fontSize: 12, fontWeight: "600" }}>
                        Selecionado
                      </Text>
                    </View>
                  ) : null}
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </View>

      {isLoadingMinistries ? (
        <View style={{ marginBottom: 18 }}>
          <Text style={{ fontWeight: "600", marginBottom: 10 }}>Ministerio</Text>
          <Text style={{ color: colors.mutedForeground }}>Carregando ministerios...</Text>
        </View>
      ) : ministries.length === 0 ? (
        <View style={{ marginBottom: 18 }}>
          <Text style={{ fontWeight: "600", marginBottom: 10 }}>Ministerio</Text>
          <Text style={{ color: colors.mutedForeground }}>Nenhum ministerio disponivel para criacao.</Text>
        </View>
      ) : (
        <SelectField
          label="Ministerio"
          value={selectedMinistryId}
          options={ministries.map((ministry) => ({ value: ministry.id, label: ministry.name }))}
          onValueChange={onSelectMinistry}
          containerStyle={{ marginBottom: 18 }}
        />
      )}

      {selectedEvent || selectedMinistry ? (
        <ScheduleSummaryCard
          eventTitle={selectedEvent?.title}
          eventDate={selectedEvent ? formatDateTime(selectedEvent.start_at) : null}
          ministryName={selectedMinistry?.name}
        />
      ) : null}

      <DefaultButton onPress={onSubmit} isLoading={isLoadingSchedule} disabled={submitDisabled}>
        {scheduleId ? "Atualizar contexto da escala" : "Criar escala"}
      </DefaultButton>
    </View>
  );
}
