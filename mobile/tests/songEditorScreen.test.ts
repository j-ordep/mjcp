import test from "node:test";
import assert from "node:assert/strict";
import { deferred, mountScreen, textContent } from "./screenTestHelpers";
import * as songForm from "../src/utils/songForm";

const song = { id: "song-example", title: "Título anterior", artist: null, key: null, bpm: null, category: null, lyrics_url: null, created_at: "2026-01-01T00:00:00Z" };

function editor(options: { save?: (input: any, songId?: string) => Promise<any>; load?: () => Promise<any>; songId?: string; member?: boolean } = {}) {
  const auth = { session: { user: { id: "user-example" } }, profile: { id: "user-example", role: options.member ? "member" : "admin" }, sessionRevision: 1 };
  const scope = { userMinistries: [] as { is_leader: boolean }[], userMinistriesUserId: "user-example", error: null as string | null, fetchUserMinistries: async () => {} };
  const screen = mountScreen("src/screens/app/SongEditorScreen.tsx", {
    useAuthStore: { useAuthStore: Object.assign(() => auth, { getState: () => auth }) },
    useMinistryStore: { useMinistryStore: Object.assign(() => scope, { getState: () => scope }) },
    songForm,
    musicService: { getSongById: options.load ?? (async () => ({ data: song, error: null })) },
    songCatalogService: { saveCatalogSong: options.save ?? (async (input: any) => ({ data: { ...song, ...input }, error: null })) },
  }, options.songId ? { songId: options.songId } : {});
  let back = 0;
  screen.navigation.goBack = () => { back++; };
  return { screen, auth, scope, get back() { return back; } };
}

function field(screen: ReturnType<typeof mountScreen>, label: string) {
  return screen.findAll("TextInput").find((node) => node.props.label === label)!;
}
function save(screen: ReturnType<typeof mountScreen>) {
  return screen.findAll("DefaultButton").find((node) => textContent(node) === "Salvar música")!;
}

test("failed save preserves the draft, prevents duplicate requests and can retry", async () => {
  const pending = deferred<any>();
  let writes = 0;
  const state = editor({ save: async (input) => ++writes === 1 ? pending.promise : { data: { ...song, ...input }, error: null } });
  const { screen } = state;
  await screen.flush();
  field(screen, "Título").props.onChangeText("Título novo");
  await screen.flush();
  const button = save(screen);
  button.props.onPress(); button.props.onPress();
  await screen.flush();
  assert.equal(writes, 1);
  assert.equal(save(screen).props.isLoading, true);
  screen.preventRemove.callback({ data: { action: {} } });
  assert.equal(screen.alerts.at(-1)?.[0], "Salvando música");
  pending.resolve({ data: null, error: "Não foi possível salvar a música." });
  await screen.flush();
  assert.equal(field(screen, "Título").props.value, "Título novo");
  assert.equal(state.back, 0);
  assert.equal(screen.preventRemove.enabled, true);
  save(screen).props.onPress(); await screen.flush();
  assert.equal(writes, 2);
  assert.equal(state.back, 1);
  assert.equal(screen.preventRemove.enabled, false);
  screen.cleanup();
});

test("late save from an old session cannot navigate or show a success", async () => {
  const pending = deferred<any>();
  const state = editor({ save: async () => pending.promise });
  await state.screen.flush();
  field(state.screen, "Título").props.onChangeText("Rascunho"); await state.screen.flush();
  save(state.screen).props.onPress(); await state.screen.flush();
  state.auth.sessionRevision++;
  pending.resolve({ data: song, error: null }); await state.screen.flush();
  assert.equal(state.back, 0);
  assert.equal(field(state.screen, "Título").props.value, "Rascunho");
  state.screen.cleanup();
});

test("a draft survives blur and discard requires explicit action", async () => {
  const { screen } = editor({ songId: song.id });
  await screen.flush();
  field(screen, "Título").props.onChangeText("Rascunho"); await screen.flush();
  screen.focus(false); await screen.flush(); screen.focus(true); await screen.flush();
  assert.equal(field(screen, "Título").props.value, "Rascunho");
  let dispatched: any;
  (screen.navigation as any).dispatch = (action: any) => { dispatched = action; };
  const action = { type: "GO_BACK" };
  screen.preventRemove.callback({ data: { action } });
  assert.equal(dispatched, undefined);
  const buttons = screen.alerts.at(-1)?.[2];
  assert.equal(buttons[0].style, "cancel");
  buttons[1].onPress();
  assert.equal(dispatched, action);
  screen.cleanup();
});

test("a load completed after blur cannot replace the next visit", async () => {
  const old = deferred<any>();
  let reads = 0;
  const { screen } = editor({ songId: song.id, load: async () => ++reads === 1 ? old.promise : { data: { ...song, title: "Visita atual" }, error: null } });
  await screen.flush(); screen.focus(false); await screen.flush(); screen.focus(true); await screen.flush();
  old.resolve({ data: song, error: null }); await screen.flush();
  assert.equal(field(screen, "Título").props.value, "Visita atual");
  screen.cleanup();
});

