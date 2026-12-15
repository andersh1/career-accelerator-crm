import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { admin, fail } from "@/lib/school-server";

/**
 * GET: the schools we already know, ready to launch a course at.
 *
 * Includes a guess at each one's website. Few organizations have it filled in,
 * but their contacts' email addresses nearly always say it.
 */
export const dynamic = "force-dynamic";
const LOOKS_LIKE_A_SCHOOL = /\b(university|college|institute|school|academy|cuny|suny|uc|unc)\b/i;

export async function GET() {
  if (!(await admin())) return fail(401, "Unauthorized");
  const orgs = await prisma.organization.findMany({
    orderBy: { name: "asc" }, take: 2000,
    select: { id: true, name: true, type: true, website: true, contacts: { select: { email: true } }, schoolProfile: { select: { slug: true } }, _count: { select: { deals: true } } },
  });
  return NextResponse.json(orgs.filter((o) => o.type === "UNIVERSITY" || LOOKS_LIKE_A_SCHOOL.test(o.name)).map((o) => {
    const seen = new Map<string, number>();
    for (const c of o.contacts) {
      const d = c.email.toLowerCase().split("@")[1]?.split(".").slice(-2).join(".");
      if (d?.endsWith(".edu")) seen.set(d, (seen.get(d) ?? 0) + 1);
    }
    const guess = [...seen].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    return { id: o.id, name: o.name, website: o.website?.trim() || guess, contacts: o.contacts.length, deals: o._count.deals, slug: o.schoolProfile?.slug ?? null };
  }));
}
