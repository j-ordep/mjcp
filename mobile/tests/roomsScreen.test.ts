import test from "node:test";
import assert from "node:assert/strict";
import { mountScreen, deferred } from "./screenTestHelpers";

const room = { id: "room-example", name: "Sala exemplo", agenda: [] };

for (const operation of ["create", "cancel"] as const) {
  test(`late room ${operation} reconciles the current visit after an earlier reload`, async () => {
    const pending = deferred<any>();
    const reservation = { id: "reservation-example", roomId: room.id, reservedBy: "user-example" };
    let agenda: any[] = operation === "cancel" ? [reservation] : [];
    const write = async () => {
      await pending.promise;
      agenda = operation === "cancel" ? [] : [reservation];
      return { error: null };
    };
    const screen = mountScreen("src/screens/app/RoomsScreen.tsx", {
      useAuthStore: { useAuthStore: Object.assign(() => ({ session: { user: { id: "user-example" } }, sessionRevision: 1 }), { getState: () => ({ sessionRevision: 1 }) }) },
      roomReservationService: {
        getRoomsDailyAgenda: async () => ({ data: [{ ...room, agenda }], error: null }),
        createStandaloneRoomReservation: write, cancelStandaloneRoomReservation: write,
      },
    });
    await screen.flush();
    if (operation === "create") {
      screen.findAll("RoomCard")[0].props.onReserve();
      await screen.flush();
      void screen.findAll("RoomReservationModal")[0].props.onSubmit({ title: "Test" });
    } else {
      screen.findAll("RoomCard")[0].props.onCancelReservation(reservation.id);
      screen.alerts.at(-1)?.[2].find((button: any) => button.style === "destructive").onPress();
    }
    screen.focus(false); await screen.flush();
    screen.focus(true); await screen.flush();
    assert.equal(screen.findAll("RoomCard")[0].props.agenda.length, operation === "cancel" ? 1 : 0);
    const alertCount = screen.alerts.length;
    pending.resolve(null); await screen.flush();
    assert.equal(screen.findAll("RoomCard")[0].props.agenda.length, operation === "cancel" ? 0 : 1);
    assert.equal(screen.alerts.length, alertCount);
    screen.cleanup();
  });
}

test("changing the agenda date immediately invalidates a pending write before rendering", async () => {
  const save = deferred<any>();
  const screen = mountScreen("src/screens/app/RoomsScreen.tsx", {
    useAuthStore: { useAuthStore: Object.assign(() => ({ session: { user: { id: "user-example" } }, sessionRevision: 1 }), { getState: () => ({ sessionRevision: 1 }) }) },
    roomReservationService: {
      getRoomsDailyAgenda: async () => ({ data: [room], error: null }),
      createStandaloneRoomReservation: () => save.promise,
    },
  });
  await screen.flush();
  screen.findAll("RoomCard")[0].props.onReserve();
  await screen.flush();
  const write = screen.findAll("RoomReservationModal")[0].props.onSubmit({ title: "Test" });
  screen.findAll("CalendarModal")[0].props.onConfirm({ date: "2099-12-01" });
  save.resolve({ error: null });
  await write;
  assert.equal(screen.alerts.length, 0);
  await screen.flush();
  screen.cleanup();
});

test("editing a room reservation submits the existing id instead of creating a duplicate", async () => {
  const reservation = { id: "reservation-example", purpose: "Original", category: "geral" };
  const writes: any[] = [];
  const screen = mountScreen("src/screens/app/RoomsScreen.tsx", {
    useAuthStore: { useAuthStore: Object.assign(() => ({ session: { user: { id: "user-example" } }, sessionRevision: 1 }), { getState: () => ({ sessionRevision: 1 }) }) },
    roomReservationService: {
      getRoomsDailyAgenda: async () => ({ data: [room], error: null }),
      updateStandaloneRoomReservation: async (input: any) => { writes.push(input); return { error: null }; },
      createStandaloneRoomReservation: () => { throw new Error("Unexpected create"); },
    },
  });
  await screen.flush();
  screen.findAll("RoomCard")[0].props.onEditReservation(reservation);
  await screen.flush();
  assert.equal(screen.findAll("RoomReservationModal")[0].props.reservation.id, reservation.id);
  await screen.findAll("RoomReservationModal")[0].props.onSubmit({ title: "Edited", category: "geral", startAt: "2099-01-01T10:00Z", endAt: "2099-01-01T11:00Z" });
  await screen.flush();
  assert.equal(writes[0].reservationId, reservation.id);
  assert.equal(writes[0].title, "Edited");
  assert.equal(screen.findAll("RoomReservationModal")[0].props.visible, false);
  screen.cleanup();
});

