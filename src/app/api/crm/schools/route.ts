import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { validateSchool, missingForLaunch, type School } from "@/lib/school";

/**
 * GET  /api/crm/schools   list every partner, with what each still needs
 * POST /api/crm/schools   create or update one partner's profile
 *
 * Admin only: a partner profile is public-facing copy, and the page it drives
 * sits on a university's co-branded URL.
 *
 * The profile column is plain JSON, so `validateSchool` runs on every write.
 * It is the only thing between a typo here and "undefined" rendering on a
 * partner university's page.
 */

async function requireAdmin() {
  const session = await getServerSession(authOptions);
  const role = (session?.user as { crmRole?: string } | undefined)?.crmRole;
  return session && role === "ADMIN" ? session : null;
}

export async function GET() {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rows = await prisma.schoolProfile.findMany({
    orderBy: { updatedAt: "desc" },
    include: { organization: { select: { id: true, name: true } } },
  });
  return NextResponse.json(
    rows.map((r) => {
      const profile = r.profile as unknown as School;
      return {
        id: r.id,
        slug: r.slug,
        name: profile.name,
        organizationId: r.organizationId,
        publishedAt: r.publishedAt,
        updatedAt: r.updatedAt,
        missing: missingForLaunch(profile),
      };
    }),
  );
}

export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { profile?: unknown; organizationId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body must be JSON." }, { status: 400 });
  }

  const problems = validateSchool(body.profile);
  if (problems.length) {
    return NextResponse.json({ error: problems.join(" "), problems }, { status: 400 });
  }
  const profile = body.profile as School;

  // The slug is the public URL path, so it must not collide with another
  // partner. Checked here rather than relying on the unique index so the
  // message says which school already holds it.
  const clash = await prisma.schoolProfile.findUnique({
    where: { slug: profile.slug },
    select: { organizationId: true, profile: true },
  });
  if (clash && clash.organizationId !== body.organizationId) {
    const held = (clash.profile as unknown as School).name;
    return NextResponse.json(
      { error: `/${profile.slug} is already used by ${held}. Pick another path.` },
      { status: 409 },
    );
  }

  // One Organization per partner. Reuse the one the caller named, otherwise
  // create it, so a school added here also shows up as a CRM organization that
  // deals, contacts and events can hang off.
  const organizationId =
    body.organizationId ??
    (
      await prisma.organization.create({
        data: { name: profile.name, type: "UNIVERSITY", website: profile.brand.website ?? null },
        select: { id: true },
      })
    ).id;

  const saved = await prisma.schoolProfile.upsert({
    where: { organizationId },
    create: { organizationId, slug: profile.slug, profile: profile as object },
    update: { slug: profile.slug, profile: profile as object },
  });

  return NextResponse.json({
    id: saved.id,
    organizationId,
    slug: saved.slug,
    missing: missingForLaunch(profile),
  });
}
