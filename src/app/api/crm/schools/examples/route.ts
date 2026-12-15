import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { admin, fail } from "@/lib/school-server";

/**
 * POST { approved }   record whether Dan has confirmed the three student
 * examples. One answer for every partner page, because they are the same three
 * students on all of them. Each names a real person's outcome, so the pages
 * hide them until this says yes.
 */
export async function POST(req: NextRequest) {
  const who = await admin();
  if (!who) return fail(401, "Unauthorized");
  const { approved } = await req.json().catch(() => ({}));
  const value = JSON.stringify({ approved: approved === true, by: who.name, at: new Date().toISOString() });
  await prisma.appSetting.upsert({ where: { key: "partner_examples_approved" }, create: { key: "partner_examples_approved", value }, update: { value } });
  return NextResponse.json(JSON.parse(value));
}
