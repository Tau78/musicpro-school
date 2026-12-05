import { useState, type ReactNode } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Link } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { theme } from "@/lib/theme";

const GUIDE_SECTIONS = [
  {
    title: "Area personale",
    body:
      "Dalla dashboard vedi prossime lezioni e prenotazioni, scadenze e avvisi per anagrafica o modulo firmato.",
  },
  {
    title: "Prenotare una sala",
    body:
      "Dal tab Prenotazioni scegli sala, durata e orario. Serve la quota in regola.",
  },
  {
    title: "Le mie prenotazioni",
    body:
      "Da Le mie prenotazioni paghi, sposti o annulli secondo le regole della scuola.",
  },
  {
    title: "Impostazioni",
    body:
      "Profilo, quota e preferenze. Password, passkey e uscita dall’account: sezione Sessione in Impostazioni.",
  },
] as const;

function IconButton({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress?: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={styles.iconBtn}
    >
      {children}
    </Pressable>
  );
}

export function AssociateHeaderNav() {
  const insets = useSafeAreaInsets();
  const [guideOpen, setGuideOpen] = useState(false);

  return (
    <>
      <View style={styles.row}>
        <IconButton label="Guida" onPress={() => setGuideOpen(true)}>
          <Text style={styles.guideMark}>?</Text>
        </IconButton>
        <Link href="/(tabs)/dashboard" asChild>
          <Pressable accessibilityLabel="Dashboard" style={styles.iconBtn}>
            <Ionicons name="home-outline" size={22} color={theme.brand} />
          </Pressable>
        </Link>
        <Link href="/impostazioni" asChild>
          <Pressable accessibilityLabel="Impostazioni" style={styles.iconBtn}>
            <Ionicons name="settings-outline" size={22} color={theme.brand} />
          </Pressable>
        </Link>
      </View>

      <Modal
        visible={guideOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setGuideOpen(false)}
      >
        <View style={[styles.modalRoot, { paddingTop: insets.top }]}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Guida rapida</Text>
            <Pressable
              onPress={() => setGuideOpen(false)}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Chiudi guida"
            >
              <Text style={styles.closeLabel}>Chiudi</Text>
            </Pressable>
          </View>
          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={styles.modalScrollContent}
          >
            <Text style={styles.modalIntro}>
              Come muoverti in MusicPro School dall’app.
            </Text>
            {GUIDE_SECTIONS.map((section) => (
              <View key={section.title} style={styles.section}>
                <Text style={styles.sectionTitle}>{section.title}</Text>
                <Text style={styles.sectionBody}>{section.body}</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    marginRight: 8,
  },
  iconBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
    minWidth: 36,
    minHeight: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  guideMark: {
    fontSize: 20,
    fontWeight: "700",
    color: theme.brand,
    lineHeight: 22,
  },
  modalRoot: {
    flex: 1,
    backgroundColor: "#fff",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#e5e5e5",
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: theme.brand,
  },
  closeBtn: {
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  closeLabel: {
    fontSize: 15,
    fontWeight: "600",
    color: theme.brand,
  },
  modalScroll: {
    flex: 1,
  },
  modalScrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  modalIntro: {
    fontSize: 14,
    color: "#666",
    lineHeight: 20,
  },
  section: {
    marginTop: 16,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#171717",
  },
  sectionBody: {
    marginTop: 4,
    fontSize: 14,
    color: "#666",
    lineHeight: 20,
  },
});