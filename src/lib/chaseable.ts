/**
 * WHO IS WORTH CHASING: an open deal with a possible Fellow. An allowlist, so a
 * stage nobody thought about stays quiet until someone decides otherwise.
 *
 * Home, the Monday report and the AI brief each had their own "everything
 * except Enrolled and Lost". On 22 Dec 2026 Home called 39 people stale, and 33
 * of them had graduated, withdrawn, been declined, gone cold, or asked us to
 * keep in touch.
 *
 * leadType is nullable, and a bare notIn drops nulls, hence the OR.
 */
import { ACTIVE_STAGES, NON_PARTICIPANT_TYPES } from "@/components/crm/constants";

export const CHASEABLE = {
  deletedAt: null,
  stage: { in: [...ACTIVE_STAGES] as string[] },
  OR: [{ leadType: null }, { leadType: { notIn: Array.from(NON_PARTICIPANT_TYPES) } }],
};

export const isChaseable = (l: { stage: string; leadType?: string | null }) =>
  (ACTIVE_STAGES as readonly string[]).includes(l.stage) && !(l.leadType && NON_PARTICIPANT_TYPES.has(l.leadType));
