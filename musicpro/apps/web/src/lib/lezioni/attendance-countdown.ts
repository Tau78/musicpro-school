/**
 * Countdown «annulla presenza» su home docente e Oggi.
 * A zero la riga resta bloccata (niente pulsanti) finché il salvataggio
 * non chiude la card o non fallisce.
 */

export type CountdownMark<A extends string = string> = {
  action: A;
  secondsLeft: number;
  /** Countdown chiuso: salvataggio in corso. I pulsanti non tornano. */
  locking: boolean;
};

export type CountdownControls = "undo" | "locked" | "actions" | "hidden";

/** Quale controllo mostrare a destra della riga. */
export function attendanceMarkControls(
  state: Pick<CountdownMark, "locking"> | null | undefined,
  exiting: boolean,
): CountdownControls {
  if (exiting) return "hidden";
  if (state?.locking) return "locked";
  if (state) return "undo";
  return "actions";
}

/**
 * Un tick da 1s. A zero la riga resta in `pending` con `locking`,
 * così la UI non ricade sui pulsanti Assente/Annullata/Presente.
 */
export function stepAttendanceCountdown<A extends string>(
  pending: Record<string, CountdownMark<A>>,
): {
  pending: Record<string, CountdownMark<A>>;
  due: { id: string; action: A }[];
} {
  const due: { id: string; action: A }[] = [];
  let changed = false;
  const next: Record<string, CountdownMark<A>> = {};

  for (const [id, state] of Object.entries(pending)) {
    if (state.locking) {
      next[id] = state;
      continue;
    }
    changed = true;
    if (state.secondsLeft <= 1) {
      due.push({ id, action: state.action });
      next[id] = { ...state, secondsLeft: 0, locking: true };
      continue;
    }
    next[id] = { ...state, secondsLeft: state.secondsLeft - 1 };
  }

  return { pending: changed ? next : pending, due };
}
