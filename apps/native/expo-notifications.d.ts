declare module "expo-notifications" {
  export const AndroidImportance: {
    HIGH: number;
  };

  export const SchedulableTriggerInputTypes: {
    DATE: string;
  };

  export function setNotificationHandler(handler: {
    handleNotification: () => Promise<{
      shouldPlaySound?: boolean;
      shouldSetBadge?: boolean;
      shouldShowBanner?: boolean;
      shouldShowList?: boolean;
    }>;
  }): void;

  export function setNotificationChannelAsync(
    channelId: string,
    config: Record<string, unknown>,
  ): Promise<void>;

  export function scheduleNotificationAsync(request: Record<string, unknown>): Promise<string>;

  export function getPermissionsAsync(): Promise<{
    granted: boolean;
    status: "granted" | "denied" | "undetermined";
  }>;

  export function requestPermissionsAsync(
    request?: Record<string, unknown>,
  ): Promise<{
    granted: boolean;
    status: "granted" | "denied" | "undetermined";
  }>;

  export function getExpoPushTokenAsync(input?: {
    projectId?: string;
  }): Promise<{ data: string }>;

  export function getLastNotificationResponse(): {
    notification?: {
      request: {
        content: {
          data?: Record<string, unknown>;
        };
      };
    };
  } | null;

  export function addNotificationResponseReceivedListener(
    listener: (response: {
      notification: {
        request: {
          content: {
            data?: Record<string, unknown>;
          };
        };
      };
    }) => void,
  ): {
    remove(): void;
  };

  export function cancelScheduledNotificationAsync(notificationId: string): Promise<void>;
}
