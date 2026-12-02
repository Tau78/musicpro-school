import type { LessonFeeRow, MemberEnrollmentWallet } from "@musicpro/database";

export type CoursePackMeta = {
  id: string;
  is_trial: boolean | null;
  price_eur: number | null;
  status: string | null;
};

export type LessonPackHomeRow = {
  enrollmentId: string;
  memberId: string;
  courseId: string;
  courseName: string;
  balance: number;
  studentLabel?: string;
  hasOpenPackFee: boolean;
  canPrepay: boolean;
};

export function openPackFeeEnrollmentIds(fees: LessonFeeRow[]): Set<string> {
  return new Set(
    fees
      .filter((f) => f.kind === "pack" && f.courseEnrollmentId)
      .map((f) => f.courseEnrollmentId as string),
  );
}

export function filterPrepaidPackWallets(
  wallets: MemberEnrollmentWallet[],
  fees: LessonFeeRow[],
  courseById: Map<string, CoursePackMeta>,
): Pick<
  LessonPackHomeRow,
  "enrollmentId" | "memberId" | "courseName" | "balance"
>[] {
  const openPackEnrollmentIds = openPackFeeEnrollmentIds(fees);

  return wallets
    .filter((w) => {
      const course = courseById.get(w.courseId);
      if (!course || course.is_trial || course.status !== "attivo") {
        return false;
      }
      const price = Number(course.price_eur ?? 0);
      if (!Number.isFinite(price) || price <= 0) return false;
      if (w.balance <= 0) return false;
      if (openPackEnrollmentIds.has(w.enrollmentId)) return false;
      return true;
    })
    .map((w) => ({
      enrollmentId: w.enrollmentId,
      memberId: w.memberId,
      courseName: w.courseName,
      balance: w.balance,
    }));
}

export function buildLessonPackHomeRows(
  wallets: MemberEnrollmentWallet[],
  fees: LessonFeeRow[],
  courseById: Map<string, CoursePackMeta>,
  memberLabelById: Map<string, string>,
): LessonPackHomeRow[] {
  const openPackEnrollmentIds = openPackFeeEnrollmentIds(fees);
  const prepayEligible = new Set(
    filterPrepaidPackWallets(wallets, fees, courseById).map((w) => w.enrollmentId),
  );
  const multiStudent = new Set(wallets.map((w) => w.memberId)).size > 1;

  return wallets
    .filter((w) => {
      const course = courseById.get(w.courseId);
      return course && !course.is_trial && course.status === "attivo";
    })
    .map((w) => ({
      enrollmentId: w.enrollmentId,
      memberId: w.memberId,
      courseId: w.courseId,
      courseName: w.courseName,
      balance: w.balance,
      studentLabel: multiStudent
        ? memberLabelById.get(w.memberId) || undefined
        : undefined,
      hasOpenPackFee: openPackEnrollmentIds.has(w.enrollmentId),
      canPrepay: prepayEligible.has(w.enrollmentId),
    }));
}