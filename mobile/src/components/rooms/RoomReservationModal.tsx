import { useColors } from "../../theme/useColors";
import { Text } from "../ui/text";
import { Input } from "../ui/input";
import { Calendar as CalendarIcon, Clock, X } from "lucide-react-native";
import { type Ref, useEffect, useMemo, useRef, useState } from "react";
import type { TriggerRef } from "@rn-primitives/select";
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
  type ViewInstance,
} from "react-native";
import { SelectField } from "../ui/select-field";
import { PortalHost, useModalPortalRoot } from "@rn-primitives/portal";
import type { EventCategory } from "../../utils/eventCategory";
import { EVENT_CATEGORY_OPTIONS } from "../../utils/eventCategory";
import {
  DEFAULT_ROOM_RESERVATION_START_TIME,
  applyRoomReservationTimeMask,
  buildRoomReservationWindow,
  getDefaultRoomReservationEndTime,
  normalizeRoomReservationTimeValue,
} from "../../utils/roomReservationForm";
import DefaultButton from "../button/DefaultButton";
import CalendarModal from "../utils/CalendarModal";
import type { RoomDailyAgendaItem } from "../../services/roomReservationService";
import { formatLocalDateKey } from "../../utils/eventDate";

interface RoomReservationModalProps {
  visible: boolean;
  roomName: string | null;
  initialDate: string;
  reservation?: RoomDailyAgendaItem | null;
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    title: string;
    category: EventCategory;
    startAt: string;
    endAt: string;
  }) => void | Promise<void>;
}

