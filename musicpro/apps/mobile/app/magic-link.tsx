import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";

import { getWebBaseUrl } from "@/lib/web-url";

export default function MagicLinkScreen() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    setError(null);
    setMessage(null);
    const trimmed = email.trim().toLowerCase();
    if (!trimmed.includes("@")) {
      setError("Inserisci un'email valida.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${getWebBaseUrl()}/api/auth/magic-link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: trimmed,
          platform: "mobile",
          redirect: "/dashboard",
        }),
      });
      const payload = (await response.json()) as {
        success?: boolean;
        message?: string;
      };
      if (!response.ok || !payload.success) {
        throw new Error(
          payload.message ??
            "Impossibile inviare il link in questo momento.",
        );
      }
      setMessage(
        payload.message ??
          "Controlla la tua email e apri il link per entrare nell'app.",
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Invio non riuscito. Riprova.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={styles.container}
    >
      <View style={styles.card}>
        <Text style={styles.title}>Link di accesso</Text>
        <Text style={styles.subtitle}>
          Ti inviamo un link monouso per entrare nell&apos;app senza password.
        </Text>

        <Text style={styles.label}>Email</Text>
        <TextInput
          style={styles.input}
          placeholder="nome@esempio.it"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          value={email}
          onChangeText={setEmail}
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {message ? <Text style={styles.message}>{message}</Text> : null}

        <Pressable
          style={[styles.button, submitting && styles.buttonDisabled]}
          onPress={() => void handleSubmit()}
          disabled={submitting}
        >
          <Text style={styles.buttonText}>
            {submitting ? "Invio…" : "Invia link"}
          </Text>
        </Pressable>

        <Pressable style={styles.linkRow} onPress={() => router.back()}>
          <Text style={styles.linkText}>Torna al login</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    backgroundColor: "#fafafa",
    padding: 24,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: "#e5e5e5",
  },
  title: {
    fontSize: 22,
    fontWeight: "600",
    color: "#1e3a5f",
  },
  subtitle: {
    marginTop: 8,
    fontSize: 14,
    color: "#666",
    lineHeight: 20,
  },
  label: {
    marginTop: 20,
    fontSize: 14,
    fontWeight: "500",
    color: "#444",
  },
  input: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: "#d4d4d4",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  button: {
    marginTop: 20,
    backgroundColor: "#1e3a5f",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "600",
  },
  linkRow: {
    marginTop: 16,
    alignItems: "center",
  },
  linkText: {
    color: "#1e3a5f",
    fontSize: 14,
    fontWeight: "500",
  },
  error: {
    marginTop: 12,
    fontSize: 13,
    color: "#b91c1c",
  },
  message: {
    marginTop: 12,
    fontSize: 13,
    color: "#166534",
    lineHeight: 18,
  },
});