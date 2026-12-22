// GET /api/crm/relationships — partner contacts with where each one stands and what is next.
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NON_PARTICIPANT_TYPES } from "@/components/crm/constants";
import { readRelationship } from "@/lib/relationship";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getServerSession(authOptions);
  const role = (session?.user as { crmRole?: string } | undefined)?.crmRole;
  if (role !== "ADMIN" && role !== "MEMBER") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const leads = await prisma.lead.findMany({
    where: { deletedAt: null, leadType: { in: Array.from(NON_PARTICIPANT_TYPES) } },
    select: {
      id: true, firstName: true, lastName: true, email: true, phone: true, company: true, jobTitle: true,
      tags: true, assignedTo: true, organization: { select: { id: true, name: true } },
      activities: { orderBy: { createdAt: "desc" }, take: 40, select: { type: true, subject: true, content: true, metadata: true, createdAt: true } },
      tasks: { where: { completedAt: null }, orderBy: { dueAt: "asc" }, take: 1, select: { id: true, title: true, dueAt: true } },
    },
  });
  const now = new Date();
  return NextResponse.json(leads.map(({ activities, tasks, ...l }) => ({ ...l, ...readRelationship(activities, now), next: tasks[0] ?? null })));
}
