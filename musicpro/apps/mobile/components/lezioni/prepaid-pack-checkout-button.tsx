import { useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
} from "react-native";

import { requestLessonPackCheckoutUrl } from "@musicpro/database";

import { useAuth } from "@/contexts/AuthContext";

const NAVY = "#1e3a5f";

export function PrepaidPackCheckoutButton({
  enrollmentId,
  label = "Acquista il prossimo pacchetto",
}: {
  enrollmentId: string;
  label?: string;
}) {
  const { session } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handlePress() {
    const apiBase = process.env.EXPO_PUBLIC_WEB_URL?.trim();
    if (!apiBase) {
      setError("Apri l'area web per pagare.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const result = await requestLessonPackCheckoutUrl(enrollmentId, {
        apiBaseUrl: apiBase,
        accessToken: session?.accessToken,
        allowPrepaid: true,
      });
      if (!result.success || !result.url) {
        throw new Error(result.message ?? "Pagamento non disponibile.");
      }
      await Linking.openURL(result.url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Impossibile avviare il pagamento.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <Pressable
        onPress={() => void handlePress()}
        disabled={loading}
        style={({ pressed }) => [
          styles.btn,
          pressed ? styles.btnPressed : null,
          loading ? styles.btnDisabled : null,
        ]}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.btnLabel}>{label}</Text>
        )}
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  btn: {
    marginTop: 10,
    alignSelf: "flex-start",
    borderRadius: 10,
    backgroundColor: NAVY,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  btnPressed: { opacity: 0.88 },
  btnDisabled: { opacity: 0.6 },
  btnLabel: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "600",
  },
  error: {
    marginTop: 8,
    fontSize: 12,
    color: "#b91c1c",
  },
});