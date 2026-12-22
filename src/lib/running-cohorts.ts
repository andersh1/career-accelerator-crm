/**
 * Which cohorts are still being taught.
 *
 * `Cohort.isActive` is a switch nobody throws the week a cohort finishes, so
 * anything that asks "who is quiet?" or "what is missing?" has to ask the
 * calendar instead, or it reports graduates for ever. The same rule as the
 * LMS's lib/cohort-lifecycle: the last scheduled date plus seven days, and a
 * cohort with nothing scheduled counts as running.
 */
import { prisma } from "@/lib/prisma";

const WIND_DOWN_DAYS = 7;

export async function runningCohortIds(now: Date = new Date()): Promise<string[]> {
  const cohorts = await prisma.cohort.findMany({ where: { isActive: true }, select: { id: true } });
  const where = { cohortId: { in: cohorts.map(c => c.id) } };
  const [sched, meets, dues] = await Promise.all([
    prisma.cohortSchedule.groupBy({ by: ["cohortId"], where, _max: { sessionDate: true, assignmentDue: true } }),
    prisma.cohortSession.groupBy({ by: ["cohortId"], where, _max: { startsAt: true } }),
    prisma.cohortModule.groupBy({ by: ["cohortId"], where, _max: { assignmentDue: true } }),
  ]);
  const last = new Map<string, number>();
  const see = (id: string, d: Date | null) => { if (d) last.set(id, Math.max(last.get(id) ?? 0, d.getTime())); };
  for (const s of sched) { see(s.cohortId, s._max.sessionDate); see(s.cohortId, s._max.assignmentDue); }
  for (const m of meets) see(m.cohortId, m._max.startsAt);
  for (const d of dues) see(d.cohortId, d._max.assignmentDue);
  return cohorts
    .filter(c => { const t = last.get(c.id); return t === undefined || t + WIND_DOWN_DAYS * 86_400_000 > now.getTime(); })
    .map(c => c.id);
}
