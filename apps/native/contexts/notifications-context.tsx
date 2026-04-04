import { useMutation, useQuery } from "@tanstack/react-query";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { createContext, useContext, useEffect, useRef, useState, type PropsWithChildren } from "react";
import { Platform } from "react-native";

import { useDemoApp } from "@/contexts/demo-app-context";
import { authClient } from "@/lib/auth-client";
import { buildStudentFallback } from "@/lib/fallback-data";
import { getTodayDate } from "@/lib/app-runtime";
import { trpc } from "@/utils/trpc";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

type NotificationPermission = "granted" | "denied" | "undetermined";
type NotificationMode = "disabled" | "local" | "push";

type NotificationContextValue = {
  isSupported: boolean;
  permissionStatus: NotificationPermission;
  mode: NotificationMode;
  expoPushToken: string | null;
  isRegistering: boolean;
  registrationNote: string | null;
  enableNotifications: () => Promise<boolean>;
  unregisterDevice: () => Promise<void>;
  sendTestNotification: () => Promise<void>;
};

const AppNotificationsContext = createContext<NotificationContextValue | null>(null);

const TOKEN_STORE_PREFIX = "laundro.notifications.token";
const ORDER_STORE_PREFIX = "laundro.notifications.order";
const SCHEDULE_STORE_PREFIX = "laundro.notifications.schedule";
const DEMO_STORE_PREFIX = "laundro.notifications.demo";

function buildStoreKey(prefix: string, identityKey: string) {
  return `${prefix}.${identityKey}`;
}

async function ensureNotificationChannel() {
  if (Platform.OS !== "android") {
    return;
  }

  await Notifications.setNotificationChannelAsync("laundry-updates", {
    name: "Laundry Alerts",
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 150, 250],
    lightColor: "#F36F7D",
    sound: "default",
  });
}

async function scheduleNow(title: string, body: string, href: string) {
  await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      sound: "default",
      data: { href },
    },
    trigger: null,
  });
}

function toLocalReminderTime(serviceDate: string) {
  const [year, month, day] = serviceDate.split("-").map((value) => Number(value));
  return new Date(year, month - 1, day, 13, 0, 0, 0);
}