export default function RoomReservationModal({
  visible,
  roomName,
  initialDate,
  reservation,
  isSaving,
  onClose,
  onSubmit,
}: RoomReservationModalProps) {
  const colors = useColors();
  const modalPortal = useModalPortalRoot();
  // The portal types its ref as View instead of the native instance.
  const modalPortalRef = modalPortal.ref as unknown as Ref<ViewInstance>;
  const categoryTriggerRef = useRef<TriggerRef>(null);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [calendarVisible, setCalendarVisible] = useState(false);
  const [calendarTarget, setCalendarTarget] = useState<"start" | "end">("start");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<EventCategory>("geral");
  const [selectedDateISO, setSelectedDateISO] = useState(initialDate);
  const [endDateISO, setEndDateISO] = useState(initialDate);
  const [startTime, setStartTime] = useState(DEFAULT_ROOM_RESERVATION_START_TIME);
  const [endTime, setEndTime] = useState(
    getDefaultRoomReservationEndTime(initialDate, DEFAULT_ROOM_RESERVATION_START_TIME),
  );

  useEffect(() => {
    if (!visible) {
      setCategoryOpen(false);
      return;
    }

    const start = reservation ? new Date(reservation.startAt) : null;
    const end = reservation ? new Date(reservation.endAt) : null;
    const time = (date: Date) => `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
    setTitle(reservation?.purpose ?? "");
    setCategory(reservation?.category ?? "geral");
    setSelectedDateISO(start ? formatLocalDateKey(start) : initialDate);
    setEndDateISO(end ? formatLocalDateKey(end) : initialDate);
    setStartTime(start ? time(start) : DEFAULT_ROOM_RESERVATION_START_TIME);
    setEndTime(end ? time(end) : getDefaultRoomReservationEndTime(initialDate, DEFAULT_ROOM_RESERVATION_START_TIME));
  }, [initialDate, reservation, visible]);

  const reservationWindow = useMemo(
    () => buildRoomReservationWindow(selectedDateISO, startTime, endTime, endDateISO),
    [endTime, selectedDateISO, startTime, endDateISO],
  );

  const canSubmit = title.trim().length > 0 && title.trim().length <= 200 && reservationWindow != null;
  const [year, month, day] = selectedDateISO.split("-");
  const displayDate = `${day}/${month}/${year}`;

  return (
    <>
      <Modal visible={visible} transparent animationType="fade" onRequestClose={() => {
        if (categoryOpen) categoryTriggerRef.current?.close();
        else onClose();
      }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={Platform.OS === "ios" ? 12 : 0}
          style={{ flex: 1 }}
        >
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View
              ref={modalPortalRef}
              onLayout={modalPortal.onLayout}
              style={[modalPortal.style, {
                flex: 1,
                backgroundColor: colors.overlay,
                justifyContent: "center",
                alignItems: "center",
                paddingHorizontal: 16,
                paddingVertical: 24,
              }]}
            >
              <Pressable
                onPress={onClose}
                style={{
                  position: "absolute",
                  top: 0,
                  right: 0,
                  bottom: 0,
                  left: 0,
                }}
              />

              <View
                style={{
                  width: "100%",
                  maxWidth: 440,
                  maxHeight: "88%",
                  backgroundColor: colors.surface,
                  borderRadius: 24,
                  borderWidth: 1,
                  borderColor: colors.border,
                  overflow: "hidden",
                }}
              >
                <View
                  style={{
                    paddingHorizontal: 18,
                    paddingTop: 16,
                    paddingBottom: 12,
                    borderBottomWidth: 1,
                    borderBottomColor: colors.border,
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                  }}
                >
                  <View style={{ flex: 1, paddingRight: 12 }}>
                    <Text style={{ fontWeight: "700", fontSize: 20, marginBottom: 4 }}>
                      Reservar sala
                    </Text>
                    <Text style={{ color: colors.mutedForeground }}>
                      {roomName ? `Nova reserva em ${roomName}.` : "Preencha os dados da reserva."}
                    </Text>
                  </View>

                  <TouchableOpacity
                    onPress={onClose}
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 20,
                      backgroundColor: colors.muted,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <X size={18} color={colors.foreground} />
                  </TouchableOpacity>
                </View>

                <ScrollView
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={{
                    paddingHorizontal: 18,
                    paddingTop: 16,
                    paddingBottom: 16,
                  }}
                >
                  <Input
                    label="Titulo da reserva"
                    value={title}
                    onChangeText={setTitle}
                    maxLength={200}
                    containerStyle={{ marginBottom: 16 }}
                    style={{ backgroundColor: colors.surface }}
                  />

                  <SelectField
                    label="CATEGORIA"
                    value={category}
                    options={EVENT_CATEGORY_OPTIONS.map(({ value, label }) => ({ value, label }))}
                    onValueChange={(value) => {
                      const option = EVENT_CATEGORY_OPTIONS.find((item) => item.value === value);
                      if (option) setCategory(option.value);
                    }}
                    portalHost="room-reservation-select"
                    sideOffset={modalPortal.sideOffset}
                    triggerRef={categoryTriggerRef}
                    onOpenChange={setCategoryOpen}
                    containerStyle={{ marginBottom: 16 }}
                  />

                  <TouchableOpacity
                    style={{ marginBottom: 12 }}
                    activeOpacity={0.8}
                    onPress={() => { setCalendarTarget("start"); setCalendarVisible(true); }}
                  >
                    <View pointerEvents="none">
                      <Input
                        label="Data inicial"
                        value={displayDate}
                        editable={false}
                        right={
                          <CalendarIcon size={20} color={colors.mutedForeground} />
                        }
                      />
                    </View>
                  </TouchableOpacity>

                  <TouchableOpacity style={{ marginBottom: 12 }} activeOpacity={0.8}
                    onPress={() => { setCalendarTarget("end"); setCalendarVisible(true); }}>
                    <View pointerEvents="none">
                      <Input label="Data final" value={endDateISO.split("-").reverse().join("/")}
                        editable={false} right={<CalendarIcon size={20} color={colors.mutedForeground} />} />
                    </View>
                  </TouchableOpacity>

                  <View style={{ flexDirection: "row", gap: 12, marginBottom: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Input
                        label="Hora inicial"
                        value={startTime}
                        onChangeText={(value) => setStartTime(applyRoomReservationTimeMask(value))}
                        onBlur={() =>
                          setStartTime((current) =>
                            normalizeRoomReservationTimeValue(
                              current,
                              DEFAULT_ROOM_RESERVATION_START_TIME,
                            ),
                          )
                        }
                        keyboardType="number-pad"
                        right={
                          <Clock size={20} color={colors.mutedForeground} />
                        }
                      />
                    </View>

                    <View style={{ flex: 1 }}>
                      <Input
                        label="Hora final"
                        value={endTime}
                        onChangeText={(value) => setEndTime(applyRoomReservationTimeMask(value))}
                        onBlur={() =>
                          setEndTime((current) =>
                            normalizeRoomReservationTimeValue(
                              current,
                              getDefaultRoomReservationEndTime(selectedDateISO, startTime),
                            ),
                          )
                        }
                        keyboardType="number-pad"
                        right={
                          <Clock size={20} color={colors.mutedForeground} />
                        }
                      />
                    </View>
                  </View>

                  {reservationWindow == null ? (
                    <Text style={{ color: colors.destructive, fontSize: 13, lineHeight: 18 }}>
                      Informe um intervalo valido para salvar a reserva.
                    </Text>
                  ) : null}
                </ScrollView>

                <View
                  style={{
                    paddingHorizontal: 18,
                    paddingTop: 12,
                    paddingBottom: 16,
                    borderTopWidth: 1,
                    borderTopColor: colors.border,
                    backgroundColor: colors.surface,
                  }}
                >
                  <DefaultButton
                    onPress={() => {
                      if (!reservationWindow) {
                        return;
                      }

                      Keyboard.dismiss();
                      void onSubmit({
                        title: title.trim(),
                        category,
                        startAt: reservationWindow.startAt,
                        endAt: reservationWindow.endAt,
                      });
                    }}
                    isLoading={isSaving}
                    disabled={!canSubmit}
                  >
                    Salvar reserva
                  </DefaultButton>
                </View>
              </View>
              <PortalHost name="room-reservation-select" />
            </View>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </Modal>

      <CalendarModal
        visible={calendarVisible}
        mode="single"
        initialDate={calendarTarget === "end" ? endDateISO : selectedDateISO}
        onClose={() => setCalendarVisible(false)}
        onConfirm={(payload) => {
          if (payload.date) {
            if (calendarTarget === "end") setEndDateISO(payload.date);
            else {
              setSelectedDateISO(payload.date);
              if (endDateISO < payload.date) setEndDateISO(payload.date);
            }
          }
        }}
      />
    </>
  );
}
