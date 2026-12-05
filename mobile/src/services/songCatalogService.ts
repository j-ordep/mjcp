import { supabase } from "../lib/supabase";
import type { Song } from "../types/models";
import { normalizeSongInput, type SongWriteInput } from "../utils/songForm";

const SONG_COLUMNS = "id,title,artist,key,bpm,category,lyrics_url,created_at";
const SAVE_ERROR = "Não foi possível salvar a música. Verifique sua permissão e tente novamente.";

// Only catalog fields are writable; identifiers and server timestamps never enter the payload.
export async function saveCatalogSong(input: SongWriteInput, songId?: string): Promise<{ data: Song | null; error: string | null }> {
  const validated = normalizeSongInput(input);
  if (validated.error || !validated.data) return { data: null, error: validated.error };
  if (songId !== undefined && !songId.trim()) return { data: null, error: SAVE_ERROR };
  try {
    const query = songId === undefined
      ? supabase.from("songs").insert(validated.data)
      : supabase.from("songs").update(validated.data).eq("id", songId);
    const { data, error } = await query.select(SONG_COLUMNS).single();
    if (error || !data || typeof data.id !== "string" || !data.id || (songId !== undefined && data.id !== songId)) {
      return { data: null, error: SAVE_ERROR };
    }
    return { data: data as Song, error: null };
  } catch {
    return { data: null, error: SAVE_ERROR };
  }
}
