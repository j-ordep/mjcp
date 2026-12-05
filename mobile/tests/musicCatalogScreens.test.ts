import test from "node:test";
import assert from "node:assert/strict";
import { deferred, mountScreen, textContent } from "./screenTestHelpers";
import * as songForm from "../src/utils/songForm";

const song = { id: "song-example", title: "Título exemplo", artist: "Artista exemplo", key: null, bpm: null, category: null, lyrics_url: "https://example.com/letra", created_at: "2026-01-01T00:00:00Z" };

function modules(role: string, overrides: Record<string, any> = {}) {
  const auth = { session: { user: { id: "user-example" } }, profile: { id: "user-example", role }, sessionRevision: 1 };
  const scope = { userMinistries: [], userMinistriesUserId: "user-example", error: null, fetchUserMinistries: async () => {} };
  return {
    useAuthStore: { useAuthStore: Object.assign(() => auth, { getState: () => auth }) },
    useMinistryStore: { useMinistryStore: Object.assign(() => scope, { getState: () => scope }) },
    songForm,
    musicService: { getSongsCatalog: async () => ({ data: [song], error: null }), getSongById: async () => ({ data: song, error: null }) },
    ...overrides,
  };
}

test("catalog members retain search and details while only managers see registration", async () => {
  const screen = mountScreen("src/screens/app/MusicScreen.tsx", modules("member"));
  await screen.flush();
  assert.equal(screen.findAll("DefaultButton").length, 0);
  assert.equal(screen.findAll("TouchableOpacity").length, 1);
  screen.findAll("TextInput")[0].props.onChangeText("sem resultado"); await screen.flush();
  assert.equal(screen.findAll("TouchableOpacity").length, 0);
  screen.findAll("TextInput")[0].props.onChangeText("artista"); await screen.flush();
  let destination: any;
  (screen.navigation as any).navigate = (...args: any[]) => { destination = args; };
  screen.findAll("TouchableOpacity")[0].props.onPress();
  assert.deepEqual(JSON.parse(JSON.stringify(destination)), ["MusicDetails", { songId: song.id }]);
  screen.cleanup();
  const admin = mountScreen("src/screens/app/MusicScreen.tsx", modules("admin"));
  await admin.flush();
  assert.equal(textContent(admin.findAll("DefaultButton")[0]), "Cadastrar música");
  admin.cleanup();
});

test("song detail blocks unsafe legacy URLs before consulting Linking", async () => {
  let checked = 0, opened = 0;
  const screen = mountScreen("src/screens/app/MusicDetailsScreen.tsx", modules("member", {
    musicService: { getSongById: async () => ({ data: { ...song, lyrics_url: "javascript:alert(1)" }, error: null }) },
    "react-native": { View: "View", ScrollView: "ScrollView", Alert: { alert() {} }, Linking: { canOpenURL: async () => { checked++; return true; }, openURL: async () => { opened++; } } },
  }), {}, { route: { params: { songId: song.id } } });
  await screen.flush();
  screen.findAll("DefaultButton").find((node) => textContent(node) === "Abrir letra / cifra")!.props.onPress();
  await screen.flush();
  assert.equal(checked, 0);
  assert.equal(opened, 0);
  screen.cleanup();
});

test("a delayed link capability result does not open after leaving the detail", async () => {
  const pending = deferred<boolean>();
  let opened = 0;
  const screen = mountScreen("src/screens/app/MusicDetailsScreen.tsx", modules("admin", {
    "react-native": { View: "View", ScrollView: "ScrollView", Alert: { alert() {} }, Linking: { canOpenURL: async () => pending.promise, openURL: async () => { opened++; } } },
  }), {}, { route: { params: { songId: song.id } } });
  await screen.flush();
  assert.ok(screen.findAll("DefaultButton").some((node) => textContent(node) === "Editar música"));
  screen.findAll("DefaultButton").find((node) => textContent(node) === "Abrir letra / cifra")!.props.onPress();
  screen.focus(false); await screen.flush();
  pending.resolve(true); await screen.flush();
  assert.equal(opened, 0);
  screen.cleanup();
});

test("catalog refocus clears a category that disappeared after editing its last song", async () => {
  let catalog = [{ ...song, category: "louvor" as string | null }];
  const screen = mountScreen("src/screens/app/MusicScreen.tsx", modules("member", {
    musicService: { getSongsCatalog: async () => ({ data: catalog, error: null }) },
  }));
  await screen.flush();
  screen.findAll("SelectField")[0].props.onValueChange("louvor"); await screen.flush();
  assert.equal(screen.findAll("SelectField")[0].props.value, "louvor");
  assert.equal(screen.findAll("TouchableOpacity").length, 1);
  screen.focus(false); await screen.flush();
  catalog = [{ ...song, category: null }];
  screen.focus(true); await screen.flush();
  assert.equal(screen.findAll("SelectField").length, 0);
  assert.equal(screen.findAll("TouchableOpacity").length, 1);
  assert.ok(screen.findAll("Text").some((node) => textContent(node) === song.title));
  screen.cleanup();
});
