import { useEffect } from "react";
import * as Linking from "expo-linking";
import { useRouter } from "expo-router";

export function DeepLinkHandler() {
  const router = useRouter();

  useEffect(() => {
    function handle(url: string | null) {
      if (!url) {
        return;
      }
      const parsed = Linking.parse(url);
      const isAppScheme = parsed.scheme === "musicpro";
      const isAuthCallback =
        parsed.path === "auth/callback" ||
        parsed.hostname === "auth" ||
        url.includes("auth/callback");

      if (isAppScheme || isAuthCallback) {
        router.push({
          pathname: "/auth/callback",
          params: { incomingUrl: url },
        });
      }
    }

    void Linking.getInitialURL().then(handle);
    const subscription = Linking.addEventListener("url", (event) => {
      handle(event.url);
    });
    return () => subscription.remove();
  }, [router]);

  return null;
}