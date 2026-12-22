// GET /api/crm/search?q= — people, organizations, deals and cohorts in one answer.
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { leadSearchWhere } from "@/lib/lead-search";
import { NON_PARTICIPANT_TYPES, stageInfo } from "@/components/crm/constants";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const role = (session?.user as { crmRole?: string } | undefined)?.crmRole;
  if (role !== "ADMIN" && role !== "MEMBER") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  if (q.length < 2) return NextResponse.json([]);
  const has = { contains: q, mode: "insensitive" as const };

  const [people, orgs, deals, cohorts] = await Promise.all([
    prisma.lead.findMany({
      where: { deletedAt: null, ...leadSearchWhere(q) }, take: 8, orderBy: { updatedAt: "desc" },
      select: { id: true, firstName: true, lastName: true, email: true, company: true, stage: true, leadType: true },
    }),
    prisma.organization.findMany({ where: { name: has }, take: 5, select: { id: true, name: true, _count: { select: { contacts: true, deals: true } } } }),
    prisma.deal.findMany({ where: { OR: [{ title: has }, { orgName: has }] }, take: 5, select: { id: true, title: true, status: true } }),
    prisma.cohort.findMany({ where: { name: has }, take: 4, select: { id: true, name: true, isActive: true } }),
  ]);

  const words = (s: string) => s.replace(/_/g, " ").toLowerCase().replace(/^./, c => c.toUpperCase());
  return NextResponse.json([
    ...people.map(p => ({
      kind: "Person", title: `${p.firstName} ${p.lastName}`,
      note: [NON_PARTICIPANT_TYPES.has(p.leadType ?? "") ? "Contact" : stageInfo(p.stage).label, p.company, p.email].filter(Boolean).join(" · "), href: `/leads/${p.id}`,
    })),
    ...orgs.map(o => ({
      kind: "Organization", title: o.name,
      note: `${o._count.contacts} ${o._count.contacts === 1 ? "contact" : "contacts"} · ${o._count.deals} ${o._count.deals === 1 ? "deal" : "deals"}`, href: `/partnerships/organizations/${o.id}`,
    })),
    ...deals.map(d => ({ kind: "Deal", title: d.title, note: words(d.status), href: `/partnerships/deals/${d.id}` })),
    ...cohorts.map(c => ({ kind: "Cohort", title: c.name, note: c.isActive ? "Active" : "Archived", href: "/cohorts" })),
  ]);
}
