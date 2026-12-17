import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * A short buzz when an answer turns out right or wrong. On Android this uses
 * the system's touch feedback, which follows the phone's own vibration
 * setting. Never throws.
 */
export function answerHaptic(correct: boolean): void {
  void play(correct).catch(() => undefined);
}

async function play(correct: boolean): Promise<void> {
  if (Platform.OS === 'android') {
    try {
      await Haptics.performAndroidHapticsAsync(
        correct ? Haptics.AndroidHaptics.Confirm : Haptics.AndroidHaptics.Reject
      );
    } catch {
      // Confirm/Reject need Android 11+; older phones get basic effects.
      await Haptics.performAndroidHapticsAsync(
        correct ? Haptics.AndroidHaptics.Context_Click : Haptics.AndroidHaptics.Long_Press
      );
    }
    return;
  }
  if (Platform.OS === 'ios') {
    await Haptics.notificationAsync(
      correct ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error
    );
  }
}
