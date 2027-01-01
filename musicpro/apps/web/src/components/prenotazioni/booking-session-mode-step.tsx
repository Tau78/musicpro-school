"use client";

export type StandardSessionChoice = "provi" | "group";

export function BookingSessionModeStep({
  slotAllowsProvi,
  choice,
  onChoiceChange,
  onContinue,
  onBack,
}: {
  slotAllowsProvi: boolean;
  choice: StandardSessionChoice | null;
  onChoiceChange: (value: StandardSessionChoice) => void;
  onContinue: () => void;
  onBack: () => void;
}) {
  return (
    <section className="mt-3 space-y-4 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm sm:mt-4 sm:p-5">
      <div className="min-w-0">
        <h2 className="text-base font-medium text-[var(--brand)] sm:text-lg">
          Come prenoti questa prova?
        </h2>
        <p className="mt-1 text-xs text-neutral-600 sm:text-sm">
          Da febbraio serve indicare se vieni da solo (solo fasce PROVI) o con il
          gruppo.
        </p>
      </div>
      <ul className="grid min-w-0 max-w-full gap-2">
        <li>
          <button
            type="button"
            disabled={!slotAllowsProvi}
            onClick={() => onChoiceChange("provi")}
            className={`w-full min-w-0 rounded-lg border px-3 py-3 text-left text-sm transition ${
              choice === "provi"
                ? "border-[var(--brand)] bg-[var(--brand)]/5"
                : "border-neutral-200 hover:border-[var(--brand)]"
            } disabled:cursor-not-allowed disabled:opacity-50`}
          >
            <span className="font-medium">PROVI da solo</span>
            <span className="mt-0.5 block text-xs text-neutral-600">
              {slotAllowsProvi
                ? "Solo in questa fascia; nessun gruppo da indicare."
                : "Questa fascia non consente PROVI da solo."}
            </span>
          </button>
        </li>
        <li>
          <button
            type="button"
            onClick={() => onChoiceChange("group")}
            className={`w-full min-w-0 rounded-lg border px-3 py-3 text-left text-sm transition ${
              choice === "group"
                ? "border-[var(--brand)] bg-[var(--brand)]/5"
                : "border-neutral-200 hover:border-[var(--brand)]"
            }`}
          >
            <span className="font-medium">Provo con il gruppo</span>
            <span className="mt-0.5 block text-xs text-neutral-600">
              Con una Band o indicando gli associati che vengono in sala.
            </span>
          </button>
        </li>
      </ul>
      <StepActions
        canContinue={choice != null && (choice !== "provi" || slotAllowsProvi)}
        onContinue={onContinue}
        onBack={onBack}
      />
    </section>
  );
}

function StepActions({
  canContinue,
  onContinue,
  onBack,
}: {
  canContinue: boolean;
  onContinue: () => void;
  onBack: () => void;
}) {
  return (
    <div className="flex min-w-0 max-w-full flex-wrap gap-2">
      <button
        type="button"
        disabled={!canContinue}
        onClick={onContinue}
        className="rounded-lg bg-[var(--brand)] px-4 py-2.5 text-sm font-medium text-white hover:bg-[var(--brand)]/90 disabled:opacity-60"
      >
        Continua
      </button>
      <button
        type="button"
        onClick={onBack}
        className="rounded-lg border border-neutral-300 px-4 py-2.5 text-sm"
      >
        Indietro
      </button>
    </div>
  );
}