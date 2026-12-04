import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView, type WebViewNavigation } from "react-native-webview";

import { getWebBaseUrl } from "@/lib/web-url";

const NAVY = "#1e3a5f";

function isExternalUrl(url: string, webBase: string): boolean {
  const lower = url.toLowerCase();
  if (
    lower.startsWith("tel:") ||
    lower.startsWith("mailto:") ||
    lower.startsWith("whatsapp:") ||
    lower.startsWith("sms:")
  ) {
    return true;
  }
  if (/\.pdf(\?|#|$)/i.test(url)) {
    return true;
  }
  try {
    const parsed = new URL(url);
    const base = new URL(webBase);
    if (parsed.origin !== base.origin) {
      return true;
    }
    if (parsed.hostname.includes("iscrizione.musicproeventi")) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function pathFromUrl(url: string, webBase: string): string | null {
  try {
    const parsed = new URL(url);
    const base = new URL(webBase);
    if (parsed.origin !== base.origin) {
      return null;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

export type AuthenticatedWebSheetProps = {
  visible: boolean;
  title: string;
  /** Path web (es. `/dashboard/shop`). */
  webPath: string;
  accessToken: string | null | undefined;
  refreshToken: string | null | undefined;
  /** Se false, non richiede bridge (signup pubblico). */
  requireAuth?: boolean;
  /** Se false, il pulsante Chiudi è nascosto (gating). */
  dismissable?: boolean;
  onClose: () => void;
  /** Quando la WebView arriva su un path (es. uscita da onboarding). */
  onWebPathChange?: (path: string) => void;
  /** Web navigato a /login con sessione scaduta nel sheet. */
  onWebLoginRequired?: () => void;
};

export function AuthenticatedWebSheet({
  visible,
  title,
  webPath,
  accessToken,
  refreshToken,
  requireAuth = true,
  dismissable = true,
  onClose,
  onWebPathChange,
  onWebLoginRequired,
}: AuthenticatedWebSheetProps) {
  const insets = useSafeAreaInsets();
  const webBase = useMemo(() => getWebBaseUrl(), []);
  const webViewRef = useRef<WebView>(null);

  const [loadUrl, setLoadUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const bootstrap = useCallback(async () => {
    setError(null);
    setLoading(true);

    const path = webPath.startsWith("/") ? webPath : `/${webPath}`;
    const directUrl = `${webBase}${path}`;

    if (!requireAuth) {
      setLoadUrl(directUrl);
      return;
    }

    if (!accessToken?.trim() || !refreshToken?.trim()) {
      setError("Sessione non disponibile.");
      setLoading(false);
      return;
    }

    try {
      const response = await fetch(`${webBase}/api/auth/mobile-session`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          refresh_token: refreshToken,
          next: path,
        }),
      });

      const payload = (await response.json()) as {
        success?: boolean;
        url?: string;
        message?: string;
      };

      if (!response.ok || !payload.success || !payload.url) {
        throw new Error(payload.message ?? "Bridge sessione non riuscito.");
      }

      setLoadUrl(payload.url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Impossibile aprire l'area web.",
      );
      setLoading(false);
    }
  }, [accessToken, refreshToken, requireAuth, webBase, webPath]);

  useEffect(() => {
    if (!visible) {
      setLoadUrl(null);
      setError(null);
      setLoading(true);
      return;
    }
    void bootstrap();
  }, [visible, bootstrap]);

  const handleNavigationChange = useCallback(
    (nav: WebViewNavigation) => {
      const path = pathFromUrl(nav.url, webBase);
      if (path) {
        if (path.startsWith("/login")) {
          onWebLoginRequired?.();
          return;
        }
        onWebPathChange?.(path);
      }
    },
    [onWebLoginRequired, onWebPathChange, webBase],
  );

  const handleShouldStartLoad = useCallback(
    (request: { url: string; navigationType?: string }) => {
      if (isExternalUrl(request.url, webBase)) {
        void Linking.openURL(request.url);
        return false;
      }
      return true;
    },
    [webBase],
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={dismissable ? onClose : undefined}
    >
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {title}
          </Text>
          {dismissable ? (
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Chiudi"
              style={styles.closeBtn}
            >
              <Text style={styles.closeLabel}>Chiudi</Text>
            </Pressable>
          ) : (
            <View style={styles.closeBtn} />
          )}
        </View>

        {error ? (
          <View style={styles.centered}>
            <Text style={styles.error}>{error}</Text>
            <Pressable style={styles.retryBtn} onPress={() => void bootstrap()}>
              <Text style={styles.retryLabel}>Riprova</Text>
            </Pressable>
          </View>
        ) : loadUrl ? (
          <WebView
            ref={webViewRef}
            source={{ uri: loadUrl }}
            style={styles.webview}
            onLoadStart={() => setLoading(true)}
            onLoadEnd={() => setLoading(false)}
            onNavigationStateChange={handleNavigationChange}
            onShouldStartLoadWithRequest={handleShouldStartLoad}
            sharedCookiesEnabled
            thirdPartyCookiesEnabled={Platform.OS === "android"}
            setSupportMultipleWindows={false}
            allowsBackForwardNavigationGestures
            pullToRefreshEnabled={Platform.OS === "android"}
          />
        ) : (
          <View style={styles.centered}>
            <ActivityIndicator size="large" color={NAVY} />
          </View>
        )}

        {loading && !error ? (
          <View style={styles.loadingBar} pointerEvents="none">
            <ActivityIndicator color={NAVY} />
            <Text style={styles.loadingText}>Caricamento…</Text>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#fff",
  },
  header: {
    minHeight: 48,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#e5e5e5",
  },
  headerTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: "600",
    color: NAVY,
    marginRight: 8,
  },
  closeBtn: {
    paddingVertical: 6,
    paddingHorizontal: 4,
    minWidth: 56,
    alignItems: "flex-end",
  },
  closeLabel: {
    fontSize: 15,
    fontWeight: "600",
    color: NAVY,
  },
  webview: {
    flex: 1,
    backgroundColor: "#fff",
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  error: {
    textAlign: "center",
    color: "#b91c1c",
    fontSize: 14,
    lineHeight: 20,
  },
  retryBtn: {
    marginTop: 16,
    borderRadius: 10,
    backgroundColor: NAVY,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  retryLabel: {
    color: "#fff",
    fontWeight: "600",
  },
  loadingBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 32,
    alignItems: "center",
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
    color: "#666",
  },
});