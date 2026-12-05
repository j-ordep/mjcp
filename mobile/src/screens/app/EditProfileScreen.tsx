import { useColors } from "../../theme/useColors";
import { Text } from "../../components/ui/text";
import { Input } from "../../components/ui/input";
import { useRef, useState } from "react";
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { Avatar } from "react-native-paper";
import { Separator as Divider } from "../../components/ui/separator";
import { SafeAreaView } from "react-native-safe-area-context";
import HeaderSecondary from "../../components/Header/HeaderSecondary";
import DefaultButton from "../../components/button/DefaultButton";
import { updateProfile } from "../../services/profileService";
import { useAuthStore } from "../../stores/useAuthStore";
import {
  getProfileAvatarUri,
  getProfileInitials,
} from "../../utils/profileAvatar";

export default function EditProfileScreen({ navigation }) {
  const colors = useColors();
  const { profile, session, setProfile } = useAuthStore();

  function applyPhoneMask(raw: string) {
    if (!raw) return "";
    const clean = raw.replace(/\D/g, "");
    if (clean.length > 7) {
      return `(${clean.substring(0, 2)}) ${clean.substring(2, 7)}-${clean.substring(7, 11)}`;
    }
    if (clean.length > 2) {
      return `(${clean.substring(0, 2)}) ${clean.substring(2)}`;
    }
    return clean;
  }

  const [name, setName] = useState(profile?.full_name || "");
  const [email, setEmail] = useState(profile?.email || "");
  const [phone, setPhone] = useState(applyPhoneMask(profile?.phone || ""));
  const [isLoading, setIsLoading] = useState(false);

  const emailRef = useRef<any>(null);
  const phoneRef = useRef<any>(null);
  const avatarUrl = getProfileAvatarUri(profile?.avatar_url);

  async function handleSave() {
    if (!name.trim()) {
      Alert.alert("Erro", "O nome não pode ficar vazio.");
      return;
    }

    const rawPhone = phone.replace(/\D/g, "");
    if (rawPhone.length > 0 && rawPhone.length < 10) {
      Alert.alert("Erro", "Telefone inválido. Digite o DDD e o número.");
      return;
    }

    setIsLoading(true);
    const updates = {
      full_name: name.trim(),
      phone: rawPhone,
    };

    const { error } = await updateProfile(session?.user?.id || "", updates);
    setIsLoading(false);

    if (error) {
      Alert.alert(
        "Erro ao salvar perfil",
        "Seus dados nao foram atualizados. Tente novamente em alguns instantes.",
      );
      return;
    }

    if (profile) {
      setProfile({ ...profile, ...updates });
    }

    navigation.goBack();
  }

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.background }}
      edges={["top", "left", "right"]}
    >
      <HeaderSecondary
        title="Editar Perfil"
        onBack={() => navigation.goBack()}
      />

      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.select({
            ios: "padding",
            android: "padding",
            web: undefined,
          })}
          keyboardVerticalOffset={Platform.select({
            ios: 12,
            android: 8,
            web: 0,
          })}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={{ paddingBottom: 40 }}
          >
            <View
              style={{ alignItems: "center", marginTop: 32, marginBottom: 24 }}
            >
              {avatarUrl ? (
                <Avatar.Image
                  size={110}
                  source={{
                    uri: avatarUrl,
                  }}
                />
              ) : (
                <Avatar.Text
                  size={110}
                  label={getProfileInitials(name)}
                  color={colors.foreground}
                  style={{ backgroundColor: colors.muted }}
                />
              )}
              <Text
                style={{
                  textAlign: "center",
                  fontSize: 16,
                  color: colors.mutedForeground,
                  marginTop: 10,
                }}
              >
                Foto de perfil
              </Text>
            </View>

            <View style={{ paddingHorizontal: 24 }}>
              <View style={{ marginBottom: 16 }}>
                <Input
                  label="Nome"
                  value={name}
                  onChangeText={setName}
                  autoCapitalize="words"
                  autoCorrect
                  spellCheck
                  returnKeyType="next"
                  containerStyle={{ backgroundColor: "transparent" }}
                  onSubmitEditing={() => emailRef.current?.focus()}
                />
              </View>
              <View style={{ marginBottom: 16 }}>
                <Input
                  ref={emailRef}
                  label="Email"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  returnKeyType="next"
                  editable={false}
                  containerStyle={{ backgroundColor: "transparent", opacity: 0.6 }}
                  onSubmitEditing={() => phoneRef.current?.focus()}
                />
              </View>
              <View style={{ marginBottom: 16 }}>
                <Input
                  ref={phoneRef}
                  label="Telefone"
                  value={phone}
                  onChangeText={(text) => setPhone(applyPhoneMask(text))}
                  keyboardType="number-pad"
                  maxLength={15}
                  returnKeyType="done"
                  containerStyle={{ backgroundColor: "transparent" }}
                  onSubmitEditing={handleSave}
                />
              </View>
            </View>

            <Divider style={{ marginHorizontal: 24 }} />
            <View
              style={{
                paddingHorizontal: 24,
                paddingTop: 20,
                paddingBottom: 24,
              }}
            >
              {isLoading ? (
                <View className="items-center py-3">
                  <Text style={{ color: colors.mutedForeground }}>Salvando...</Text>
                </View>
              ) : (
                <DefaultButton variant="primary" onPress={handleSave}>
                  Salvar
                </DefaultButton>
              )}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </TouchableWithoutFeedback>
    </SafeAreaView>
  );
}
