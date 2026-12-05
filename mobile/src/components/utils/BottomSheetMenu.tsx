import { useColors } from "../../theme/useColors";
import { Separator } from "../ui/separator";
import { Text } from "../ui/text";
import { Edit3, LogOut, X } from "lucide-react-native";
import { TouchableOpacity } from "react-native";

import ModalBottomSheet from "./BottomSheet";

interface BottomSheetMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onEdit: () => void;
  onLogout: () => void;
}

export default function BottomSheetMenu({
  isOpen,
  onClose,
  onEdit,
  onLogout,
}: BottomSheetMenuProps) {
  const colors = useColors();
  return (
    <ModalBottomSheet isOpen={isOpen} onClose={onClose} height={220} backdropOpacity={0.3}>
      <TouchableOpacity
        onPress={() => {
          onEdit();
          onClose();
        }}
        className="flex-row items-center py-4"
      >
        <Edit3 size={20} color={colors.foreground} style={{ marginRight: 16 }} />
        <Text style={{ fontSize: 16 }}>Editar Perfil</Text>
      </TouchableOpacity>

      <Separator style={{ marginVertical: 8 }} />

      <TouchableOpacity
        onPress={() => {
          onLogout();
          onClose();
        }}
        className="flex-row items-center py-3"
      >
        <LogOut size={20} color={colors.destructive} style={{ marginRight: 16 }} />
        <Text style={{ fontSize: 16, color: colors.destructive }}>Sair</Text>
      </TouchableOpacity>

      <TouchableOpacity
        onPress={onClose}
        className="flex-row items-center justify-center bg-muted rounded-xl mt-5 py-4"
      >
        <X size={20} color={colors.foreground} style={{ marginRight: 8 }} />
        <Text style={{ fontSize: 16 }}>Cancelar</Text>
      </TouchableOpacity>
    </ModalBottomSheet>
  );
}
