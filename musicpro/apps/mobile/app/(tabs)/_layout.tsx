import { useEffect, useMemo, useState } from "react";
import { Tabs, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { AssociateHeaderNav } from "@/components/associate-header-nav";

import { hasActiveCourseEnrollment } from "@musicpro/database";
import { APP_NAME, MemberRole } from "@musicpro/shared";

import { useAuthenticatedWeb } from "@/contexts/AuthenticatedWebContext";
import { useAuth } from "@/contexts/AuthContext";
import { createClient } from "@/lib/supabase";
import { theme } from "@/lib/theme";

export default function TabsLayout() {
  const router = useRouter();
  const { onboardingRequired } = useAuthenticatedWeb();
  const { member, roles } = useAuth();
  const supabase = useMemo(() => createClient(), []);
  const isDocente = roles.includes(MemberRole.Docente);
  const isAssociato = roles.includes(MemberRole.Associato);
  const isTutore = roles.includes(MemberRole.Tutore);
  const [isAllievo, setIsAllievo] = useState(false);

  useEffect(() => {
    if (onboardingRequired) {
      router.replace("/onboarding-gate");
    }
  }, [onboardingRequired, router]);

  useEffect(() => {
    if (!member?.id || isDocente) {
      setIsAllievo(false);
      return;
    }
    if (!isAssociato && !isTutore) {
      setIsAllievo(false);
      return;
    }
    let cancelled = false;
    void hasActiveCourseEnrollment(supabase, member.id).then((yes) => {
      if (!cancelled) setIsAllievo(yes);
    });
    return () => {
      cancelled = true;
    };
  }, [isAssociato, isDocente, isTutore, member?.id, supabase]);

  const showLezioni = isDocente || isAllievo;

  return (
    <Tabs
      screenOptions={{
        headerStyle: {
          backgroundColor: "rgba(255, 255, 255, 0.72)",
        },
        headerTintColor: theme.brand,
        headerShadowVisible: false,
        tabBarActiveTintColor: theme.brand,
        tabBarInactiveTintColor: "#999",
        tabBarStyle: {
          backgroundColor: "rgba(255, 255, 255, 0.92)",
          borderTopColor: "rgba(255, 255, 255, 0.85)",
        },
        sceneStyle: { backgroundColor: theme.gradientBottom },
        headerRight: () => <AssociateHeaderNav />,
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: "Area personale",
          headerTitle: APP_NAME,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-circle-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="prenotazioni"
        options={{
          title: "Prenotazioni",
          headerTitle: APP_NAME,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="calendar-outline" size={size} color={color} />
          ),
          headerRight: () => <AssociateHeaderNav />,
        }}
      />
      <Tabs.Screen
        name="lezioni"
        options={{
          title: "Lezioni",
          headerTitle: APP_NAME,
          href: showLezioni ? "/(tabs)/lezioni" : null,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="musical-notes-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="area-personale"
        options={{
          href: null,
        }}
      />
    </Tabs>
  );
}
