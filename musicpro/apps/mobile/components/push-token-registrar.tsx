import { useEffect } from "react";
import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";

import { upsertMemberExpoPushToken } from "@musicpro/database";

import { useAuth } from "@/contexts/AuthContext";
import { createClient } from "@/lib/supabase";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

async function registerForPushNotificationsAsync(): Promise<string | null> {
  if (!Device.isDevice) return null;

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== "granted") return null;

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;
  const token = await Notifications.getExpoPushTokenAsync(
    projectId ? { projectId } : undefined,
  );
  return token.data;
}

export function PushTokenRegistrar() {
  const { member, session } = useAuth();
  const supabase = createClient();

  useEffect(() => {
    if (!member?.id || !session?.accessToken) return;

    let cancelled = false;

    (async () => {
      try {
        const expoPushToken = await registerForPushNotificationsAsync();
        if (cancelled || !expoPushToken) return;

        await upsertMemberExpoPushToken(supabase, {
          memberId: member.id,
          expoPushToken,
          platform: Platform.OS,
        });

        const apiBase = process.env.EXPO_PUBLIC_WEB_URL?.replace(/\/$/, "");
        if (apiBase) {
          await fetch(`${apiBase}/api/mobile/expo-push-token`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${session.accessToken}`,
            },
            body: JSON.stringify({
              expoPushToken,
              platform: Platform.OS,
            }),
          });
        }
      } catch {
        // best-effort
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [member?.id, session?.accessToken, supabase]);

  return null;
}