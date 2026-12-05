import test from "node:test";
import assert from "node:assert/strict";
import { mountScreen } from "./screenTestHelpers";

test("reservation editor restores the stored dates and times and submits their instants", async () => {
  const reservation = {
    id: "reservation-example", roomId: "room-example", reservedBy: "user-example",
    startAt: new Date(2099, 0, 1, 23, 0).toISOString(),
    endAt: new Date(2099, 0, 2, 1, 0).toISOString(), purpose: "Vigília", category: "oração",
    eventId: null, isEventLinked: false,
  };
  const writes: any[] = [];
  const screen = mountScreen("src/components/rooms/RoomReservationModal.tsx", {
    "@rn-primitives/portal": {
      PortalHost: "PortalHost", useModalPortalRoot: () => ({ ref: null, sideOffset: 0 }),
    },
  }, {}, {
    visible: true, roomName: "Sala exemplo", initialDate: "2099-01-01", reservation,
    isSaving: false, onClose() {}, onSubmit: (input: any) => writes.push(input),
  });
  await screen.flush();
  const inputs = screen.findAll("TextInput");
  assert.equal(inputs.find((input) => input.props.label === "Titulo da reserva")?.props.value, "Vigília");
  assert.equal(inputs.find((input) => input.props.label === "Data inicial")?.props.value, "01/01/2099");
  assert.equal(inputs.find((input) => input.props.label === "Data final")?.props.value, "02/01/2099");
  const save = screen.findAll("DefaultButton")[0];
  assert.equal(save.props.disabled, false);
  save.props.onPress();
  assert.equal(writes[0].startAt, reservation.startAt);
  assert.equal(writes[0].endAt, reservation.endAt);
  screen.cleanup();
});
