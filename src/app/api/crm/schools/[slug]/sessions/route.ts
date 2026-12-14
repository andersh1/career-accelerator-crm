import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { School } from "@/lib/school";

/**
 * POST /api/crm/schools/<slug>/sessions
 *
 * Create this school's info sessions in one go. The sessions are ordinary
 * Event rows, so everything the CRM already does for events applies to them
 * untouched: the public registration page at crm.vantagecareer.co, the 7-day
 * and 24-hour reminder cron, attendance, the follow-up sequence. None of that
 * is reimplemented here, and the partner landing page reads these same rows
 * to name the dates and link the button.
 *
 * The dates are given, never guessed. Picking a date is a scheduling decision
 * involving real people's calendars, so this endpoint takes the ones David
 * chose and does the tedious part: titles, slugs, the organization link, the
 * timezone, and not creating the same session twice.
 */

const TITLE = (school: School) => `Info Session — Career Accelerator at ${school.shortName}`;

/** "newhaven-info-2027-04-14". Readable in a URL and unique per school per day. */
function sessionSlug(schoolSlug: string, startsAt: Date, timezone: string): string {
  const day = new Intl.DateTimeFormat("en-CA", {
    year: "numeric", month: "2-digit", day: "2-digit", timeZone: timezone,
  }).format(startsAt);
  return `${schoolSlug}-info-${day}`;
}

export async function POST(req: NextRequest, { params }: { params: { slug: string } }) {
  const session = await getServerSession(authOptions);
  const role = (session?.user as { crmRole?: string } | undefined)?.crmRole;
  if (!session || role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    dates?: string[];
    durationMinutes?: number;
    meetingUrl?: string;
    timezone?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body must be JSON." }, { status: 400 });
  }

  const row = await prisma.schoolProfile.findUnique({ where: { slug: params.slug } });
  if (!row) return NextResponse.json({ error: "No such school." }, { status: 404 });
  const school = row.profile as unknown as School;

  const timezone = body.timezone || "America/New_York";
  const minutes = body.durationMinutes && body.durationMinutes > 0 ? body.durationMinutes : 45;

  const dates = (body.dates ?? [])
    .map((d) => new Date(d))
    .filter((d) => !Number.isNaN(d.getTime()));
  if (dates.length === 0) {
    return NextResponse.json({ error: "Give at least one date and time." }, { status: 400 });
  }
  // A session in the past can never be registered for and would still show up
  // in the CRM's lists, so it is refused rather than quietly created.
  const past = dates.filter((d) => d.getTime() <= Date.now());
  if (past.length > 0) {
    return NextResponse.json(
      { error: `${past.length === 1 ? "That date is" : "Those dates are"} in the past.` },
      { status: 400 },
    );
  }
  if (body.meetingUrl && !/^https:\/\//i.test(body.meetingUrl)) {
    return NextResponse.json({ error: "The meeting link must start with https://." }, { status: 400 });
  }

  const created: { slug: string; startsAt: Date }[] = [];
  const skipped: string[] = [];

  for (const startsAt of dates.sort((a, b) => a.getTime() - b.getTime())) {
    const slug = sessionSlug(params.slug, startsAt, timezone);

    // Idempotent on the slug, which is one session per school per day. Pressing
    // the button twice adds nothing; it does not create a duplicate that then
    // sends every registrant two sets of reminders.
    const exists = await prisma.event.findUnique({ where: { slug }, select: { id: true } });
    if (exists) { skipped.push(slug); continue; }

    await prisma.event.create({
      data: {
        organizationId: row.organizationId,
        slug,
        title: TITLE(school),
        description:
          `A live conversation about the Career Accelerator at ${school.name}, with students who have taken it. ` +
          `Bring your questions.`,
        eventType: "ZOOM",
        meetingUrl: body.meetingUrl ?? null,
        startsAt,
        endsAt: new Date(startsAt.getTime() + minutes * 60_000),
        timezone,
        visibility: "PUBLIC",
        active: true,
      },
    });
    created.push({ slug, startsAt });
  }

  return NextResponse.json({ created, skipped });
}
