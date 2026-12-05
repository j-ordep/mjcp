import { Text } from "../ui/text";
import { View } from "react-native";
import { IconButton } from "react-native-paper";
import { ChevronLeft, MoreVertical } from "lucide-react-native";
import { useColors } from "../../theme/useColors";

interface ProfileHeaderProps {
  onBack: () => void;
  onMenu: () => void;
}

export default function ProfileHeader(props: ProfileHeaderProps) {
  const colors = useColors();
  return (
    <View className="flex-row items-center justify-between bg-card px-1.5 pt-1.5">
      <IconButton
        icon={() => <ChevronLeft size={24} color={colors.foreground} />}
        accessibilityLabel="Voltar"
        onPress={props.onBack} />
      <Text style={{ fontWeight: "bold", fontSize: 18 }}>Perfil</Text>
      <IconButton icon={() => <MoreVertical size={24} color={colors.foreground} />}
        accessibilityLabel="Abrir opções do perfil"
        onPress={props.onMenu} />
    </View>
  );
}
