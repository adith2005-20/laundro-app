import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

function canVibrate() {
  return Platform.OS === "ios" || Platform.OS === "android";
}

export function hapticSelection() {
  if (!canVibrate()) {
    return;
  }

  void Haptics.selectionAsync();
}

export function hapticImpact(style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Light) {
  if (!canVibrate()) {
    return;
  }

  void Haptics.impactAsync(style);
}

export function hapticSuccess() {
  if (!canVibrate()) {
    return;
  }

  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
}

export function hapticError() {
  if (!canVibrate()) {
    return;
  }

  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
}
