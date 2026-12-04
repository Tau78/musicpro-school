import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import {
  BOOKING_MICROPHONE_COUNTS,
  BOOKING_MICROPHONE_ZERO_NUDGE_IT,
  BOOKING_NOTES_MAX_LENGTH,
  type BookingMicrophoneCount,
} from "@musicpro/database";

import { theme } from "@/lib/theme";

export function bookingExtrasBlockedReason(params: {
  microphoneCount: number;
  skipMicrophoneZeroNudge?: boolean;
  micZeroAcknowledged: boolean;
}): string | null {
  if (params.skipMicrophoneZeroNudge) return null;
  if (params.microphoneCount !== 0) return null;
  if (params.micZeroAcknowledged) return null;
  return BOOKING_MICROPHONE_ZERO_NUDGE_IT;
}

type BookingExtrasFieldsProps = {
  microphoneCount: BookingMicrophoneCount;
  onMicrophoneCountChange: (value: BookingMicrophoneCount) => void;
  notes: string;
  onNotesChange: (value: string) => void;
  skipMicrophoneZeroNudge?: boolean;
  micZeroAcknowledged: boolean;
  onMicZeroAcknowledge: () => void;
};

export function BookingExtrasFields({
  microphoneCount,
  onMicrophoneCountChange,
  notes,
  onNotesChange,
  skipMicrophoneZeroNudge = false,
  micZeroAcknowledged,
  onMicZeroAcknowledge,
}: BookingExtrasFieldsProps) {
  const showZeroNudge =
    !skipMicrophoneZeroNudge && microphoneCount === 0 && !micZeroAcknowledged;

  return (
    <View style={styles.block}>
      <Text style={styles.label}>Microfoni</Text>
      <View style={styles.micRow}>
        {BOOKING_MICROPHONE_COUNTS.map((n) => {
          const selected = microphoneCount === n;
          return (
            <Pressable
              key={n}
              onPress={() => onMicrophoneCountChange(n)}
              style={[styles.micPill, selected && styles.micPillSelected]}
            >
              <Text
                style={[styles.micPillText, selected && styles.micPillTextSelected]}
              >
                {n}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.hint}>Quanti microfoni servono per la prova?</Text>

      {showZeroNudge ? (
        <View style={styles.nudgeBox}>
          <Text style={styles.nudgeText}>{BOOKING_MICROPHONE_ZERO_NUDGE_IT}</Text>
          <Pressable onPress={onMicZeroAcknowledge}>
            <Text style={styles.nudgeLink}>Sì, nessun microfono</Text>
          </Pressable>
        </View>
      ) : null}

      <Text style={[styles.label, styles.notesLabel]}>Note per la sala (opzionale)</Text>
      <TextInput
        value={notes}
        onChangeText={onNotesChange}
        maxLength={BOOKING_NOTES_MAX_LENGTH}
        multiline
        placeholder="Es. setup batteria, arrivo in ritardo…"
        placeholderTextColor="#999"
        style={styles.notesInput}
      />
      <Text style={styles.hint}>Visibili alla segreteria e in calendario sala.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#e5e5e5",
    gap: 8,
  },
  label: {
    fontSize: 12,
    fontWeight: "600",
    color: "#666",
  },
  notesLabel: {
    marginTop: 4,
  },
  micRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  micPill: {
    minWidth: 36,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#d4d4d4",
    backgroundColor: "#fff",
    alignItems: "center",
  },
  micPillSelected: {
    borderColor: theme.brand,
    backgroundColor: theme.brand,
  },
  micPillText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#333",
  },
  micPillTextSelected: {
    color: "#fff",
  },
  hint: {
    fontSize: 11,
    color: "#888",
  },
  nudgeBox: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#fcd34d",
    backgroundColor: "#fffbeb",
    padding: 10,
    gap: 6,
  },
  nudgeText: {
    fontSize: 13,
    color: "#78350f",
  },
  nudgeLink: {
    fontSize: 13,
    fontWeight: "600",
    color: theme.brand,
    textDecorationLine: "underline",
  },
  notesInput: {
    minHeight: 64,
    borderWidth: 1,
    borderColor: "#d4d4d4",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: "#111",
    backgroundColor: "#fff",
    textAlignVertical: "top",
  },
});