import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { admin, fail, load, view } from "@/lib/school-server";
import { classLookKey, lookOf, type School } from "@/lib/school";

/**
 * POST   set up the class this course is taught in
 *
 * Makes the same row the Cohorts page makes by hand, filled from the course
 * record: name, first day, and the university track. It is a shell. Nobody is
 * enrolled and nobody is emailed; the calendar, roster, staff and publishing
 * stay in Cohorts, where they already work.
 */
export const dynamic = "force-dynamic";

export async function POST(_req: NextRequest, { params }: { params: { slug: string } }) {
  const who = await admin();
  if (!who) return fail(401, "Unauthorized");
  const found = await load(params.slug);
  if (!found) return fail(404, "No such course.");
  const { school } = found;
  if (school.classId && (await prisma.cohort.findUnique({ where: { id: school.classId }, select: { id: true } }))) return fail(409, "The class is already set up.");
  if (!school.course.startsOn || !school.course.termLabel) return fail(409, "Add the first and last day of class first.");

  // "Wake Forest, Spring 2027" is how the first one was named by hand.
  const name = `${school.shortName}, ${school.course.termLabel}`;
  await prisma.$transaction(async (tx) => {
    // Someone may have made it in Cohorts already. Connect to it, do not add a twin.
    const klass =
      (await tx.cohort.findFirst({ where: { name: { equals: name, mode: "insensitive" }, track: "UNIVERSITY" }, select: { id: true } })) ??
      (await tx.cohort.create({ data: { name, track: "UNIVERSITY", isActive: true, startDate: new Date(`${school.course.startsOn}T12:00:00.000Z`) }, select: { id: true } }));
    // Their branding for the LMS, ready but OFF. It is looked at and switched on
    // in the LMS, under Class Branding. An existing choice is left alone.
    const key = classLookKey(klass.id);
    if (school.color && !(await tx.appSetting.findUnique({ where: { key } }))) {
      await tx.appSetting.create({ data: { key, value: JSON.stringify(lookOf(school, klass.id, false, who.name)) } });
    }
    const next: School = { ...school, classId: klass.id };
    await tx.schoolProfile.update({ where: { slug: params.slug }, data: { profile: next as object } });
  });
  return NextResponse.json(await view(params.slug));
}
