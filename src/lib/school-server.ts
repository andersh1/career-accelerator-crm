import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseSchool, type School } from "@/lib/school";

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

/** The whole screen's worth of state, returned by every write so the two never drift. */
export async function view(slug: string) {
  const found = await load(slug);
  if (!found) return null;
  const [sessions, examples] = await Promise.all([
    prisma.event.findMany({
      where: { organizationId: found.row.organizationId, slug: { startsWith: sessionPrefix(slug) }, active: true },
      orderBy: { startsAt: "asc" }, select: { id: true, slug: true, startsAt: true, _count: { select: { registrations: true } } },
    }),
    examplesState(),
  ]);
  return {
    school: found.school as School,
    publishedAt: found.row.publishedAt,
    sessions: sessions.map((e) => ({ slug: e.slug, startsAt: e.startsAt, signedUp: e._count.registrations })),
    examples,
  };
}
