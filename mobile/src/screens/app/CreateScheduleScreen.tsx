import { StatusBar } from "expo-status-bar";
import {
  useFocusEffect,
  useIsFocused,
  useNavigation,
  usePreventRemove,
} from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Modal, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import DefaultButton from "../../components/button/DefaultButton";
import ScheduleDatePicker from "../../components/schedule/ScheduleDatePicker";
import ScheduleWizardHeader from "../../components/schedule/ScheduleWizardHeader";
import { SelectField } from "../../components/ui/select-field";
import { Text } from "../../components/ui/text";
import { getManageableMinistries } from "../../services/ministryService";
import { saveMonthlyDraft } from "../../services/monthlyScheduleService";
import { useAuthStore } from "../../stores/useAuthStore";
import { useColors } from "../../theme/useColors";
import type { Ministry } from "../../types/models";
import type { RootStackParamList } from "../../types/navigation";
import { getChurchDate } from "../../utils/monthlySchedule";

export default function CreateScheduleScreen() {
  const colors = useColors();
  const focused = useIsFocused();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { profile, session, sessionRevision } = useAuthStore();
  const today = getChurchDate();
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [dates, setDates] = useState<string[]>([]);
  const [ministries, setMinistries] = useState<Ministry[]>([]);
  const [ministryId, setMinistryId] = useState<string | null>(null);
  const [loadedRevision, setLoadedRevision] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [allowLeave, setAllowLeave] = useState(false);
  const [discard, setDiscard] = useState<(() => void) | null>(null);
  const [changeContext, setChangeContext] = useState<(() => void) | null>(null);
  const active = useRef(false),
    requestRevision = useRef(0),
    saveLock = useRef(false);
  const owner = useRef({ sessionRevision, ministryId: null as string | null });
  const saved = useRef<{ id: string; home: boolean } | null>(null);
  const isAdmin = profile?.role === "admin";
  const current = () =>
    active.current &&
    useAuthStore.getState().sessionRevision === sessionRevision;
  function finish(id: string, home: boolean) {
    setAllowLeave(true);
    setTimeout(() => {
      if (!current()) return;
      if (home) navigation.goBack();
      else navigation.replace("MonthlyPlan", { planId: id });
    }, 0);
  }
  usePreventRemove(!allowLeave && (dates.length > 0 || saving), ({ data }) => {
    if (!saveLock.current)
      setDiscard(() => () => navigation.dispatch(data.action));
  });
  const load = useCallback(async () => {
    const request = ++requestRevision.current;
    const valid = () =>
      active.current &&
      request === requestRevision.current &&
      sessionRevision === useAuthStore.getState().sessionRevision;
    if (owner.current.sessionRevision !== sessionRevision) {
      owner.current = { sessionRevision, ministryId: null };
      saved.current = null;
      setDates([]);
      setMinistryId(null);
      setAllowLeave(false);
    }
    if (saved.current) {
      finish(saved.current.id, saved.current.home);
      return;
    }
    setLoading(true);
    setSaving(saveLock.current);
    setError(null);
    setLoadedRevision(null);
    try {
      if (!session?.user.id) {
        if (valid()) setMinistries([]);
        return;
      }
      const result = await getManageableMinistries({
        userId: session.user.id,
        isAdmin,
      });
      if (!valid()) return;
      if (result.error) {
        setError("Não foi possível carregar os ministérios. Tente novamente.");
        setMinistries([]);
        return;
      }
      const available = (result.data ?? []).filter(
        (ministry) =>
          isAdmin || ("is_leader" in ministry && ministry.is_leader),
      );
      const previous = owner.current.ministryId;
      const next =
        available.length === 1
          ? available[0].id
          : available.some((ministry) => ministry.id === previous)
            ? previous
            : null;
      if (previous !== next) setDates([]);
      owner.current.ministryId = next;
      setMinistryId(next);
      setMinistries(available);
      setLoadedRevision(sessionRevision);
    } catch {
      if (valid())
        setError("Não foi possível carregar os ministérios. Tente novamente.");
    } finally {
      if (valid()) setLoading(false);
    }
  }, [session?.user.id, sessionRevision, isAdmin]);
  useFocusEffect(
    useCallback(() => {
      active.current = true;
      void load();
      return () => {
        active.current = false;
        requestRevision.current++;
      };
    }, [load]),
  );
  const selected = ministries.find((ministry) => ministry.id === ministryId);
  const selectedDates = dates
    .filter((date) => date >= today && date.startsWith(month))
    .sort();
  const canCreate =
    loadedRevision === sessionRevision && !loading && !!selected && !saving;
  function change(action: () => void) {
    if (saveLock.current) return;
    if (dates.length) setChangeContext(() => action);
    else action();
  }
  async function persist(home = false) {
    if (
      saveLock.current ||
      !current() ||
      !canCreate ||
      !ministryId ||
      !selectedDates.length
    )
      return;
    if (saved.current) {
      finish(saved.current.id, home);
      return;
    }
    saveLock.current = true;
    setSaving(true);
    setError(null);
    const visit = requestRevision.current;
    try {
      const result = await saveMonthlyDraft({
        planId: null,
        ministryId,
        referenceMonth: `${month}-01`,
        occurrences: selectedDates.map((date) => ({
          date,
          time: null,
          title: null,
          notes: null,
          assignments: [],
        })),
      });
      if (useAuthStore.getState().sessionRevision !== sessionRevision) return;
      if (result.data?.id) saved.current = { id: result.data.id, home };
      if (!active.current || requestRevision.current !== visit) return;
      if (result.error || !result.data?.id)
        setError(result.error || "Não foi possível salvar o rascunho.");
      else finish(result.data.id, home);
    } catch {
      if (current() && requestRevision.current === visit)
        setError(
          "Não foi possível conectar. Seus dias continuam selecionados.",
        );
    } finally {
      saveLock.current = false;
      if (current()) setSaving(false);
    }
  }
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.ink }}
      edges={["top", "left", "right"]}
    >
      <View className="flex-1 bg-background">
        {focused ? <StatusBar style="light" /> : null}
        <ScheduleWizardHeader
          title="Criar escala"
          step={0}
          onBack={() => navigation.goBack()}
          onSave={() => void persist(true)}
          disabled={saving}
        />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 20, gap: 20 }}
        >
          <View className="gap-2">
            <Text className="text-3xl font-bold tracking-tight">
              Quando vamos servir?
            </Text>
            <Text className="text-base text-muted-foreground">
              Selecione os dias da escala deste mês.
            </Text>
          </View>
          {loading ? (
            <ActivityIndicator
              color={colors.foreground}
              accessibilityLabel="Carregando ministérios"
            />
          ) : null}
          {!loading && ministries.length > 0 ? (
            <>
              {ministries.length === 1 ? (
                <View
                  testID="fixed-ministry"
                  style={{
                    backgroundColor: colors.ink,
                    borderRadius: 16,
                    padding: 18,
                    gap: 6,
                  }}
                >
                  <Text
                    style={{
                      color: colors.inkMuted,
                      fontSize: 11,
                      fontWeight: "600",
                    }}
                  >
                    MINISTÉRIO
                  </Text>
                  <Text
                    style={{
                      color: colors.inkForeground,
                      fontSize: 17,
                      fontWeight: "600",
                    }}
                  >
                    {selected?.name}
                  </Text>
                </View>
              ) : (
                <SelectField
                  label="Ministério"
                  value={ministryId}
                  disabled={saving}
                  options={ministries.map((ministry) => ({
                    value: ministry.id,
                    label: ministry.name,
                  }))}
                  onValueChange={(id) => {
                    if (
                      id !== ministryId &&
                      ministries.some((ministry) => ministry.id === id)
                    )
                      change(() => {
                        owner.current.ministryId = id;
                        setMinistryId(id);
                        setDates([]);
                      });
                  }}
                />
              )}
              {selected ? (
                <ScheduleDatePicker
                  key={`${month}-${!!changeContext}`}
                  month={month}
                  dates={selectedDates}
                  minimumDate={today}
                  disabled={saving}
                  onDatesChange={(next) => {
                    if (!saveLock.current) {
                      setDates(next);
                      setError(null);
                    }
                  }}
                  onMonthChange={(next) =>
                    change(() => {
                      setMonth(next);
                      setDates([]);
                    })
                  }
                />
              ) : null}
            </>
          ) : !loading && !error ? (
            <Text className="text-muted-foreground">
              Sem permissão para criar escala. É preciso ser admin ou líder de
              um ministério.
            </Text>
          ) : null}
          {error ? (
            <View className="gap-3">
              <Text accessibilityRole="alert" className="text-destructive">
                {error}
              </Text>
              {!loadedRevision ? (
                <DefaultButton variant="outline" onPress={() => void load()}>
                  Tentar novamente
                </DefaultButton>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
        <SafeAreaView
          edges={["bottom"]}
          className="gap-3 border-t border-border bg-card px-5 pt-4 pb-4"
        >
          <Text className="text-center text-xs text-muted-foreground">
            Continuar guarda um rascunho privado. A equipe só será avisada na
            publicação.
          </Text>
          <DefaultButton
            variant="highlight"
            isLoading={saving}
            disabled={!canCreate || !selectedDates.length}
            onPress={() => void persist()}
          >{`Montar equipes · ${selectedDates.length} ${selectedDates.length === 1 ? "dia" : "dias"}`}</DefaultButton>
        </SafeAreaView>
      </View>
      <Modal
        visible={!!discard || !!changeContext}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setDiscard(null);
          setChangeContext(null);
        }}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: colors.overlay,
            justifyContent: "center",
            padding: 24,
          }}
        >
          <View className="gap-4 rounded-2xl bg-card p-5">
            <Text className="text-xl font-semibold">
              {changeContext
                ? "Alterar mês ou ministério?"
                : "Sair da criação?"}
            </Text>
            <Text className="text-muted-foreground">
              {changeContext
                ? "Os dias selecionados serão limpos."
                : "Os dias selecionados ainda não foram salvos."}
            </Text>
            <DefaultButton
              variant="highlight"
              onPress={() => {
                if (saveLock.current) return;
                if (changeContext) {
                  const action = changeContext;
                  setChangeContext(null);
                  action();
                } else if (discard) {
                  const action = discard;
                  setAllowLeave(true);
                  setDiscard(null);
                  setTimeout(action, 0);
                }
              }}
            >
              {changeContext ? "Alterar e limpar dias" : "Descartar e sair"}
            </DefaultButton>
            <DefaultButton
              variant="outline"
              onPress={() => {
                setDiscard(null);
                setChangeContext(null);
              }}
            >
              Continuar criando
            </DefaultButton>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
