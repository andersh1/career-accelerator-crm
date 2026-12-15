import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { accountFor, admin, fail, lmsBase, MADE_HERE } from "@/lib/school-server";
import { COURSE_DEFAULTS, parseSchool, shorten, SLUG_OK } from "@/lib/school";
import { changes, checklist, OUR_PHOTOS, standing } from "@/lib/school-checklist";

/** GET: every partner and how close each is. POST: start a new one. */
export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await admin())) return fail(401, "Unauthorized");
  const rows = await prisma.schoolProfile.findMany({ orderBy: { updatedAt: "desc" } });
  return NextResponse.json(rows.flatMap((r) => {
    const s = parseSchool(r.profile);
    if (!s) return [];
    const at = standing(checklist(s));
    return [{ slug: s.slug, name: s.name, term: s.course.termLabel, logo: s.logo, color: s.color, live: Boolean(r.publishedAt && s.live), hasClass: Boolean(s.classId), done: at.done, total: at.total, ready: at.ready, unpublished: changes(s).length }];
  }));
}

/** Something else already answers at this address, so a partner page there would never be seen. */
async function taken(slug: string): Promise<boolean> {
  try {
    const res = await fetch(`${lmsBase()}/${slug}`, { redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(10_000) });
    return res.status !== 404;
  } catch { return false; }
}

export async function POST(req: NextRequest) {
  if (!(await admin())) return fail(401, "Unauthorized");
  const b = await req.json().catch(() => null);
  const name = String(b?.name ?? "").trim(), slug = String(b?.slug ?? "").trim(), termLabel = String(b?.termLabel ?? "").trim();
  if (!name) return fail(400, "What is the school called?");
  if (!termLabel) return fail(400, "Which term is it for?");
  if (!SLUG_OK.test(slug)) return fail(400, "The page address can only use lowercase letters, numbers and hyphens.");

  const held = await prisma.schoolProfile.findUnique({ where: { slug }, select: { profile: true } });
  if (held) return fail(409, `${parseSchool(held.profile)?.name ?? "Another school"} already uses /${slug}.`, { slug });
  if (await taken(slug)) return fail(409, `/${slug} is already a page on our site. Pick another address.`);

  const school = parseSchool({
    slug, name, shortName: String(b.shortName ?? "").trim() || shorten(name), collegeName: b.collegeName, logo: b.logo, logoHasName: true,
    color: b.color, accent: b.accent, photo: String(b.photo ?? "").startsWith(OUR_PHOTOS) ? b.photo : `${OUR_PHOTOS}students-table.jpg`, brand: b.brand ?? {},
    course: { termLabel, weeks: COURSE_DEFAULTS.weeks, credits: COURSE_DEFAULTS.credits, audience: COURSE_DEFAULTS.audience },
    pricing: { net: COURSE_DEFAULTS.net, scholarship: COURSE_DEFAULTS.scholarship },
  });
  if (!school) return fail(400, "That did not save. Check the name and the page address.");

  const picked = typeof b.organizationId === "string"
    ? await prisma.organization.findUnique({ where: { id: b.organizationId }, select: { id: true, name: true, website: true, schoolProfile: { select: { slug: true } } } })
    : null;
  const known = picked ? { id: picked.id, name: picked.name, website: picked.website, slug: picked.schoolProfile?.slug ?? null } : await accountFor(name);
  if (known?.slug) return fail(409, `${known.name} already has a course here. Open it and start the next term.`, { slug: known.slug });

  await prisma.$transaction(async (tx) => {
    const website = school.brand.website ?? null;
    const id = known?.id ?? (await tx.organization.create({ data: { name, type: "UNIVERSITY", website, createdBy: MADE_HERE }, select: { id: true } })).id;
    if (known && !known.website && website) await tx.organization.update({ where: { id }, data: { website } });
    await tx.schoolProfile.create({ data: { organizationId: id, slug, profile: school as object } });
  });
  return NextResponse.json({ slug });
}
