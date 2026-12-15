import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { classLookKey, parseClassLook, parseSchool, type School } from "@/lib/school";
import { normalizeOrgName } from "@/lib/organizations";

/** Shared by every /api/crm/schools route. Admin only: this is public-facing copy under a university's name. */
export async function admin(): Promise<{ name: string; email: string } | null> {
  const session = await getServerSession(authOptions);
  const u = session?.user as { name?: string; email?: string; crmRole?: string } | undefined;
  return u?.crmRole === "ADMIN" && u.email ? { name: u.name?.split(" ")[0] || u.email, email: u.email } : null;
}

export const fail = (status: number, error: string, extra: object = {}) => NextResponse.json({ error, ...extra }, { status });

/** Where the page is rendered. Local development points this at localhost. */
export const lmsBase = () =>
  (process.env.NEXT_PUBLIC_LMS_BASE_URL || process.env.LMS_URL || "https://lms.vantagecareer.co").replace(/\/+$/, "");

export const sessionPrefix = (slug: string) => `${slug}-info-`;

export async function load(slug: string) {
  const row = await prisma.schoolProfile.findUnique({ where: { slug } });
  const school = row && parseSchool(row.profile);
  return school ? { row, school } : null;
}

export async function examplesState(): Promise<{ approved: boolean; by?: string; at?: string }> {
  const row = await prisma.appSetting.findUnique({ where: { key: "partner_examples_approved" } });
  try { return row ? JSON.parse(row.value) : { approved: false }; } catch { return { approved: false }; }
}

/** Marks an organization this tool had to create, so it knows which ones are its own to tidy. */
export const MADE_HERE = "course-launch";

/**
 * Which organization a course belongs to. An existing account always wins: that
 * is where the contacts, the deal and the history are. The first school added
 * here was typed with a typo and quietly became a second, empty New Haven.
 *
 * Uses the CRM's one matcher, so "The University of New Haven." is the same
 * place as "University of New Haven".
 */
export async function accountFor(name: string): Promise<{ id: string; name: string; website: string | null; slug: string | null } | null> {
  const key = normalizeOrgName(name);
  if (!key) return null;
  const all = await prisma.organization.findMany({ select: { id: true, name: true, website: true, schoolProfile: { select: { slug: true } } }, take: 2000 });
  const hit = all.find((o) => normalizeOrgName(o.name) === key);
  return hit ? { id: hit.id, name: hit.name, website: hit.website, slug: hit.schoolProfile?.slug ?? null } : null;
}

/** The whole screen's worth of state, returned by every write so the two never drift. */
export async function view(slug: string) {
  const found = await load(slug);
  if (!found) return null;
  const classId = found.school.classId;
  const [sessions, examples, org, klass, look] = await Promise.all([
    prisma.event.findMany({
      where: { organizationId: found.row.organizationId, slug: { startsWith: sessionPrefix(slug) }, active: true },
      orderBy: { startsAt: "asc" }, select: { id: true, slug: true, startsAt: true, _count: { select: { registrations: true } } },
    }),
    examplesState(),
    prisma.organization.findUnique({
      where: { id: found.row.organizationId },
      select: { id: true, name: true, contacts: { select: { firstName: true, lastName: true, email: true, jobTitle: true }, orderBy: { firstName: "asc" }, take: 12 } },
    }),
    found.school.classId
      ? prisma.cohort.findUnique({ where: { id: found.school.classId }, select: { id: true, name: true, publishedAt: true, _count: { select: { users: { where: { withdrawnAt: null } }, sessions: true } } } })
      : null,
    classId ? prisma.appSetting.findUnique({ where: { key: classLookKey(classId) } }) : null,
  ]);
  return {
    school: found.school as School,
    publishedAt: found.row.publishedAt,
    sessions: sessions.map((e) => ({ slug: e.slug, startsAt: e.startsAt, signedUp: e._count.registrations })),
    examples,
    org: org && { id: org.id, name: org.name },
    contacts: (org?.contacts ?? []).map((c) => ({ name: `${c.firstName} ${c.lastName}`.trim(), email: c.email, title: c.jobTitle })),
    klass: klass && { id: klass.id, name: klass.name, students: klass._count.users, meetings: klass._count.sessions, open: Boolean(klass.publishedAt), branded: parseClassLook(look?.value, klass.id)?.on ?? false },
  };
}
