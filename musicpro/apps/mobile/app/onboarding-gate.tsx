import { useEffect, useRef } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { useAuthenticatedWeb } from "@/contexts/AuthenticatedWebContext";

export default function OnboardingGateScreen() {
  const { onboardingWebPath, onboardingRequired, openAuthenticatedWeb } =
    useAuthenticatedWeb();
  const openedPathRef = useRef<string | null>(null);

  useEffect(() => {
    if (!onboardingRequired || !onboardingWebPath) {
      return;
    }
    if (openedPathRef.current === onboardingWebPath) {
      return;
    }
    openedPathRef.current = onboardingWebPath;
    openAuthenticatedWeb(onboardingWebPath, {
      title: "Completa iscrizione",
      dismissable: false,
    });
  }, [onboardingRequired, onboardingWebPath, openAuthenticatedWeb]);

  return (
    <View style={styles.centered}>
      <ActivityIndicator size="large" color="#1e3a5f" />
      <Text style={styles.text}>Completa l&apos;iscrizione per continuare…</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fafafa",
    padding: 24,
  },
  text: {
    marginTop: 12,
    fontSize: 14,
    color: "#666",
    textAlign: "center",
  },
});