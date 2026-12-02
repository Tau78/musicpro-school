export type RequestParticipantInvitesResult = {
  success: boolean;
  sent?: number;
  skipped?: number;
  failed?: number;
  devMode?: boolean;
  message?: string;
};

export interface RequestParticipantInvitesOptions {
  force?: boolean;
  participantIds?: string[];
}

/**
 * Richiede invio email invito quota sala ai partecipanti (best-effort).
 */
export async function requestParticipantInviteEmails(
  bookingId: string,
  options: RequestParticipantInvitesOptions = {},
): Promise<RequestParticipantInvitesResult> {
  try {
    const resp = await fetch(
      `/api/bookings/${encodeURIComponent(bookingId)}/send-participant-invites`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          force: options.force === true,
          participant_ids: options.participantIds,
        }),
        credentials: "same-origin",
      },
    );

    const data = (await resp.json()) as RequestParticipantInvitesResult & {
      dev_mode?: boolean;
    };

    return {
      success: resp.ok && data.success !== false,
      sent: data.sent,
      skipped: data.skipped,
      failed: data.failed,
      devMode: data.dev_mode,
      message: data.message,
    };
  } catch {
    return {
      success: false,
      message: "Impossibile inviare gli inviti ai partecipanti.",
    };
  }
}