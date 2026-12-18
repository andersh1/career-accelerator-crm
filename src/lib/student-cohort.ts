/**
 * Which cohort to show for someone.
 *
 * The founding cohort ran before the LMS existed, so those Fellows have no LMS
 * account and no cohort record. Their only marker is the tag on the lead.
 */
export function studentCohort(lmsCohort: string | null | undefined, tags: string[]): string | null {
  if (lmsCohort) return lmsCohort;
  return tags.includes("founding-cohort") ? "Founding Cohort (Summer 2026)" : null;
}
