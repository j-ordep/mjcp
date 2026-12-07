import test from "node:test";
import assert from "node:assert/strict";
import { loadServiceModule } from "./serviceTestHelpers";
import { canManageSongCatalog, isSafeSongUrl, validateSongForm, EMPTY_SONG_FORM } from "../src/utils/songForm";

type CatalogService = typeof import("../src/services/songCatalogService");
const input = { title: "  Música exemplo  ", artist: " Artista exemplo ", key: " G ", bpm: 120, category: "louvor" as const, lyrics_url: " https://example.com/letra " };

function service(response: { data?: any; error?: any } = {}) {
  const calls: any[] = [];
  const query: any = {};
  for (const method of ["insert", "update", "eq", "select"]) query[method] = (...args: any[]) => { calls.push([method, ...args]); return query; };
  query.single = async () => { calls.push(["single"]); return { data: response.data ?? null, error: response.error ?? null }; };
  const loaded = loadServiceModule<CatalogService>("../src/services/songCatalogService", { from: (table: string) => {
    calls.push(["from", table]); return query;
  } });
  return { ...loaded, calls };
}

test("catalog insert trims values, sends only writable fields and requires the returned row", async () => {
  const { saveCatalogSong, calls } = service({ data: { ...input, id: "song-example" } });
  const result = await saveCatalogSong({ ...input, id: "injected-id", created_at: "injected-date", lyrics: "not a column" } as any);
  assert.equal(result.error, null);
  assert.equal(result.data?.id, "song-example");
  assert.deepEqual(calls[1], ["insert", { title: "Música exemplo", artist: "Artista exemplo", key: "G", bpm: 120, category: "louvor", lyrics_url: "https://example.com/letra" }]);
  assert.deepEqual(calls.slice(-2), [["select", "id,title,artist,key,bpm,category,lyrics_url,created_at"], ["single"]]);
});

test("catalog update filters the song id and clears optional fields explicitly", async () => {
  const { saveCatalogSong, calls } = service({ data: { ...input, id: "song-example" } });
  const result = await saveCatalogSong({ title: "Título", artist: " ", key: null, bpm: null, category: null, lyrics_url: null }, "song-example");
  assert.equal(result.error, null);
  assert.deepEqual(calls[1], ["update", { title: "Título", artist: null, key: null, bpm: null, category: null, lyrics_url: null }]);
  assert.deepEqual(calls[2], ["eq", "id", "song-example"]);
});

test("empty or RLS denied writes cannot report success or leak database messages", async () => {
  for (const response of [{}, { error: { message: "permission denied for songs: private diagnostic" } }, { data: { id: "wrong-song" } }]) {
    const { saveCatalogSong } = service(response);
    const result = await saveCatalogSong(input, "song-example");
    assert.equal(result.data, null);
    assert.equal(result.error, "Não foi possível salvar a música. Verifique sua permissão e tente novamente.");
  }
});

test("invalid catalog values are rejected before any database call", async () => {
  const { saveCatalogSong, calls } = service();
  for (const invalid of [{ title: " " }, { title: "a".repeat(201) }, { artist: "a".repeat(201) }, { key: "a".repeat(13) }, { bpm: 0 }, { bpm: 401 }, { bpm: 2.5 }, { bpm: NaN }, { category: "unknown" }, { lyrics_url: "javascript:alert(1)" }, { lyrics_url: "https://example.com/" + "x".repeat(2048) }]) {
    const result = await saveCatalogSong({ ...input, ...invalid } as any);
    assert.equal(result.data, null);
    assert.ok(result.error);
  }
  assert.equal(calls.length, 0);
});

test("song form accepts blank optional values and rejects ambiguous numeric strings", () => {
  const result = validateSongForm({ ...EMPTY_SONG_FORM, title: " Título " });
  assert.deepEqual(result.data, { title: "Título", artist: null, key: null, bpm: null, category: null, lyrics_url: null });
  for (const bpm of ["1e2", "120.5", "0", "401", "-1", "1,2"]) {
    assert.ok(validateSongForm({ ...EMPTY_SONG_FORM, title: "Título", bpm }).error);
  }
  assert.equal(validateSongForm({ ...EMPTY_SONG_FORM, title: "Título", bpm: "400" }).data?.bpm, 400);
});

test("song links accept only explicit HTTP(S) without credentials or control characters", () => {
  for (const url of ["https://example.com/letra?q=teste#parte", "http://example.com/cifra"]) assert.equal(isSafeSongUrl(url), true);
  for (const url of ["javascript:alert(1)", "data:text/html,test", "file:///tmp/song", "//example.com/song", "https://user:pass@example.com/song", "https://user@example.com", "https://example.com/\npath", "https:\\example.com", "https://", ""]) assert.equal(isSafeSongUrl(url), false, url);
});

test("catalog controls require a current admin profile or confirmed own leadership", () => {
  const scope = { userMinistriesUserId: "user-example", userMinistries: [{ is_leader: true }], error: null };
  assert.equal(canManageSongCatalog("user-example", null, scope), true);
  assert.equal(canManageSongCatalog("user-example", null, { ...scope, error: "failed" }), false);
  assert.equal(canManageSongCatalog("other-user", null, scope), false);
  assert.equal(canManageSongCatalog("user-example", { id: "other-user", role: "admin" }, { ...scope, userMinistries: [] }), false);
  assert.equal(canManageSongCatalog("user-example", { id: "user-example", role: "admin" }, { ...scope, error: "failed" }), true);
  assert.equal(canManageSongCatalog(undefined, { id: "user-example", role: "admin" }, scope), false);
});
