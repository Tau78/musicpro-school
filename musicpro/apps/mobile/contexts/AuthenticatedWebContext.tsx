import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter, useSegments } from "expo-router";

import { AuthenticatedWebSheet } from "@/components/authenticated-web-sheet";
import {
  evaluateOnboardingGate,
  type QuotaAttentionKind,
} from "@/lib/onboarding-gate";
import { createClient } from "@/lib/supabase";

import { useAuth } from "@/contexts/AuthContext";

type OpenWebOptions = {
  title?: string;
  requireAuth?: boolean;
  dismissable?: boolean;
};

type AuthenticatedWebContextValue = {
  openAuthenticatedWeb: (webPath: string, options?: OpenWebOptions) => void;
  closeWeb: () => void;
  refreshOnboardingGate: () => Promise<void>;
  onboardingRequired: boolean;
  onboardingWebPath: string | null;
  needsQuotaAttention: boolean;
  quotaAttentionWebPath: string | null;
  quotaAttentionKind: QuotaAttentionKind | null;
};

const AuthenticatedWebContext =
  createContext<AuthenticatedWebContextValue | null>(null);

export function AuthenticatedWebProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const segments = useSegments();
  const {
    session,
    member,
    roles,
    isLoading,
    isBiometricUnlockRequired,
    reloadAccount,
    signOut,
  } = useAuth();
  const supabase = useMemo(() => createClient(), []);

  const [sheetVisible, setSheetVisible] = useState(false);
  const [sheetPath, setSheetPath] = useState("/dashboard");
  const [sheetTitle, setSheetTitle] = useState("MusicPro School");
  const [sheetRequireAuth, setSheetRequireAuth] = useState(true);
  const [sheetDismissable, setSheetDismissable] = useState(true);

  const [onboardingRequired, setOnboardingRequired] = useState(false);
  const [onboardingWebPath, setOnboardingWebPath] = useState<string | null>(
    null,
  );
  const [needsQuotaAttention, setNeedsQuotaAttention] = useState(false);
  const [quotaAttentionWebPath, setQuotaAttentionWebPath] = useState<
    string | null
  >(null);
  const [quotaAttentionKind, setQuotaAttentionKind] =
    useState<QuotaAttentionKind | null>(null);

  const refreshOnboardingGate = useCallback(async () => {
    if (!member?.id || !session) {
      setOnboardingRequired(false);
      setOnboardingWebPath(null);
      setNeedsQuotaAttention(false);
      setQuotaAttentionWebPath(null);
      setQuotaAttentionKind(null);
      return;
    }

    const gate = await evaluateOnboardingGate(supabase, member.id, roles);
    setOnboardingRequired(gate.required);
    setOnboardingWebPath(gate.webPath);
    setNeedsQuotaAttention(gate.needsQuotaAttention);
    setQuotaAttentionWebPath(gate.quotaAttentionWebPath);
    setQuotaAttentionKind(gate.quotaAttentionKind);
  }, [member?.id, roles, session, supabase]);

  useEffect(() => {
    if (isLoading || !session || isBiometricUnlockRequired) {
      return;
    }
    void refreshOnboardingGate();
  }, [
    isBiometricUnlockRequired,
    isLoading,
    member?.id,
    refreshOnboardingGate,
    roles,
    session,
  ]);

  useEffect(() => {
    if (isLoading || !session || isBiometricUnlockRequired) {
      return;
    }
    if (!onboardingRequired || !onboardingWebPath) {
      return;
    }

    const atGate = segments[0] === "onboarding-gate";
    if (!atGate) {
      router.replace("/onboarding-gate");
    }
  }, [
    isBiometricUnlockRequired,
    isLoading,
    onboardingRequired,
    onboardingWebPath,
    router,
    segments,
    session,
  ]);

  const openAuthenticatedWeb = useCallback(
    (webPath: string, options?: OpenWebOptions) => {
      setSheetPath(webPath.startsWith("/") ? webPath : `/${webPath}`);
      setSheetTitle(options?.title ?? "MusicPro School");
      setSheetRequireAuth(options?.requireAuth ?? true);
      setSheetDismissable(options?.dismissable ?? true);
      setSheetVisible(true);
    },
    [],
  );

  const closeWeb = useCallback(() => {
    setSheetVisible(false);
  }, []);

  const handleWebPathChange = useCallback(
    (path: string) => {
      if (segments[0] !== "onboarding-gate" || !member?.id) {
        return;
      }
      if (
        !path.startsWith("/dashboard") &&
        !path.startsWith("/onboarding")
      ) {
        return;
      }

      void (async () => {
        const gate = await evaluateOnboardingGate(supabase, member.id, roles);
        setOnboardingRequired(gate.required);
        setOnboardingWebPath(gate.webPath);
        setNeedsQuotaAttention(gate.needsQuotaAttention);
        setQuotaAttentionWebPath(gate.quotaAttentionWebPath);
        setQuotaAttentionKind(gate.quotaAttentionKind);
        if (!gate.required) {
          closeWeb();
          router.replace("/(tabs)/dashboard");
        }
      })();
    },
    [closeWeb, member?.id, roles, router, segments, supabase],
  );

  const handlePaymentReturn = useCallback(
    (_path: string) => {
      closeWeb();
      void (async () => {
        await reloadAccount();
        await refreshOnboardingGate();
        if (!member?.id) {
          return;
        }
        const gate = await evaluateOnboardingGate(supabase, member.id, roles);
        setOnboardingRequired(gate.required);
        setOnboardingWebPath(gate.webPath);
        setNeedsQuotaAttention(gate.needsQuotaAttention);
        setQuotaAttentionWebPath(gate.quotaAttentionWebPath);
        setQuotaAttentionKind(gate.quotaAttentionKind);
        if (!gate.required && segments[0] === "onboarding-gate") {
          router.replace("/(tabs)/dashboard");
        }
      })();
    },
    [
      closeWeb,
      member?.id,
      refreshOnboardingGate,
      reloadAccount,
      roles,
      router,
      segments,
      supabase,
    ],
  );

  const handleWebLoginRequired = useCallback(() => {
    closeWeb();
    void signOut();
  }, [closeWeb, signOut]);

  const value = useMemo<AuthenticatedWebContextValue>(
    () => ({
      openAuthenticatedWeb,
      closeWeb,
      refreshOnboardingGate,
      onboardingRequired,
      onboardingWebPath,
      needsQuotaAttention,
      quotaAttentionWebPath,
      quotaAttentionKind,
    }),
    [
      closeWeb,
      needsQuotaAttention,
      onboardingRequired,
      onboardingWebPath,
      openAuthenticatedWeb,
      quotaAttentionKind,
      quotaAttentionWebPath,
      refreshOnboardingGate,
    ],
  );

  return (
    <AuthenticatedWebContext.Provider value={value}>
      {children}
      <AuthenticatedWebSheet
        visible={sheetVisible}
        title={sheetTitle}
        webPath={sheetPath}
        accessToken={session?.accessToken}
        refreshToken={session?.refreshToken}
        requireAuth={sheetRequireAuth}
        dismissable={sheetDismissable}
        onClose={closeWeb}
        onWebPathChange={handleWebPathChange}
        onPaymentReturn={handlePaymentReturn}
        onWebLoginRequired={handleWebLoginRequired}
      />
    </AuthenticatedWebContext.Provider>
  );
}

export function useAuthenticatedWeb() {
  const context = useContext(AuthenticatedWebContext);
  if (!context) {
    throw new Error(
      "useAuthenticatedWeb must be used within AuthenticatedWebProvider",
    );
  }
  return context;
}