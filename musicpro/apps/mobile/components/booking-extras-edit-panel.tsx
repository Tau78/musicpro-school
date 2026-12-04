import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import {
  type BookingWithRoom,
  type BookingSettings,
  type BookingMicrophoneCount,
  canModifyBooking,
  updateBookingExtras,
} from "@musicpro/database";

import {
  BookingExtrasFields,
  bookingExtrasBlockedReason,
} from "@/components/booking-extras-fields";
import { theme } from "@/lib/theme";
type BookingExtrasEditPanelProps = {
  booking: BookingWithRoom;
  settings: BookingSettings;
  supabase: Parameters<typeof updateBookingExtras>[0];
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
  onSaved: () => void;
  onCalendarSync: (bookingId: string) => void;
};

export function BookingExtrasEditPanel({
  booking,
  settings,
  supabase,
  onSuccess,
  onError,
  onSaved,
  onCalendarSync,
}: BookingExtrasEditPanelProps) {
  const editable = canModifyBooking(booking, settings);
  const initialMic = Math.min(
    4,
    Math.max(0, booking.microphone_count ?? 1),
  ) as BookingMicrophoneCount;

  const [open, setOpen] = useState(false);
  const [microphoneCount, setMicrophoneCount] =
    useState<BookingMicrophoneCount>(initialMic);
  const [notes, setNotes] = useState(booking.notes ?? "");
  const [micZeroAcknowledged, setMicZeroAcknowledged] = useState(
    (booking.microphone_count ?? 1) === 0,
  );
  const [submitting, setSubmitting] = useState(false);

  const skipMicNudge = Boolean(booking.provi_da_solo);

  if (!editable) return null;

  async function handleSave() {
    const blocked = bookingExtrasBlockedReason({
      microphoneCount,
      skipMicrophoneZeroNudge: skipMicNudge,
      micZeroAcknowledged,
    });
    if (blocked) {
      onError(blocked);
      return;
    }
    if (submitting) return;

    setSubmitting(true);
    try {
      const result = await updateBookingExtras(supabase, booking.id, {
        microphoneCount,
        notes,
      });
      if (!result.success) {
        onError(result.errorMessage ?? "Salvataggio non riuscito.");
        return;
      }
      setOpen(false);
      onCalendarSync(booking.id);
      onSaved();
      onSuccess("Microfoni e note aggiornati.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!open) {
    return (
      <Pressable onPress={() => setOpen(true)}>
        <Text style={styles.link}>Microfoni e note</Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.panel}>
      <BookingExtrasFields
        microphoneCount={microphoneCount}
        onMicrophoneCountChange={(value) => {
          setMicrophoneCount(value);
          setMicZeroAcknowledged(false);
        }}
        notes={notes}
        onNotesChange={setNotes}
        skipMicrophoneZeroNudge={skipMicNudge}
        micZeroAcknowledged={micZeroAcknowledged}
        onMicZeroAcknowledge={() => setMicZeroAcknowledged(true)}
      />
      <View style={styles.actions}>
        <Pressable
          disabled={submitting}
          onPress={() => void handleSave()}
          style={[styles.primaryButton, submitting && styles.buttonDisabled]}
        >
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.primaryButtonText}>Salva</Text>
          )}
        </Pressable>
        <Pressable
          disabled={submitting}
          onPress={() => {
            setOpen(false);
            setMicrophoneCount(initialMic);
            setNotes(booking.notes ?? "");
            setMicZeroAcknowledged((booking.microphone_count ?? 1) === 0);
          }}
        >
          <Text style={styles.mutedLink}>Annulla</Text>
        </Pressable>
      </View>
      <Text style={styles.meta}>
        Modificabile fino a {settings.modifyMinHours} h prima · attuale:{" "}
        {booking.microphone_count ?? 0} microfoni
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  link: {
    fontSize: 14,
    fontWeight: "600",
    color: theme.brand,
    textDecorationLine: "underline",
  },
  panel: {
    marginTop: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#e5e5e5",
    backgroundColor: "#f8f8f8",
  },
  actions: {
    marginTop: 12,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
  },
  primaryButton: {
    borderRadius: 10,
    backgroundColor: theme.brand,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minWidth: 88,
    alignItems: "center",
  },
  primaryButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "600",
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  mutedLink: {
    fontSize: 14,
    color: "#666",
    textDecorationLine: "underline",
  },
  meta: {
    marginTop: 8,
    fontSize: 11,
    color: "#888",
  },
});