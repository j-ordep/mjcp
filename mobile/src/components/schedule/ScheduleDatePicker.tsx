import { useMemo, useState } from "react";
import { View } from "react-native";
import { Calendar, LocaleConfig } from "react-native-calendars";
import DefaultButton from "../button/DefaultButton";
import { Text } from "../ui/text";
import { useColors } from "../../theme/useColors";
import { getMonthDays } from "../../utils/monthlySchedule";

const months = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];
const weekdays = [
  "domingos",
  "segundas-feiras",
  "terças-feiras",
  "quartas-feiras",
  "quintas-feiras",
  "sextas-feiras",
  "sábados",
];
LocaleConfig.locales["pt-BR"] = {
  monthNames: months,
  monthNamesShort: months.map((month) => month.slice(0, 3)),
  dayNames: [
    "domingo",
    "segunda-feira",
    "terça-feira",
    "quarta-feira",
    "quinta-feira",
    "sexta-feira",
    "sábado",
  ],
  dayNamesShort: ["D", "S", "T", "Q", "Q", "S", "S"],
  today: "Hoje",
};
LocaleConfig.defaultLocale = "pt-BR";

export interface ScheduleDatePickerProps {
  month: string;
  dates: string[];
  onDatesChange: (dates: string[]) => void;
  onMonthChange?: (month: string) => void;
  disabled?: boolean;
  minimumDate?: string;
  maximumDate?: string;
  single?: boolean;
  showShortcuts?: boolean;
}

export default function ScheduleDatePicker({
  month,
  dates,
  onDatesChange,
  onMonthChange,
  disabled,
  minimumDate,
  maximumDate,
  single = false,
  showShortcuts = true,
}: ScheduleDatePickerProps) {
  const colors = useColors();
  const [moreWeekdays, setMoreWeekdays] = useState(false);
  const days = useMemo(() => getMonthDays(month), [month]);
  const allowed = (date: string) =>
    (!minimumDate || date >= minimumDate) &&
    (!maximumDate || date <= maximumDate);
  function toggleWeekday(weekday: number) {
    if (disabled) return;
    const candidates = days
      .filter((day) => day.weekday === weekday && allowed(day.date))
      .map((day) => day.date);
    const selected = candidates.every((date) => dates.includes(date));
    onDatesChange(
      selected
        ? dates.filter((date) => !candidates.includes(date))
        : [...new Set([...dates, ...candidates])].sort(),
    );
  }
  return (
    <View className="gap-3">
      <View className="overflow-hidden rounded-2xl border border-border bg-card p-2">
        <Calendar
          key={`${colors.background}:${month}`}
          current={`${month}-01`}
          minDate={minimumDate}
          maxDate={maximumDate}
          hideExtraDays
          disableAllTouchEventsForDisabledDays
          disableArrowLeft={
            !onMonthChange ||
            (!!minimumDate && month <= minimumDate.slice(0, 7))
          }
          disableArrowRight={
            !onMonthChange ||
            (!!maximumDate && month >= maximumDate.slice(0, 7))
          }
          onMonthChange={({ dateString }) => {
            const nextMonth = dateString.slice(0, 7);
            if (
              !disabled &&
              onMonthChange &&
              nextMonth !== month &&
              getMonthDays(nextMonth).length &&
              (!minimumDate || nextMonth >= minimumDate.slice(0, 7)) &&
              (!maximumDate || nextMonth <= maximumDate.slice(0, 7))
            )
              onMonthChange(nextMonth);
          }}
          markedDates={Object.fromEntries(
            dates.map((date) => [
              date,
              {
                selected: true,
                selectedColor: colors.highlight,
                selectedTextColor: colors.highlightForeground,
              },
            ]),
          )}
          onDayPress={({ dateString }) => {
            if (
              disabled ||
              !allowed(dateString) ||
              !days.some((day) => day.date === dateString)
            )
              return;
            onDatesChange(
              single
                ? [dateString]
                : dates.includes(dateString)
                  ? dates.filter((date) => date !== dateString)
                  : [...dates, dateString].sort(),
            );
          }}
          theme={{
            calendarBackground: colors.surface,
            dayTextColor: colors.foreground,
            monthTextColor: colors.foreground,
            textDisabledColor: colors.mutedForeground,
            textSectionTitleColor: colors.mutedForeground,
            arrowColor: colors.foreground,
            todayTextColor: colors.foreground,
            textDayFontSize: 16,
            textMonthFontSize: 17,
            textDayHeaderFontSize: 12,
            selectedDayBackgroundColor: colors.highlight,
            selectedDayTextColor: colors.highlightForeground,
          }}
        />
      </View>
      {!single && showShortcuts ? (
        <>
          <DefaultButton
            variant="outline"
            disabled={
              disabled ||
              !days.some((day) => day.weekday === 0 && allowed(day.date))
            }
            onPress={() => toggleWeekday(0)}
          >
            Selecionar todos os domingos
          </DefaultButton>
          <DefaultButton
            variant="outline"
            disabled={disabled}
            onPress={() => setMoreWeekdays((value) => !value)}
          >
            {moreWeekdays
              ? "Ocultar outros dias da semana"
              : "Outros dias da semana"}
          </DefaultButton>
          {moreWeekdays ? (
            <View className="gap-2">
              {weekdays.slice(1).map((label, index) => (
                <DefaultButton
                  key={label}
                  variant="outline"
                  disabled={
                    disabled ||
                    !days.some(
                      (day) => day.weekday === index + 1 && allowed(day.date),
                    )
                  }
                  onPress={() => toggleWeekday(index + 1)}
                >{`Selecionar ${label}`}</DefaultButton>
              ))}
            </View>
          ) : null}
          <Text
            className="text-sm text-muted-foreground"
            accessibilityLiveRegion="polite"
          >
            {dates.length
              ? `${dates.length} ${dates.length === 1 ? "dia selecionado" : "dias selecionados"}. Toque novamente para remover uma exceção.`
              : "Toque nos dias para selecionar."}
          </Text>
        </>
      ) : null}
    </View>
  );
}
