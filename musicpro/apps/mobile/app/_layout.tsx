import "react-native-gesture-handler";
import "react-native-reanimated";
import "react-native-url-polyfill/auto";

import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { StyleSheet } from "react-native";

import { AssociateHeaderNav } from "@/components/associate-header-nav";
import { DeepLinkHandler } from "@/components/deep-link-handler";
import { PushTokenRegistrar } from "@/components/push-token-registrar";
import { UsageTracker } from "@/components/usage-tracker";
import { AuthenticatedWebProvider } from "@/contexts/AuthenticatedWebContext";
import { AuthProvider } from "@/contexts/AuthContext";

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <AuthProvider>
        <AuthenticatedWebProvider>
          <DeepLinkHandler />
          <UsageTracker />
          <PushTokenRegistrar />
          <StatusBar style="auto" />
          <Stack>
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen name="login" options={{ title: "Accedi" }} />
            <Stack.Screen
              name="forgot-password"
              options={{ title: "Recupera password" }}
            />
            <Stack.Screen
              name="onboarding-gate"
              options={{ headerShown: false, gestureEnabled: false }}
            />
            <Stack.Screen
              name="auth/callback"
              options={{ headerShown: false, title: "Accesso" }}
            />
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen
              name="impostazioni"
              options={{
                title: "Impostazioni",
                headerRight: () => <AssociateHeaderNav />,
              }}
            />
            <Stack.Screen
              name="calendario-lezioni"
              options={{
                title: "Calendario",
                headerRight: () => <AssociateHeaderNav />,
              }}
            />
            <Stack.Screen
              name="mie-prenotazioni"
              options={{
                title: "Le mie prenotazioni",
                headerRight: () => <AssociateHeaderNav />,
              }}
            />
            <Stack.Screen
              name="magic-link"
              options={{ title: "Link di accesso" }}
            />
          </Stack>
        </AuthenticatedWebProvider>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
