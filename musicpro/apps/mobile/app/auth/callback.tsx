import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import * as Linking from "expo-linking";
import { useLocalSearchParams, useRouter } from "expo-router";

import { createClient } from "@/lib/supabase";

type OtpType = "recovery" | "signup" | "magiclink" | "email";

function parseAuthUrl(url: string) {
  const parsed = Linking.parse(url);
  const hashParams = new URLSearchParams(
    url.includes("#") ? url.slice(url.indexOf("#") + 1) : "",
  );
  const query = parsed.queryParams ?? {};

  const read = (key: string): string | undefined => {
    const fromQuery = query[key];
    if (typeof fromQuery === "string") {
      return fromQuery;
    }
    return hashParams.get(key) ?? undefined;
  };

  const redirectRaw = read("redirect") ?? read("next");
  let redirectPath = "/(tabs)/dashboard";
  if (redirectRaw) {
    try {
      const decoded = decodeURIComponent(redirectRaw);
      if (decoded.startsWith("/dashboard")) {
        redirectPath = "/(tabs)/dashboard";
      }
    } catch {
      /* ignore */
    }
  }
  return {
    accessToken: read("access_token"),
    refreshToken: read("refresh_token"),
    code: read("code"),
    tokenHash: read("token_hash"),
    type: read("type") as OtpType | undefined,
    redirectPath,
  };
}

export default function AuthCallbackScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    incomingUrl?: string;
    token_hash?: string;
    type?: string;
  }>();
  const supabase = useMemo(() => createClient(), []);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      const url = params.incomingUrl ?? (await Linking.getInitialURL()) ?? "";
      const parsed = url ? parseAuthUrl(url) : null;

      const tokenHash =
        parsed?.tokenHash ??
        (typeof params.token_hash === "string" ? params.token_hash : undefined);
      const otpType = (parsed?.type ?? params.type ?? "recovery") as OtpType;

      try {
        if (parsed?.accessToken && parsed.refreshToken) {
          const { error: sessionError } = await supabase.auth.setSession({
            access_token: parsed.accessToken,
            refresh_token: parsed.refreshToken,
          });
          if (sessionError) {
            throw sessionError;
          }
        } else if (parsed?.code) {
          const { error: exchangeError } =
            await supabase.auth.exchangeCodeForSession(parsed.code);
          if (exchangeError) {
            throw exchangeError;
          }
        } else if (tokenHash) {
          const { error: verifyError } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: otpType,
          });
          if (verifyError) {
            throw verifyError;
          }
        } else {
          throw new Error("Link di accesso non valido o scaduto.");
        }

        if (!cancelled) {
          router.replace(
            (parsed?.redirectPath ?? "/(tabs)/dashboard") as "/(tabs)/dashboard",
          );
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Impossibile completare l'accesso.",
          );
        }
      }
    }

    void run();

    return () => {
      cancelled = true;
    };
  }, [params.incomingUrl, params.token_hash, params.type, router, supabase]);

  return (
    <View style={styles.centered}>
      <ActivityIndicator size="large" color="#1e3a5f" />
      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : (
        <Text style={styles.text}>Accesso in corso…</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    backgroundColor: "#fafafa",
  },
  text: { marginTop: 12, fontSize: 14, color: "#666" },
  error: {
    marginTop: 12,
    fontSize: 14,
    color: "#b91c1c",
    textAlign: "center",
  },
});