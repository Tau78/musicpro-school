/**
 * Parità wizard band: apre `/prenotazioni` nel WebView autenticato (stesso flusso web).
 */
export function bookingWebWizardPath(options?: {
  musicaInsieme?: boolean;
}): string {
  if (options?.musicaInsieme) {
    return "/prenotazioni?musica_insieme=1";
  }
  return "/prenotazioni";
}