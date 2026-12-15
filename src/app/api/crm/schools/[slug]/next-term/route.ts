import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { admin, fail, load, view } from "@/lib/school-server";
import { termsAfter, type School } from "@/lib/school";

/**
 * POST { termLabel }   a school renews: start its next course from this one
 *
 * Same address, same brand, same price and people. Everything that belongs to
 * one term is cleared so last term's dates cannot slip through, and every
 * section needs reading again. The live page keeps showing the current term
 * until the new one is published.
 */
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: { slug: string } }) {
  if (!(await admin())) return fail(401, "Unauthorized");
  const { termLabel } = await req.json().catch(() => ({}));
  if (typeof termLabel !== "string" || !/^(Spring|Summer|Fall|Winter) 20\d\d$/.test(termLabel)) return fail(400, "Pick the term.");
  const found = await load(params.slug);
  if (!found) return fail(404, "No such course.");
  const { school } = found;
  if (!school.live) return fail(409, "This course has not launched yet, so just change its term.");
  if (!termsAfter(school.course.termLabel).includes(termLabel)) return fail(409, `Pick a term after ${school.course.termLabel}.`);

  const next: School = {
    ...school, checks: {}, classId: null, sessions: [], meetingUrl: null, jobAnswer: null,
    course: { ...school.course, termLabel, courseNumber: null, startsOn: null, endsOn: null, meetingPattern: null, registrationOpensOn: null, registrationUrl: null },
  };
  await prisma.schoolProfile.update({ where: { slug: params.slug }, data: { profile: next as object } });
  return NextResponse.json(await view(params.slug));
}
