import type { Song, SongCategory, UserProfile } from "../types/models";

export const SONG_CATEGORY_OPTIONS = [
  { value: "", label: "Sem categoria" },
  { value: "louvor", label: "Louvor" },
  { value: "adoracao", label: "Adoração" },
  { value: "infantil", label: "Infantil" },
  { value: "outro", label: "Outro" },
] as const;

export type SongWriteInput = Pick<Song, "title" | "artist" | "key" | "bpm" | "category" | "lyrics_url">;
export type SongFormValues = { title: string; artist: string; key: string; bpm: string; category: string; lyrics_url: string };

export const EMPTY_SONG_FORM: SongFormValues = { title: "", artist: "", key: "", bpm: "", category: "", lyrics_url: "" };

export function songToForm(song: Song): SongFormValues {
  return { title: song.title, artist: song.artist ?? "", key: song.key ?? "", bpm: song.bpm?.toString() ?? "", category: song.category ?? "", lyrics_url: song.lyrics_url ?? "" };
}

export function isSafeSongUrl(value: string): boolean {
  if (!/^https?:\/\//i.test(value) || value.length > 2048 || /[\s\\\u0000-\u001f\u007f]/.test(value)) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function normalizeSongInput(input: SongWriteInput): { data: SongWriteInput; error: null } | { data: null; error: string } {
  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (!title || title.length > 200) return { data: null, error: "Informe um título de 1 a 200 caracteres." };
  for (const [field, limit, label] of [["artist", 200, "artista"], ["key", 12, "tom"], ["lyrics_url", 2048, "link"]] as const) {
    if (input[field] != null && (typeof input[field] !== "string" || input[field].trim().length > limit)) {
      return { data: null, error: `O campo ${label} deve ter no máximo ${limit} caracteres.` };
    }
  }
  if (input.bpm != null && (typeof input.bpm !== "number" || !Number.isInteger(input.bpm) || input.bpm < 1 || input.bpm > 400)) {
    return { data: null, error: "Informe um BPM inteiro entre 1 e 400." };
  }
  if (input.category != null && !SONG_CATEGORY_OPTIONS.some((option) => option.value !== "" && option.value === input.category)) {
    return { data: null, error: "Selecione uma categoria válida." };
  }
  const lyrics_url = input.lyrics_url?.trim() || null;
  if (lyrics_url && !isSafeSongUrl(lyrics_url)) return { data: null, error: "Informe um link HTTP ou HTTPS válido, sem usuário ou senha." };
  return { data: { title, artist: input.artist?.trim() || null, key: input.key?.trim() || null, bpm: input.bpm ?? null, category: input.category ?? null, lyrics_url }, error: null };
}

export function validateSongForm(form: SongFormValues) {
  const bpm = form.bpm.trim();
  if (bpm && !/^\d+$/.test(bpm)) return { data: null, error: "Informe um BPM inteiro entre 1 e 400." };
  return normalizeSongInput({ ...form, bpm: bpm ? Number(bpm) : null, category: (form.category || null) as SongCategory | null });
}

// A cached leadership list must belong to the current user before enabling controls.
// Database RLS remains responsible for authorizing each write.
export function canManageSongCatalog(userId: string | undefined, profile: Pick<UserProfile, "id" | "role"> | null, scope: {
  userMinistriesUserId: string | null;
  userMinistries: readonly { is_leader: boolean }[];
  error: string | null;
}): boolean {
  return !!userId && ((profile?.id === userId && profile.role === "admin") || (
    scope.userMinistriesUserId === userId && !scope.error && scope.userMinistries.some((item) => item.is_leader)
  ));
}
