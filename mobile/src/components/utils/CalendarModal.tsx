import { useColors } from "../../theme/useColors";
import { Text } from "../ui/text";
import { useEffect, useMemo, useState } from "react";
import { Modal, TouchableOpacity, View } from "react-native";
import { Calendar } from "react-native-calendars";


type Mode = "single" | "range";

interface CalendarModalProps {
  visible: boolean;
  mode?: Mode;
  initialDate?: string; // YYYY-MM-DD
  initialRange?: { startDate?: string; endDate?: string };
  onClose: () => void;
  onConfirm: (payload: {
    date?: string;
    startDate?: string;
    endDate?: string;
  }) => void;
}

export default function CalendarModal({
  visible,
  mode = "single",
  initialDate,
  initialRange,
  onClose,
  onConfirm,
}: CalendarModalProps) {
  const colors = useColors();
  const [selectedDate, setSelectedDate] = useState<string | undefined>(
    initialDate,
  );
  const [range, setRange] = useState<{ startDate?: string; endDate?: string }>(
    initialRange || {},
  );

  useEffect(() => {
    if (!visible) {
      return;
    }

    setSelectedDate(initialDate);
    setRange(initialRange || {});
  }, [initialDate, initialRange, visible]);

  const markedDates = useMemo(() => {
    if (mode === "single" && selectedDate) {
      return {
        [selectedDate]: {
          selected: true,
          selectedColor: colors.primary,
          selectedTextColor: colors.primaryForeground,
        },
      };
    }
    if (mode === "range" && range.startDate && range.endDate) {
      const start = new Date(range.startDate);
      const end = new Date(range.endDate);
      const marks: Record<string, any> = {};
      let cursor = new Date(start);
      while (cursor <= end) {
        const yyyy = cursor.getFullYear();
        const mm = String(cursor.getMonth() + 1).padStart(2, "0");
        const dd = String(cursor.getDate()).padStart(2, "0");
        const key = `${yyyy}-${mm}-${dd}`;
        const isStart = key === range.startDate;
        const isEnd = key === range.endDate;
        marks[key] = {
          startingDay: isStart,
          endingDay: isEnd,
          color: colors.primary,
          textColor: colors.primaryForeground,
        };
        cursor.setDate(cursor.getDate() + 1);
      }
      return marks;
    }
    return {};
  }, [mode, selectedDate, range, colors]);

  const canConfirm =
    mode === "single" ? !!selectedDate : !!(range.startDate && range.endDate);

  // react-native-calendars onDayPress provides this shape
  type DayPressArg = {
    dateString: string;
    day: number;
    month: number;
    year: number;
    timestamp: number;
  };

  function onDayPress(day: DayPressArg) {
    const dateStr = day.dateString; // YYYY-MM-DD
    if (mode === "single") {
      setSelectedDate(dateStr);
      return;
    }
    // range selection
    if (!range.startDate || (range.startDate && range.endDate)) {
      setRange({ startDate: dateStr, endDate: undefined });
    } else {
      // choose end
      const start = new Date(range.startDate);
      const end = new Date(dateStr);
      if (end < start) {
        // if user taps a date before start, swap
        setRange({ startDate: dateStr, endDate: range.startDate });
      } else {
        setRange({ startDate: range.startDate, endDate: dateStr });
      }
    }
  }

  function handleConfirm() {
    if (!canConfirm) return;
    if (mode === "single" && selectedDate) {
      onConfirm({ date: selectedDate });
    } else if (range.startDate && range.endDate) {
      onConfirm({ startDate: range.startDate, endDate: range.endDate });
    }
    onClose();
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View className="flex-1 justify-center px-5" style={{ backgroundColor: colors.overlay }}>
        <View className="bg-card rounded-2xl border border-border p-5">
          <View className="flex-row items-center mb-3">
            <Text style={{ fontWeight: "bold", fontSize: 16, flex: 1 }}>
              Selecionar data
            </Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={{ fontSize: 14 }}>Fechar</Text>
            </TouchableOpacity>
          </View>
          <Calendar
            key={colors.background}
            markingType={mode === "range" ? "period" : undefined}
            markedDates={markedDates}
            onDayPress={onDayPress}
            theme={{
              calendarBackground: colors.surface,
              dayTextColor: colors.foreground,
              textDisabledColor: colors.mutedForeground,
              selectedDayTextColor: colors.primaryForeground,
              todayTextColor: colors.primary,
              textSectionTitleColor: colors.mutedForeground,
              monthTextColor: colors.foreground,
              arrowColor: colors.primary,
            }}
          />

          <View className="flex-row gap-4 mt-5">
            <View className="flex-1">
              {/* Outline */}
              <TouchableOpacity
                onPress={onClose}
                className="min-h-12 rounded-xl border py-3.5 justify-center items-center w-full bg-card border-input"
              >
                <Text style={{ fontWeight: "600", fontSize: 16 }}>
                  Cancelar
                </Text>
              </TouchableOpacity>
            </View>
            <View className="flex-1 opacity-100">
              <TouchableOpacity
                onPress={canConfirm ? handleConfirm : undefined}
                disabled={!canConfirm}
                className={`min-h-12 rounded-xl border py-3.5 justify-center items-center w-full ${
                  canConfirm
                    ? "bg-primary border-primary"
                    : "bg-disabled border-input"
                }`}
              >
                <Text
                  style={{
                    fontWeight: "600",
                    fontSize: 16,
                    color: canConfirm ? colors.primaryForeground : colors.mutedForeground,
                  }}
                >
                  Confirmar
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}
