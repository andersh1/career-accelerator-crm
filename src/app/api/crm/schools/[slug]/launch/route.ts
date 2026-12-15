import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { admin, fail, lmsBase, load, sessionPrefix, view } from "@/lib/school-server";
import { factsOf, sessionLabel, TIMEZONE, type School } from "@/lib/school";
import { checklist, easternNow, standing } from "@/lib/school-checklist";
import { fromEasternNaive } from "@/lib/timezone";

/**
 * POST    put the approved draft live: the page, then the info sessions
 * DELETE  take the page down
 *
 * The only code that can change what the public sees. Every rule the screen
 * shows is checked again here, because a screen can be stale and a button can
 * be pressed twice. Then it goes and looks at the live page itself, and
 * reports what it found: "launched" means someone saw it, not that a query ran.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;
type Ctx = { params: { slug: string } };

export async function POST(req: NextRequest, { params }: Ctx) {
  const who = await admin();
  if (!who) return fail(401, "Unauthorized");
  const body = await req.json().catch(() => ({}));
  const found = await load(params.slug);
  if (!found) return fail(404, "No such school.");
  const { school, row } = found;

  const at = standing(checklist(school));
  if (at.blockers.length) return fail(409, `Not ready yet: ${at.blockers.join(", ")}.`);
  if (at.unchecked.length) return fail(409, `Still to be checked: ${at.unchecked.join(", ")}.`);
  if (body.danApproved !== true) return fail(409, "Dan needs to approve the page before it goes live.");

  const clock = easternNow();
  const plan = school.sessions.filter((s) => s.at > clock).map((s) => ({
    slug: `${sessionPrefix(school.slug)}${s.at.replace(/[T:]/g, "-")}`,
    label: sessionLabel(s.at),
    data: {
      organizationId: row.organizationId,
      title: `Career Accelerator at ${school.shortName}: info session`,
      description: `A live conversation about the Career Accelerator at ${school.name}, with students who have taken it. Bring your questions.`,
      eventType: "ZOOM", meetingUrl: school.meetingUrl, timezone: TIMEZONE, visibility: "PUBLIC", active: true,
      startsAt: fromEasternNaive(s.at), endsAt: new Date(fromEasternNaive(s.at).getTime() + s.minutes * 60_000),
    },
  }));

  // A session someone has signed up for is a promise. It is not dropped by
  // editing a list; whoever wants it gone has to tell those people first.
  const open = await prisma.event.findMany({
    where: { organizationId: row.organizationId, slug: { startsWith: sessionPrefix(school.slug) }, active: true, startsAt: { gt: new Date() } },
    select: { id: true, slug: true, startsAt: true, _count: { select: { registrations: true } } },
  });
  const dropped = open.filter((e) => !plan.some((p) => p.slug === e.slug));
  const promised = dropped.find((e) => e._count.registrations > 0);
  if (promised) {
    const when = promised.startsAt.toLocaleString("en-US", { timeZone: TIMEZONE, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
    return fail(409, `${promised._count.registrations} ${promised._count.registrations === 1 ? "person has" : "people have"} signed up for ${when} ET. Put that session back, or write to them first. Their names are in Events.`);
  }

  await prisma.$transaction(async (tx) => {
    for (const p of plan) await tx.event.upsert({ where: { slug: p.slug }, create: { slug: p.slug, ...p.data }, update: p.data });
    if (dropped.length) await tx.event.updateMany({ where: { id: { in: dropped.map((e) => e.id) } }, data: { active: false } });
    const next: School = { ...school, live: factsOf(school), launch: { by: who.name, at: new Date().toISOString() } };
    await tx.schoolProfile.update({ where: { slug: school.slug }, data: { profile: next as object, publishedAt: row.publishedAt ?? new Date() } });
  });

  return NextResponse.json({ ...(await view(school.slug)), proof: await look(school, plan) });
}

type Seen = { ok: boolean; what: string };

async function look(school: School, plan: { slug: string; label: string }[]): Promise<Seen[]> {
  const get = async (url: string) => {
    try { return await fetch(url, { cache: "no-store", redirect: "follow", signal: AbortSignal.timeout(15_000) }); } catch { return null; }
  };
  const seen: Seen[] = [];
  const page = await get(`${lmsBase()}/${school.slug}`);
  const html = page?.ok ? await page.text() : "";
  const clean = html.replace(/&amp;/g, "&").replace(/&#x27;/g, "'");
  seen.push(html ? { ok: true, what: "The page is live and loading." } : { ok: false, what: `The page did not load (${page?.status ?? "no answer"}).` });
  if (html) {
    const facts = [school.course.courseNumber, school.course.meetingPattern, school.course.facultyOfRecord, school.contact.email].filter(Boolean) as string[];
    const lost = facts.filter((f) => !clean.includes(f));
    seen.push(lost.length ? { ok: false, what: `Not found on the page: ${lost.join(", ")}.` } : { ok: true, what: "The course facts on it match this record." });
  }
  const events = await prisma.event.count({ where: { slug: { in: plan.map((p) => p.slug) }, active: true, meetingUrl: { not: null } } });
  seen.push(events === plan.length ? { ok: true, what: `${events} info ${events === 1 ? "session is" : "sessions are"} open for sign-up.` } : { ok: false, what: `Only ${events} of ${plan.length} info sessions opened.` });
  const reg = await get(school.course.registrationUrl ?? "");
  // Plenty of university sites turn away anything that is not a browser, so
  // only a clear "no such page" counts against the link.
  seen.push(reg && reg.status !== 404 && reg.status !== 410 ? { ok: true, what: "The registration link answers." } : { ok: false, what: "The registration link did not open. Try it yourself." });
  return seen;
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  if (!(await admin())) return fail(401, "Unauthorized");
  if (!(await load(params.slug))) return fail(404, "No such school.");
  // The page goes; the sessions stay. People may already be signed up.
  await prisma.schoolProfile.update({ where: { slug: params.slug }, data: { publishedAt: null } });
  return NextResponse.json(await view(params.slug));
}