test("room creation preserves the server conflict and prevents duplicate submissions", async () => {
  const save = deferred<any>();
  let writes = 0;
  const screen = mountScreen("src/screens/app/RoomsScreen.tsx", {
    useAuthStore: { useAuthStore: Object.assign(() => ({ session: { user: { id: "user-example" } }, sessionRevision: 1 }), { getState: () => ({ sessionRevision: 1 }) }) },
    roomReservationService: {
      getRoomsDailyAgenda: async () => ({ data: [room], error: null }),
      createStandaloneRoomReservation: () => { writes++; return save.promise; },
    },
  });
  await screen.flush();
  screen.findAll("RoomCard")[0].props.onReserve();
  await screen.flush();
  const submit = screen.findAll("RoomReservationModal")[0].props.onSubmit;
  const payload = { title: "Test", category: "geral", startAt: "2099-01-01T10:00Z", endAt: "2099-01-01T11:00Z" };
  const first = submit(payload);
  const duplicate = submit(payload);
  save.resolve({ error: "Esta sala já está reservada para esse horário." });
  await Promise.all([first, duplicate]);
  await screen.flush();
  assert.equal(writes, 1);
  assert.equal(screen.alerts.at(-1)?.[1], "Esta sala já está reservada para esse horário.");
  assert.equal(screen.findAll("RoomReservationModal")[0].props.visible, true);
  screen.cleanup();
});

test("room write completion from a previous visit does not close a newly opened modal", async () => {
  const save = deferred<any>();
  const screen = mountScreen("src/screens/app/RoomsScreen.tsx", {
    useAuthStore: { useAuthStore: Object.assign(() => ({ session: { user: { id: "user-example" } }, sessionRevision: 1 }), { getState: () => ({ sessionRevision: 1 }) }) },
    roomReservationService: {
      getRoomsDailyAgenda: async () => ({ data: [room], error: null }),
      createStandaloneRoomReservation: () => save.promise,
    },
  });
  await screen.flush();
  screen.findAll("RoomCard")[0].props.onReserve();
  await screen.flush();
  const submitted = screen.findAll("RoomReservationModal")[0].props.onSubmit({ title: "Test" });
  screen.focus(false);
  await screen.flush();
  screen.focus(true);
  await screen.flush();
  screen.findAll("RoomCard")[0].props.onReserve();
  await screen.flush();
  save.resolve({ error: null });
  await submitted;
  await screen.flush();
  assert.equal(screen.alerts.length, 0);
  assert.equal(screen.findAll("RoomReservationModal")[0].props.visible, true);
  screen.cleanup();
});

test("confirming the current room date preserves its loaded agenda", async () => {
  let reads = 0;
  const screen = mountScreen("src/screens/app/RoomsScreen.tsx", {
    useAuthStore: { useAuthStore: Object.assign(() => ({ session: { user: { id: "user-example" } }, sessionRevision: 1 }), { getState: () => ({ sessionRevision: 1 }) }) },
    roomReservationService: { getRoomsDailyAgenda: async () => { reads++; return { data: [room], error: null }; } },
  });
  await screen.flush();
  const calendar = screen.findAll("CalendarModal")[0];
  calendar.props.onConfirm({ date: calendar.props.initialDate });
  await screen.flush();
  assert.equal(reads, 1);
  assert.equal(screen.findAll("RoomCard").length, 1);
  screen.cleanup();
});

test("rapid room date changes ignore the delayed previous agenda", async () => {
  const old = deferred<any>();
  let reads = 0;
  const screen = mountScreen("src/screens/app/RoomsScreen.tsx", {
    useAuthStore: { useAuthStore: Object.assign(() => ({ session: { user: { id: "user-example" } }, sessionRevision: 1 }), { getState: () => ({ sessionRevision: 1 }) }) },
    roomReservationService: { getRoomsDailyAgenda: () => ++reads === 1 ? old.promise : Promise.resolve({ data: [{ ...room, name: "Nova agenda" }], error: null }) },
  });
  await screen.flush();
  screen.findAll("CalendarModal")[0].props.onConfirm({ date: "2099-12-01" });
  await screen.flush();
  old.resolve({ data: [{ ...room, name: "Agenda anterior" }], error: null });
  await screen.flush();
  assert.equal(screen.findAll("RoomCard")[0].props.name, "Nova agenda");
  screen.cleanup();
});
