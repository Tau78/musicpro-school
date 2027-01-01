import { describe, expect, it } from "vitest";

import {
  associatoOnboardingRedirectPath,
  type TutorAccessGateEvaluation,
} from "./tutor-access";

function gate(
  partial: Partial<TutorAccessGateEvaluation>,
): TutorAccessGateEvaluation {
  return {
    hasTutorWards: false,
    tutorFormOk: false,
    associatoFormOk: false,
    quotaOk: false,
    canSkipOwnQuota: false,
    onboardingComplete: false,
    ...partial,
  };
}

describe("associatoOnboardingRedirectPath", () => {
  it("richiede quota quando anagrafica ok e anno non versato", () => {
    expect(
      associatoOnboardingRedirectPath(
        gate({ associatoFormOk: true, quotaOk: false }),
      ),
    ).toBe("/onboarding/quota");
  });

  it("non richiede quota se tutore può saltare la propria", () => {
    expect(
      associatoOnboardingRedirectPath(
        gate({
          hasTutorWards: true,
          tutorFormOk: true,
          associatoFormOk: true,
          quotaOk: false,
          canSkipOwnQuota: true,
        }),
      ),
    ).toBeNull();
  });

  it("manda al modulo se anagrafica associato incompleta", () => {
    expect(
      associatoOnboardingRedirectPath(
        gate({ associatoFormOk: false, quotaOk: false }),
      ),
    ).toBe("/onboarding/form");
  });

  it("priorità modulo tutore prima della quota", () => {
    expect(
      associatoOnboardingRedirectPath(
        gate({
          hasTutorWards: true,
          tutorFormOk: false,
          associatoFormOk: true,
          quotaOk: false,
        }),
      ),
    ).toBe("/onboarding/tutore");
  });
});