test("members cannot write and failed edit loads never show an empty creation form", async () => {
  const member = editor({ member: true }); await member.screen.flush();
  assert.equal(member.screen.findAll("TextInput").length, 0);
  assert.equal(save(member.screen), undefined);
  member.screen.cleanup();
  const failed = editor({ songId: song.id, load: async () => ({ data: null, error: "private diagnostic" }) });
  await failed.screen.flush();
  assert.equal(failed.screen.findAll("TextInput").length, 0);
  assert.equal(save(failed.screen), undefined);
  assert.ok(failed.screen.findAll("Text").some((node) => textContent(node).includes("Não foi possível carregar")));
  assert.ok(failed.screen.findAll("Text").every((node) => !textContent(node).includes("private diagnostic")));
  failed.screen.cleanup();
});

test("permission loss before submission stops a previously visible save callback", async () => {
  let writes = 0;
  const { screen, auth } = editor({ save: async () => { writes++; return { data: song, error: null }; } });
  await screen.flush(); field(screen, "Título").props.onChangeText("Rascunho"); await screen.flush();
  const staleButton = save(screen);
  auth.profile.role = "member";
  staleButton.props.onPress(); await screen.flush();
  assert.equal(writes, 0);
  screen.cleanup();
});

test("a confirmed background insert reconciles on return without duplicate creation", async () => {
  const pending = deferred<any>();
  let writes = 0;
  const state = editor({ save: async () => { writes++; return pending.promise; } });
  const { screen } = state;
  await screen.flush(); field(screen, "Título").props.onChangeText("Rascunho"); await screen.flush();
  const originalSave = save(screen).props.onPress;
  originalSave(); await screen.flush();
  screen.focus(false); await screen.flush();
  pending.resolve({ data: song, error: null }); await screen.flush();
  assert.equal(state.back, 0);
  screen.focus(true); await screen.flush();
  assert.equal(field(screen, "Título").props.value, song.title);
  assert.equal(state.back, 1);
  assert.equal(save(screen).props.isLoading, false);
  assert.equal(save(screen).props.disabled, true);
  assert.equal(screen.preventRemove.enabled, false);
  originalSave(); save(screen).props.onPress(); await screen.flush();
  assert.equal(writes, 1);
  screen.cleanup();
});

test("a confirmed save reconciles when focus returns before its response", async () => {
  const pending = deferred<any>();
  let writes = 0;
  const state = editor({ save: async () => { writes++; return pending.promise; } });
  const { screen } = state;
  await screen.flush(); field(screen, "Título").props.onChangeText("Rascunho"); await screen.flush();
  const originalSave = save(screen).props.onPress;
  originalSave(); await screen.flush();
  screen.focus(false); await screen.flush(); screen.focus(true); await screen.flush();
  assert.equal(state.back, 0);
  assert.equal(save(screen).props.isLoading, true);
  field(screen, "Título").props.onChangeText("Não pode mudar durante o envio");
  pending.resolve({ data: song, error: null }); await screen.flush();
  assert.equal(field(screen, "Título").props.value, song.title);
  assert.equal(state.back, 1);
  originalSave(); await screen.flush();
  assert.equal(writes, 1);
  screen.cleanup();
});

for (const confirmedBeforeSwitch of [true, false]) {
  test(`a background save ${confirmedBeforeSwitch ? "confirmed before" : "completed after"} session change cannot reconcile into the new session`, async () => {
    const pending = deferred<any>();
    const state = editor({ save: async () => pending.promise });
    const { screen, auth } = state;
    await screen.flush(); field(screen, "Título").props.onChangeText("Rascunho"); await screen.flush();
    save(screen).props.onPress(); await screen.flush();
    screen.focus(false); await screen.flush();
    if (confirmedBeforeSwitch) { pending.resolve({ data: song, error: null }); await screen.flush(); }
    auth.sessionRevision++;
    auth.session.user.id = "other-user-example";
    auth.profile.id = "other-user-example";
    screen.focus(true); await screen.flush();
    if (!confirmedBeforeSwitch) { pending.resolve({ data: song, error: null }); await screen.flush(); }
    assert.equal(state.back, 0);
    assert.equal(field(screen, "Título").props.value, "");
    assert.equal(screen.preventRemove.enabled, false);
    screen.cleanup();
  });
}

test("an unconfirmed background write keeps the draft for review and retry", async () => {
  const pending = deferred<any>();
  const state = editor({ save: async () => pending.promise });
  const { screen } = state;
  await screen.flush(); field(screen, "Título").props.onChangeText("Rascunho"); await screen.flush();
  save(screen).props.onPress(); await screen.flush(); screen.focus(false); await screen.flush();
  pending.resolve({ data: null, error: "Não foi possível salvar." }); await screen.flush();
  screen.focus(true); await screen.flush();
  assert.equal(field(screen, "Título").props.value, "Rascunho");
  assert.equal(state.back, 0);
  assert.equal(save(screen).props.isLoading, false);
  assert.ok(screen.findAll("Text").some((node) => textContent(node).includes("Confira o catálogo")));
  screen.cleanup();
});
