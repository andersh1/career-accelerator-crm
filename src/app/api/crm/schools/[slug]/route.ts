import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { validateSchool, missingForLaunch, type School } from "@/lib/school";

/**
 * GET   /api/crm/schools/<slug>   one partner's profile
 * PATCH /api/crm/schools/<slug>   fill in facts as the school sends them
 *
 * PATCH is a deep merge over the stored profile, not a replace. The facts
 * arrive piecemeal over weeks (the course number from the registrar, the
 * dates from the dean, the contact from whoever answers), and whoever types
 * the third one should not have to resend the first two.
 */

async function requireAdmin() {
  const session = await getServerSession(authOptions);
  const role = (session?.user as { crmRole?: string } | undefined)?.crmRole;
  return session && role === "ADMIN" ? session : null;
}

export async function GET(_req: NextRequest, { params }: { params: { slug: string } }) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const row = await prisma.schoolProfile.findUnique({
    where: { slug: params.slug },
    include: { organization: { select: { id: true, name: true } } },
  });
  if (!row) return NextResponse.json({ error: "No such school." }, { status: 404 });

  const profile = row.profile as unknown as School;
  const sessions = await prisma.event.findMany({
    where: { organizationId: row.organizationId, active: true },
    orderBy: { startsAt: "asc" },
    select: { id: true, slug: true, title: true, startsAt: true, visibility: true,
              _count: { select: { registrations: true } } },
  });

  return NextResponse.json({
    slug: row.slug,
    organizationId: row.organizationId,
    publishedAt: row.publishedAt,
    profile,
    missing: missingForLaunch(profile),
    sessions,
  });
}

export async function PATCH(req: NextRequest, { params }: { params: { slug: string } }) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: { profile?: Partial<School>; publish?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body must be JSON." }, { status: 400 });
  }

  const row = await prisma.schoolProfile.findUnique({ where: { slug: params.slug } });
  if (!row) return NextResponse.json({ error: "No such school." }, { status: 404 });

  const current = row.profile as unknown as School;
  const patch = body.profile ?? {};

  // Deep merge one level into the nested blocks, shallow elsewhere. The slug
  // is NOT patchable: it is the public URL, and silently moving a partner's
  // live page because someone edited a form field is the kind of quiet
  // breakage nobody notices until the university does.
  const merged: School = {
    ...current,
    ...patch,
    slug: current.slug,
    course: { ...current.course, ...(patch.course ?? {}) },
    pricing: { ...current.pricing, ...(patch.pricing ?? {}) },
    contact: { ...current.contact, ...(patch.contact ?? {}) },
    brand: { ...current.brand, ...(patch.brand ?? {}) },
  };

  const problems = validateSchool(merged);
  if (problems.length) {
    return NextResponse.json({ error: problems.join(" "), problems }, { status: 400 });
  }

  const missing = missingForLaunch(merged);

  // Publishing is what makes /<slug> a page we point people at, so it is
  // refused while a fact is still missing rather than publishing a page with
  // a softened sentence where a date should be.
  if (body.publish && missing.length > 0) {
    return NextResponse.json(
      { error: `Still waiting on ${missing.length} ${missing.length === 1 ? "fact" : "facts"}.`, missing },
      { status: 409 },
    );
  }

  await prisma.schoolProfile.update({
    where: { slug: params.slug },
    data: {
      profile: merged as object,
      ...(body.publish === true ? { publishedAt: new Date() } : {}),
      ...(body.publish === false ? { publishedAt: null } : {}),
    },
  });

  return NextResponse.json({ slug: params.slug, profile: merged, missing });
}
