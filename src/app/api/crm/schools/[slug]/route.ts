import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { admin, fail, view } from "@/lib/school-server";
import { parseSchool, type School } from "@/lib/school";
import { canTick, checklist, OUR_PHOTOS } from "@/lib/school-checklist";

/**
 * GET    one partner, with sign-up counts
 * PATCH  { patch }  change the DRAFT    { tick: { section, on } }  sign a section off
 *
 * Nothing here can touch the public page. That only happens in ./launch.
 */
export const dynamic = "force-dynamic";
type Ctx = { params: { slug: string } };

export async function GET(_req: NextRequest, { params }: Ctx) {
  if (!(await admin())) return fail(401, "Unauthorized");
  const v = await view(params.slug);
  return v ? NextResponse.json(v) : fail(404, "No such school.");
}

/** Fields a person can edit. Anything else in the body is ignored. */
const TOP = ["name", "shortName", "collegeName", "logo", "logoHasName", "color", "accent", "photo", "jobAnswer", "address", "sessions", "meetingUrl"] as const;
const NESTED = ["course", "pricing", "contact", "brand"] as const;

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const who = await admin();
  if (!who) return fail(401, "Unauthorized");
  const body = await req.json().catch(() => null);
  if (!body) return fail(400, "Nothing to save.");

  const error = await prisma.$transaction(async (tx) => {
    // Locked, so two people editing different fields at once both land.
    await tx.$queryRaw`SELECT id FROM "SchoolProfile" WHERE slug = ${params.slug} FOR UPDATE`;
    const row = await tx.schoolProfile.findUnique({ where: { slug: params.slug } });
    const now = row && parseSchool(row.profile);
    if (!row || !now) return { status: 404, text: "No such school." };

    const next: Record<string, unknown> = { ...now };
    const patch = (body.patch ?? {}) as Record<string, unknown>;
    for (const k of TOP) if (k in patch) next[k] = patch[k];
    for (const k of NESTED) if (patch[k] && typeof patch[k] === "object") next[k] = { ...(now[k] as object), ...(patch[k] as object) };

    if (typeof next.logo === "string" && next.logo.length > 400_000) return { status: 413, text: "That logo file is too big. Use one under 250 KB." };
    for (const k of ["color", "accent"]) if (next[k] && !/^#[0-9a-f]{6}$/i.test(String(next[k]))) return { status: 400, text: "Colors need to look like #1c2b48." };
    if (patch.photo && !String(patch.photo).startsWith(OUR_PHOTOS)) return { status: 400, text: "Pick one of our own photos." };
    if (!String(next.name ?? "").trim()) return { status: 400, text: "The school needs a name." };

    const school = parseSchool(next);
    if (!school) return { status: 400, text: "That did not save." };

    if (body.tick) {
      const sec = checklist(school).find((x) => x.id === body.tick.section);
      if (!sec) return { status: 400, text: "No such section." };
      if (body.tick.on) {
        if (!canTick(sec)) return { status: 409, text: "Finish this section first." };
        // Ticked against what they were LOOKING at. If someone else changed it
        // a moment ago, they have not read the new version yet.
        if (body.tick.print && body.tick.print !== sec.print) return { status: 409, text: "This section just changed. Have another look, then tick it." };
        school.checks = { ...school.checks, [sec.id]: { print: sec.print, by: who.name, at: new Date().toISOString() } };
      } else {
        const rest = { ...school.checks };
        delete rest[sec.id];
        school.checks = rest;
      }
    }

    await tx.schoolProfile.update({ where: { slug: params.slug }, data: { profile: school as School as object } });
    // The organization was created from this name, typo and all. Keep them together.
    if (school.name !== now.name) await tx.organization.updateMany({ where: { id: row.organizationId, name: now.name }, data: { name: school.name } });
    return null;
  });

  if (error) return fail(error.status, error.text);
  return NextResponse.json(await view(params.slug));
}
