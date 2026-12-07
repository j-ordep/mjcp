import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect, useNavigation, usePreventRemove, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import HeaderSecondary from "../../components/Header/HeaderSecondary";
import DefaultButton from "../../components/button/DefaultButton";
import { Input } from "../../components/ui/input";
import { SelectField } from "../../components/ui/select-field";
import { Text } from "../../components/ui/text";
import { getSongById } from "../../services/musicService";
import { saveCatalogSong } from "../../services/songCatalogService";
import { useAuthStore } from "../../stores/useAuthStore";
import { useMinistryStore } from "../../stores/useMinistryStore";
import { useColors } from "../../theme/useColors";
import type { RootStackParamList } from "../../types/navigation";
import type { Song } from "../../types/models";
import { canManageSongCatalog, EMPTY_SONG_FORM, SONG_CATEGORY_OPTIONS, songToForm, validateSongForm, type SongFormValues } from "../../utils/songForm";

const LOAD_ERROR = "Não foi possível carregar a música. Tente novamente.";
const SAVE_ERROR = "Não foi possível salvar a música. Tente novamente.";
const REVIEW_SAVE = "A tela mudou durante o salvamento. Confira o catálogo antes de salvar novamente.";

export default function SongEditorScreen() {
  const colors = useColors();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, "SongEditor">>();
  const songId = route.params?.songId;
  const { session, profile, sessionRevision } = useAuthStore();
  const scope = useMinistryStore();
  const { fetchUserMinistries } = scope;
  const userId = session?.user.id;
  const canEdit = canManageSongCatalog(userId, profile, scope);
  const [form, setForm] = useState<SongFormValues>({ ...EMPTY_SONG_FORM });
  const [baseline, setBaseline] = useState(JSON.stringify(EMPTY_SONG_FORM));
  const [loading, setLoading] = useState(!!songId);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState<{ contextKey: string } | null>(null);
  const active = useRef(false);
  const revision = useRef(0);
  const saving = useRef<string | null>(null);
  const needsSaveReview = useRef(false);
  const initialized = useRef<string | null>(null);
  const contextKey = `${sessionRevision}:${userId ?? "anonymous"}:${songId ?? "new"}`;
  const currentContext = useRef(contextKey);
  currentContext.current = contextKey;
  const confirmedSave = useRef<{ contextKey: string; song: Song } | null>(null);
  const navigatedContext = useRef<string | null>(null);
  const dirty = JSON.stringify(form) !== baseline;
  const isCurrentSession = () => useAuthStore.getState().sessionRevision === sessionRevision && useAuthStore.getState().session?.user.id === userId;

  const reconcileSavedSong = useCallback((song: Song) => {
    const savedForm = songToForm(song);
    initialized.current = contextKey;
    needsSaveReview.current = false;
    setForm(savedForm);
    setBaseline(JSON.stringify(savedForm));
    setError(null);
    setSaved({ contextKey });
  }, [contextKey]);

  const loadSong = useCallback(async () => {
    const request = ++revision.current;
    setLoading(!!songId);
    setLoadFailed(false);
    setError(null);
    setSaved(null);
    let nextForm = { ...EMPTY_SONG_FORM };
    if (songId) {
      try {
        const result = await getSongById(songId);
        if (request !== revision.current || !active.current || useAuthStore.getState().sessionRevision !== sessionRevision) return;
        if (result.error || !result.data) throw new Error("not found");
        nextForm = songToForm(result.data);
      } catch {
        if (request !== revision.current || !active.current || useAuthStore.getState().sessionRevision !== sessionRevision) return;
        setLoadFailed(true);
        setError(LOAD_ERROR);
        setLoading(false);
        return;
      }
    }
    initialized.current = contextKey;
    setForm(nextForm);
    setBaseline(JSON.stringify(nextForm));
    setLoading(false);
  }, [songId, sessionRevision, contextKey]);

  useFocusEffect(useCallback(() => {
    active.current = true;
    setIsSaving(saving.current === contextKey);
    if (needsSaveReview.current) setError(REVIEW_SAVE);
    void fetchUserMinistries(true);
    const confirmed = confirmedSave.current;
    if (confirmed?.contextKey === contextKey && useAuthStore.getState().sessionRevision === sessionRevision) {
      // A confirmed insert remains successful even if its response arrived off screen.
      reconcileSavedSong(confirmed.song);
    } else if (initialized.current !== contextKey) void loadSong();
    return () => { active.current = false; revision.current++; };
  }, [contextKey, sessionRevision, loadSong, fetchUserMinistries, reconcileSavedSong]));

  usePreventRemove((dirty || isSaving) && isCurrentSession() && saved?.contextKey !== contextKey, ({ data }) => {
    if (saving.current === contextKey) {
      Alert.alert("Salvando música", "Aguarde a conclusão para sair.");
      return;
    }
    Alert.alert("Descartar alterações?", "A música ainda não foi salva.", [
      { text: "Continuar editando", style: "cancel" },
      { text: "Descartar", style: "destructive", onPress: () => {
        if (saving.current !== contextKey && active.current && isCurrentSession()) navigation.dispatch(data.action);
      } },
    ]);
  });

  useEffect(() => {
    if (saved?.contextKey === contextKey && active.current && isCurrentSession() && navigatedContext.current !== contextKey) {
      navigatedContext.current = contextKey;
      navigation.goBack();
    }
  }, [saved, navigation, contextKey, sessionRevision]);

  const change = (field: keyof SongFormValues, value: string) => {
    if (saving.current === contextKey || confirmedSave.current?.contextKey === contextKey) return;
    setForm((previous) => ({ ...previous, [field]: value }));
    setError(null);
  };

  const save = async () => {
    if (saving.current === contextKey || confirmedSave.current?.contextKey === contextKey || loading || loadFailed || !active.current || !isCurrentSession()) return;
    const auth = useAuthStore.getState();
    if (!canManageSongCatalog(auth.session?.user.id, auth.profile, useMinistryStore.getState())) {
      setError("Seu acesso não permite cadastrar ou editar músicas.");
      return;
    }
    const validated = validateSongForm(form);
    if (validated.error || !validated.data) { setError(validated.error); return; }
    const request = ++revision.current;
    saving.current = contextKey;
    needsSaveReview.current = false;
    setIsSaving(true);
    setError(null);
    try {
      const result = await saveCatalogSong(validated.data, songId);
      if (!isCurrentSession() || currentContext.current !== contextKey) return;
      if (!result.error && result.data) {
        confirmedSave.current = { contextKey, song: result.data };
        // The save lock prevented edits while this request was pending, so this
        // confirmed result is safe to reconcile after a same-context focus change.
        if (active.current) reconcileSavedSong(result.data);
        return;
      }
      if (request !== revision.current || !active.current) {
        needsSaveReview.current = true;
        if (active.current) setError(REVIEW_SAVE);
        return;
      }
      setError(result.error ?? SAVE_ERROR);
    } catch {
      if (isCurrentSession() && currentContext.current === contextKey) {
        if (request !== revision.current || !active.current) {
          needsSaveReview.current = true;
          if (active.current) setError(REVIEW_SAVE);
        } else setError(SAVE_ERROR);
      }
    } finally {
      if (saving.current === contextKey) saving.current = null;
      if (active.current && isCurrentSession() && currentContext.current === contextKey) setIsSaving(false);
    }
  };

  const checkingAccess = !!userId && !canEdit && scope.userMinistriesUserId !== userId && !scope.error;
  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top", "left", "right"]}>
      <HeaderSecondary title={songId ? "Editar música" : "Cadastrar música"} onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 18 }}>
          {loading ? <ActivityIndicator color={colors.primary} /> : loadFailed ? (
            <DefaultButton variant="outline" onPress={() => void loadSong()}>Tentar novamente</DefaultButton>
          ) : !canEdit ? (
            <>
              <Text>{checkingAccess ? "Verificando permissão..." : "Seu acesso não permite cadastrar ou editar músicas."}</Text>
              {scope.error ? <DefaultButton variant="outline" onPress={() => void fetchUserMinistries(true)}>Tentar novamente</DefaultButton> : null}
            </>
          ) : (
            <>
              <Text style={{ color: colors.mutedForeground }}>Cadastre os dados da música e, se desejar, um link para a letra ou cifra.</Text>
              <Input label="Título" value={form.title} onChangeText={(value) => change("title", value)} maxLength={200} editable={!isSaving} />
              <Input label="Artista (opcional)" value={form.artist} onChangeText={(value) => change("artist", value)} maxLength={200} editable={!isSaving} />
              <Input label="Tom (opcional)" value={form.key} onChangeText={(value) => change("key", value)} maxLength={12} autoCapitalize="none" editable={!isSaving} placeholder="Ex.: G, Bb, C#" />
              <Input label="BPM (opcional)" value={form.bpm} onChangeText={(value) => change("bpm", value)} keyboardType="number-pad" maxLength={3} editable={!isSaving} hint="Número inteiro entre 1 e 400." />
              <SelectField label="Categoria (opcional)" value={form.category} options={SONG_CATEGORY_OPTIONS} onValueChange={(value) => change("category", value)} disabled={isSaving} />
              <Input label="Link para letra / cifra (opcional)" value={form.lyrics_url} onChangeText={(value) => change("lyrics_url", value)} maxLength={2048} autoCapitalize="none" autoCorrect={false} keyboardType="url" editable={!isSaving} placeholder="https://" />
              <DefaultButton onPress={() => void save()} isLoading={isSaving} disabled={saved?.contextKey === contextKey || (songId ? !dirty : false)}>Salvar música</DefaultButton>
            </>
          )}
          {error ? <View accessibilityLiveRegion="polite"><Text style={{ color: colors.destructive }}>{error}</Text></View> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