export function AppNotificationsProvider({ children }: PropsWithChildren) {
  const demo = useDemoApp();
  const { data: session } = authClient.useSession();
  const fallbackSnapshot = {
    currentUser: demo.currentUser,
    users: demo.users,
    tags: demo.tags,
    schedules: demo.schedules,
    racks: demo.racks,
    orders: demo.orders,
    proxies: demo.proxies,
    grievances: demo.grievances,
    notifications: demo.notifications,
    recentScans: demo.recentScans,
  };
  const liveRole = (session?.user as { role?: "student" | "worker" | "admin" } | undefined)?.role;
  const role = liveRole ?? demo.currentUser.role;
  const isLive = !!session?.user;
  const liveRegistrationNumber =
    (session?.user as { registrationNumber?: string | null } | undefined)?.registrationNumber ?? null;
  const identityKey = isLive ? session?.user.id ?? "guest" : demo.currentUser.id;
  const isSupported = Platform.OS !== "web";
  const [permissionStatus, setPermissionStatus] = useState<NotificationPermission>("undetermined");
  const [expoPushToken, setExpoPushToken] = useState<string | null>(null);
  const [registrationNote, setRegistrationNote] = useState<string | null>(null);
  const [isRegistering, setIsRegistering] = useState(false);
  const [isServerPushReady, setIsServerPushReady] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const lastOrderMarkerRef = useRef<string | null>(null);
  const scheduledReminderRef = useRef<{ serviceDate: string; notificationId: string } | null>(null);
  const lastDemoNotificationRef = useRef<string | null>(null);

  const studentSummaryQuery = useQuery(
    trpc.studentHomeSummary.queryOptions(undefined, {
      enabled: isLive && role === "student",
      refetchInterval: isLive && role === "student" && permissionStatus === "granted" ? 60_000 : false,
      refetchIntervalInBackground: true,
    }),
  );
  const registerPushToken = useMutation(trpc.registerPushToken.mutationOptions());
  const unregisterPushToken = useMutation(trpc.unregisterPushToken.mutationOptions());
  const studentFallback = buildStudentFallback(fallbackSnapshot, liveRegistrationNumber);
  const studentSummary =
    isLive && studentSummaryQuery.data ? studentSummaryQuery.data : studentFallback.summary;
  const latestDemoNotification = demo.notifications.find(
    (item) => item.userId === demo.currentUser.id,
  );

  useEffect(() => {
    if (!isSupported) {
      setPermissionStatus("denied");
      setRegistrationNote("Native notifications are only available on iOS and Android.");
      setIsReady(true);
      return;
    }

    let isMounted = true;

    async function bootstrapNotifications() {
      try {
        await ensureNotificationChannel();
        const permissions = await Notifications.getPermissionsAsync();
        if (!isMounted) {
          return;
        }

        setPermissionStatus(permissions.granted ? "granted" : permissions.status);
        const token = await SecureStore.getItemAsync(buildStoreKey(TOKEN_STORE_PREFIX, identityKey));
        const orderMarker = await SecureStore.getItemAsync(buildStoreKey(ORDER_STORE_PREFIX, identityKey));
        const demoMarker = await SecureStore.getItemAsync(buildStoreKey(DEMO_STORE_PREFIX, identityKey));
        const reminder = await SecureStore.getItemAsync(buildStoreKey(SCHEDULE_STORE_PREFIX, identityKey));

        if (!isMounted) {
          return;
        }

        setExpoPushToken(token);
        setIsServerPushReady(false);
        lastOrderMarkerRef.current = orderMarker;
        lastDemoNotificationRef.current = demoMarker;
        scheduledReminderRef.current = reminder ? JSON.parse(reminder) as { serviceDate: string; notificationId: string } : null;
      } catch (error) {
        if (isMounted) {
          setRegistrationNote(
            error instanceof Error ? error.message : "Could not initialize notifications.",
          );
        }
      } finally {
        if (isMounted) {
          setIsReady(true);
        }
      }
    }

    void bootstrapNotifications();

    return () => {
      isMounted = false;
    };
  }, [identityKey, isSupported]);

  useEffect(() => {
    if (!isSupported) {
      return;
    }

    const response = Notifications.getLastNotificationResponse();
    if (response?.notification) {
      const href = response.notification.request.content.data?.href;
      if (typeof href === "string") {
        router.push(href as never);
      }
    }

    const responseSubscription = Notifications.addNotificationResponseReceivedListener((responseValue) => {
      const href = responseValue.notification.request.content.data?.href;
      if (typeof href === "string") {
        router.push(href as never);
      }
    });

    return () => {
      responseSubscription.remove();
    };
  }, [isSupported]);

  useEffect(() => {
    if (!isReady || !isSupported || permissionStatus !== "granted" || role !== "student") {
      return;
    }

    if (!isLive) {
      return;
    }

    if (isServerPushReady) {
      return;
    }

    const latestOrder = studentSummary.latestOrder;
    const currentMarker = latestOrder ? `${latestOrder.id}:${latestOrder.status}` : null;

    if (!currentMarker) {
      lastOrderMarkerRef.current = null;
      return;
    }

    if (lastOrderMarkerRef.current === null) {
      lastOrderMarkerRef.current = currentMarker;
      void SecureStore.setItemAsync(buildStoreKey(ORDER_STORE_PREFIX, identityKey), currentMarker);
      return;
    }

    if (latestOrder && lastOrderMarkerRef.current !== currentMarker && latestOrder.status === "washed") {
      const bagCode = studentSummary.tag?.code ?? "your laundry bag";
      const rackLabel = latestOrder.rackName
        ? `${latestOrder.rackBlock ?? "Rack"}-${latestOrder.rackName}`
        : null;
      void scheduleNow(
        "Laundry ready to collect",
        rackLabel
          ? `${bagCode} is ready for collection on rack ${rackLabel}.`
          : `${bagCode} is washed and ready for collection.`,
        "/(drawer)/(tabs)",
      );
    }

    lastOrderMarkerRef.current = currentMarker;
    void SecureStore.setItemAsync(buildStoreKey(ORDER_STORE_PREFIX, identityKey), currentMarker);
  }, [
    identityKey,
    isLive,
    isReady,
    isSupported,
    permissionStatus,
    role,
    isServerPushReady,
    studentSummary.latestOrder?.id,
    studentSummary.latestOrder?.status,
    studentSummary.tag?.code,
  ]);

  useEffect(() => {
    if (!isReady || !isSupported || permissionStatus !== "granted" || role !== "student") {
      return;
    }

    if (isLive) {
      return;
    }

    if (!latestDemoNotification) {
      return;
    }

    if (lastDemoNotificationRef.current === null) {
      lastDemoNotificationRef.current = latestDemoNotification.id;
      void SecureStore.setItemAsync(
        buildStoreKey(DEMO_STORE_PREFIX, identityKey),
        latestDemoNotification.id,
      );
      return;
    }

    if (lastDemoNotificationRef.current !== latestDemoNotification.id) {
      void scheduleNow(
        latestDemoNotification.title,
        latestDemoNotification.body,
        "/(drawer)/(tabs)",
      );
      lastDemoNotificationRef.current = latestDemoNotification.id;
      void SecureStore.setItemAsync(
        buildStoreKey(DEMO_STORE_PREFIX, identityKey),
        latestDemoNotification.id,
      );
    }
  }, [
    identityKey,
    isLive,
    isReady,
    isSupported,
    latestDemoNotification?.body,
    latestDemoNotification?.id,
    latestDemoNotification?.title,
    permissionStatus,
    role,
  ]);

  useEffect(() => {
    if (!isReady || !isSupported || permissionStatus !== "granted" || role !== "student") {
      return;
    }

    if (isLive && isServerPushReady) {
      if (scheduledReminderRef.current?.notificationId) {
        void Notifications.cancelScheduledNotificationAsync(scheduledReminderRef.current.notificationId);
        scheduledReminderRef.current = null;
        void SecureStore.deleteItemAsync(buildStoreKey(SCHEDULE_STORE_PREFIX, identityKey));
      }
      return;
    }

    const serviceDate = studentSummary.nextSchedule?.serviceDate;
    if (!serviceDate) {
      return;
    }
    const nextServiceDate = serviceDate;
    const orderForServiceDate = studentSummary.latestOrder?.serviceDate === nextServiceDate
      ? studentSummary.latestOrder
      : null;
    const shouldRemindPendingDrop =
      !orderForServiceDate ||
      orderForServiceDate.status === "scheduled";

    const existingReminder = scheduledReminderRef.current;
    if (!shouldRemindPendingDrop) {
      if (existingReminder?.notificationId) {
        void Notifications.cancelScheduledNotificationAsync(existingReminder.notificationId);
        scheduledReminderRef.current = null;
        void SecureStore.deleteItemAsync(buildStoreKey(SCHEDULE_STORE_PREFIX, identityKey));
      }
      return;
    }

    if (existingReminder?.serviceDate === nextServiceDate) {
      return;
    }

    let isMounted = true;

    async function syncServiceReminder() {
      try {
        if (existingReminder?.notificationId) {
          await Notifications.cancelScheduledNotificationAsync(existingReminder.notificationId);
        }

        const today = getTodayDate();
        const reminderDate = toLocalReminderTime(nextServiceDate);
        const now = new Date();
        let notificationId = "";

        if (nextServiceDate === today && now >= reminderDate) {
          notificationId = await Notifications.scheduleNotificationAsync({
            content: {
              title: "Laundry is still pending today",
              body: "It is past 1 PM and your bag has not been submitted yet. Drop it at the dhobi desk if you still plan to give it today.",
              sound: "default",
              data: { href: "/(drawer)/(tabs)" },
            },
            trigger: null,
          });
        } else {
          notificationId = await Notifications.scheduleNotificationAsync({
            content: {
              title: "Laundry is still pending today",
              body: "It is 1 PM and your bag still has not been submitted. Head to the dhobi desk if you still want today’s cycle.",
              sound: "default",
              data: { href: "/(drawer)/(tabs)" },
            },
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DATE,
              date: reminderDate,
            },
          });
        }

        if (!isMounted) {
          return;
        }

        const nextReminder = {
          serviceDate: nextServiceDate,
          notificationId,
        };
        scheduledReminderRef.current = nextReminder;
        await SecureStore.setItemAsync(
          buildStoreKey(SCHEDULE_STORE_PREFIX, identityKey),
          JSON.stringify(nextReminder),
        );
      } catch (error) {
        if (isMounted) {
          setRegistrationNote(
            error instanceof Error ? error.message : "Could not schedule the laundry-day reminder.",
          );
        }
      }
    }

    void syncServiceReminder();

    return () => {
      isMounted = false;
    };
  }, [
    identityKey,
    isReady,
    isSupported,
    permissionStatus,
    role,
    isLive,
    isServerPushReady,
    studentSummary.latestOrder?.serviceDate,
    studentSummary.latestOrder?.status,
    studentSummary.nextSchedule?.serviceDate,
  ]);

  useEffect(() => {
    if (!isReady || !isLive || permissionStatus !== "granted" || !expoPushToken) {
      return;
    }

    const token = expoPushToken;
    let isMounted = true;

    async function syncPushToken() {
      try {
        await registerPushToken.mutateAsync({
          token,
        });

        if (isMounted) {
          setIsServerPushReady(true);
          setRegistrationNote("Notifications are enabled and this device is registered for server delivery.");
        }
      } catch (error) {
        if (isMounted) {
          setIsServerPushReady(false);
          setRegistrationNote(
            error instanceof Error ? error.message : "Could not register this device for server push delivery.",
          );
        }
      }
    }

    void syncPushToken();

    return () => {
      isMounted = false;
    };
  }, [
    expoPushToken,
    identityKey,
    isLive,
    isReady,
    permissionStatus,
    registerPushToken,
  ]);

  async function enableNotifications() {
    if (!isSupported) {
      setRegistrationNote("Native notifications are only available on iOS and Android.");
      return false;
    }

    setIsRegistering(true);
    setRegistrationNote(null);

    try {
      await ensureNotificationChannel();
      const currentPermissions = await Notifications.getPermissionsAsync();
      const permissionResponse = currentPermissions.granted
        ? currentPermissions
        : await Notifications.requestPermissionsAsync({
            ios: {
              allowAlert: true,
              allowBadge: false,
              allowSound: true,
            },
          });

      const granted = permissionResponse.granted || permissionResponse.status === "granted";
      setPermissionStatus(granted ? "granted" : permissionResponse.status);

      if (!granted) {
        setRegistrationNote("Notifications are off. Enable them in system settings to receive laundry alerts.");
        return false;
      }

      const expoExtra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
      const projectId =
        expoExtra?.eas?.projectId ??
        Constants.easConfig?.projectId ??
        null;

      if (!projectId) {
        setExpoPushToken(null);
        setIsServerPushReady(false);
        await SecureStore.deleteItemAsync(buildStoreKey(TOKEN_STORE_PREFIX, identityKey));
        setRegistrationNote("Notifications are enabled. Local alerts will work, and remote push can be added once an Expo project ID is configured.");
        return true;
      }

      const pushToken = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
      setExpoPushToken(pushToken);
      await SecureStore.setItemAsync(buildStoreKey(TOKEN_STORE_PREFIX, identityKey), pushToken);
      if (isLive) {
        await registerPushToken.mutateAsync({
          token: pushToken,
        });
        setIsServerPushReady(true);
        setRegistrationNote("Notifications are enabled and this device is ready for server push delivery.");
      } else {
        setIsServerPushReady(false);
        setRegistrationNote("Notifications are enabled and this device is ready for Expo push delivery.");
      }
      return true;
    } catch (error) {
      setIsServerPushReady(false);
      setRegistrationNote(
        error instanceof Error ? error.message : "Could not enable notifications on this device.",
      );
      return false;
    } finally {
      setIsRegistering(false);
    }
  }

  async function unregisterDevice() {
    if (!isLive || !expoPushToken) {
      return;
    }

    try {
      await unregisterPushToken.mutateAsync({
        token: expoPushToken,
      });
      setIsServerPushReady(false);
    } catch {
      return;
    }
  }

  async function sendTestNotification() {
    if (permissionStatus !== "granted") {
      const enabled = await enableNotifications();
      if (!enabled) {
        return;
      }
    }

    await scheduleNow(
      "Laundry alerts are on",
      "Test notification delivered. Laundry reminders and washed-ready updates will land here.",
      "/(drawer)/(tabs)/profile",
    );
  }

  const mode: NotificationMode = permissionStatus !== "granted"
    ? "disabled"
    : isServerPushReady
      ? "push"
      : "local";

  return (
    <AppNotificationsContext.Provider
      value={{
        isSupported,
        permissionStatus,
        mode,
        expoPushToken,
        isRegistering,
        registrationNote,
        enableNotifications,
        unregisterDevice,
        sendTestNotification,
      }}
    >
      {children}
    </AppNotificationsContext.Provider>
  );
}

export function useAppNotifications() {
  const value = useContext(AppNotificationsContext);

  if (!value) {
    throw new Error("useAppNotifications must be used inside AppNotificationsProvider");
  }

  return value;
}
