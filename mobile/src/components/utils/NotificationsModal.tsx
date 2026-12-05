import { useColors } from "../../theme/useColors";
import { Text } from "../ui/text";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  TouchableOpacity,
  View,
} from "react-native";
import { Modal, Portal } from "react-native-paper";
import { Separator as Divider } from "../ui/separator";
import type { RootStackParamList } from "../../types/navigation";
import type { AppNotification } from "../../services/notificationService";
import { useNotificationStore } from "../../stores/useNotificationStore";
import { getNotificationNavigationTarget } from "../../types/notifications";
import { formatDateTime } from "../../utils/formatDate";
import DefaultButton from "../button/DefaultButton";

interface NotificationsModalProps {
  visible: boolean;
  onDismiss: () => void;
}

export default function NotificationsModal({
  visible,
  onDismiss,
}: NotificationsModalProps) {
  const colors = useColors();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [isMarkingAllAsRead, setIsMarkingAllAsRead] = useState(false);
  const notifications = useNotificationStore((state) => state.notifications);
  const isLoading = useNotificationStore((state) => state.isLoading);
  const errorMessage = useNotificationStore((state) => state.error);
  const refreshNotifications = useNotificationStore(
    (state) => state.refreshNotifications,
  );
  const refreshUnreadCount = useNotificationStore(
    (state) => state.refreshUnreadCount,
  );
  const markAsRead = useNotificationStore((state) => state.markAsRead);
  const markAllAsRead = useNotificationStore((state) => state.markAllAsRead);

  const loadNotifications = async () => {
    await Promise.all([refreshNotifications(), refreshUnreadCount()]);
  };

  useEffect(() => {
    if (!visible) return;
    void loadNotifications();
  }, [visible]);

  const handleNotificationPress = async (notification: AppNotification) => {
    if (!notification.read) {
      await markAsRead(notification.id);
    }

    const navigationTarget = getNotificationNavigationTarget({
      type: notification.type,
      data: notification.data,
    });

    onDismiss();

    if (navigationTarget?.screen === "MonthlyPlan") {
      navigation.navigate("MonthlyPlan", navigationTarget.params); return;
    }
    if (navigationTarget?.screen === "MonthlySwaps") {
      navigation.navigate("MonthlySwaps"); return;
    }

    if (navigationTarget?.screen === "SwapRequests") {
      navigation.navigate("SwapRequests");
      return;
    }

    if (
      navigationTarget?.screen === "EditSchedule" &&
      navigationTarget.params?.scheduleId
    ) {
      navigation.navigate("EditSchedule", {
        scheduleId: navigationTarget.params.scheduleId,
      });
    }
  };

  const handleMarkAllAsRead = async () => {
    setIsMarkingAllAsRead(true);
    await markAllAsRead();
    setIsMarkingAllAsRead(false);
  };

  const allRead =
    notifications.length > 0 && notifications.every((notification) => notification.read);

  return (
    <Portal>
      <Modal
        visible={visible}
        onDismiss={onDismiss}
        contentContainerStyle={{
          margin: 32,
          backgroundColor: colors.surface,
          borderRadius: 30,
          padding: 24,
          maxHeight: 500,
        }}
      >
        <View style={{ marginBottom: 10 }}>
          <Text
            variant="large"
            style={{ textAlign: "center", paddingBottom: 4 }}
          >
            Notificacoes
          </Text>
          <TouchableOpacity
            disabled={isMarkingAllAsRead || allRead}
            onPress={() => void handleMarkAllAsRead()}
          >
            <Text style={{ textAlign: "center", color: colors.primary, fontSize: 13 }}>
              {isMarkingAllAsRead ? "Marcando..." : "Marcar todas como lidas"}
            </Text>
          </TouchableOpacity>
        </View>

        {isLoading ? (
          <View style={{ paddingVertical: 32, alignItems: "center" }}>
            <ActivityIndicator size="small" color={colors.foreground} />
          </View>
        ) : errorMessage ? (
          <View style={{ paddingVertical: 16 }}>
            <Text style={{ textAlign: "center", color: colors.destructive, marginBottom: 12 }}>
              {errorMessage}
            </Text>
            <DefaultButton variant="outline" onPress={() => void loadNotifications()}>
              Tentar novamente
            </DefaultButton>
          </View>
        ) : notifications.length === 0 ? (
          <Text>Nenhuma notificacao no momento.</Text>
        ) : (
          <ScrollView style={{ maxHeight: 350 }} showsVerticalScrollIndicator={false}>
            {notifications.map((notification, idx) => (
              <TouchableOpacity
                activeOpacity={0.8}
                key={notification.id}
                onPress={() => void handleNotificationPress(notification)}
              >
                <View
                  style={{
                    backgroundColor: notification.read ? colors.muted : colors.secondary,
                    borderRadius: 12,
                    padding: 16,
                    marginBottom: 12,
                    shadowColor: colors.shadow,
                    shadowOpacity: 0.04,
                    shadowRadius: 2,
                    elevation: 1,
                    borderWidth: notification.read ? 0 : 1,
                    borderColor: notification.read ? "transparent" : colors.input,
                  }}
                >
                  <Text style={{ fontWeight: "bold", marginBottom: 4 }}>
                    {notification.title}
                  </Text>
                  <Text style={{ color: colors.primary, marginBottom: 2 }}>
                    {formatDateTime(notification.created_at)}
                  </Text>
                  {notification.body ? (
                    <Text style={{ color: colors.mutedForeground }}>{notification.body}</Text>
                  ) : null}
                  {!notification.read ? (
                    <Text style={{ color: colors.primary, fontSize: 12, marginTop: 8 }}>
                      Toque para abrir
                    </Text>
                  ) : null}
                  {idx < notifications.length - 1 ? (
                    <Divider style={{ marginTop: 12 }} />
                  ) : null}
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        <View className="mt-2">
          <DefaultButton variant="primary" onPress={onDismiss}>
            Fechar
          </DefaultButton>
        </View>
      </Modal>
    </Portal>
  );
}
