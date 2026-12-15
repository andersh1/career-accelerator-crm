import type { School } from "@/lib/school";

/**
 * The pre-flight review for a partner page.
 *
 * WHY THIS IS SEPARATE FROM missingForLaunch. That function answers "is a fact
 * absent", which is the easy half. The half that actually bites is a fact that
 * is PRESENT AND WRONG. The first school added to this system went in as
 * "Unviersity of New haven" — a typo and a lost capital, in the one string
 * that appears largest on a university's own co-branded page. Nothing flagged
 * it, because the field was filled.
 *
 * So this lists EVERY value that reaches the public page, each shown the way
 * the page will show it, for a human to read once before publishing. Reading
 * your own words back is what catches a typo; no checker finds them all.
 *
 * On top of that it runs cheap, high-signal checks for the mistakes that are
 * easy to make and embarrassing to ship: a word left lowercase in a name,
 * doubled spaces, an end date before its start, a scholarship bigger than the
 * price, a contact email on a different domain than the school's own site.
 *
 * These are WARNINGS, never blocks. A rule that is right 95% of the time and
 * blocks the other 5% teaches people to work around it. Publishing is blocked
 * only by a genuinely missing fact.
 */

export type Level = "ok" | "missing" | "warn";

export interface ReviewRow {
  /** What to call it in the list. */
  label: string;
  /** The value as the public page will render it, or null when absent. */
  shown: string | null;
  level: Level;
  /** Present on "warn": what looks off, in one sentence. */
  note?: string;
}

export interface ReviewGroup {
  title: string;
  rows: ReviewRow[];
}

const BLANK = /^\s*$/;

/** A word left lowercase inside an otherwise capitalised name. */
function lowercaseWordInName(v: string): string | null {
  const words = v.trim().split(/\s+/);
  const small = new Set(["of", "the", "at", "for", "and", "in", "on", "de", "von"]);
  const offenders = words.filter((w, i) =>
    i > 0 && /^[a-z]/.test(w) && !small.has(w.toLowerCase()) && w.length > 2);
  return offenders.length ? `"${offenders[0]}" is lowercase. Did you mean "${offenders[0][0].toUpperCase()}${offenders[0].slice(1)}"?` : null;
}

function textIssues(v: string): string | null {
  if (v !== v.trim()) return "There is a space at the start or end.";
  if (/\s{2,}/.test(v)) return "There are two spaces in a row.";
  return null;
}

/** "2027-05-24" → "May 24, 2027", without letting a timezone shift the day. */
function human(iso: string | null): string | null {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

function hostOf(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** The registrable part of a host, so "pompea.newhaven.edu" matches "newhaven.edu". */
function rootDomain(host: string | null): string | null {
  if (!host) return null;
  const parts = host.split(".");
  return parts.length <= 2 ? host : parts.slice(-2).join(".");
}

function row(label: string, value: string | null | undefined, opts: { check?: (v: string) => string | null } = {}): ReviewRow {
  const v = typeof value === "string" ? value : null;
  if (v === null || BLANK.test(v)) return { label, shown: null, level: "missing" };
  const note = opts.check?.(v) ?? textIssues(v);
  return { label, shown: v, level: note ? "warn" : "ok", ...(note ? { note } : {}) };
}

export function reviewSchool(school: School): ReviewGroup[] {
  const { course, pricing, contact } = school;
  const siteRoot = rootDomain(hostOf(school.brand?.website ?? null));

  const identity: ReviewRow[] = [
    row("Name, as it appears on the page", school.name, {
      check: (v) => textIssues(v) ?? lowercaseWordInName(v),
    }),
    row("Short name, used in the title and body", school.shortName, {
      check: (v) => textIssues(v) ?? lowercaseWordInName(v),
    }),
    row("College or school within the university", school.collegeName),
    { label: "Web address", shown: `/${school.slug}`, level: "ok" },
    school.logo
      ? { label: "Logo", shown: school.logo.startsWith("data:") ? "A copy is stored with the record" : school.logo, level: "ok" }
      : { label: "Logo", shown: null, level: "missing" },
    row("Brand colour", school.color, {
      check: (v) => (/^#[0-9a-f]{6}$/i.test(v) ? null : "That is not a six-digit hex colour."),
    }),
  ];

  const dateIssue = (() => {
    if (!course.startsOn || !course.endsOn) return null;
    return course.endsOn <= course.startsOn ? "The end date is not after the start date." : null;
  })();

  const theCourse: ReviewRow[] = [
    row("Course number", course.courseNumber),
    row("Term", course.termLabel, {
      check: (v) => textIssues(v) ?? (/\d{4}/.test(v) ? null : "There is no year in the term."),
    }),
    course.startsOn
      ? { label: "First day", shown: human(course.startsOn), level: dateIssue ? "warn" : "ok", ...(dateIssue ? { note: dateIssue } : {}) }
      : { label: "First day", shown: null, level: "missing" },
    course.endsOn
      ? { label: "Last day", shown: human(course.endsOn), level: dateIssue ? "warn" : "ok", ...(dateIssue ? { note: dateIssue } : {}) }
      : { label: "Last day", shown: null, level: "missing" },
    row("When it meets", course.meetingPattern),
    { label: "Length", shown: `${course.weeks} weeks`, level: course.weeks > 0 ? "ok" : "warn", ...(course.weeks > 0 ? {} : { note: "The length is zero." }) },
    { label: "Credits", shown: `${course.credits} credits`, level: course.credits > 0 ? "ok" : "warn", ...(course.credits > 0 ? {} : { note: "The credits are zero." }) },
    row("Who it is for", course.audience),
    row("Faculty of record", course.facultyOfRecord),
  ];

  const regHost = rootDomain(hostOf(course.registrationUrl));
  const registration: ReviewRow[] = [
    course.registrationOpensOn
      ? { label: "Registration opens", shown: human(course.registrationOpensOn), level: "ok" }
      : { label: "Registration opens", shown: null, level: "missing" },
    row("Registration link", course.registrationUrl, {
      check: (v) => {
        if (!/^https:\/\//i.test(v)) return "The link is not https.";
        if (siteRoot && regHost && regHost !== siteRoot) return `The link goes to ${regHost}, not ${siteRoot}. Check it is the school's own page.`;
        return null;
      },
    }),
  ];

  const priceWarn = pricing.scholarship >= pricing.net + pricing.scholarship
    ? "The scholarship is not smaller than the full price."
    : pricing.net <= 0 ? "What the student pays is zero or less." : null;

  const money: ReviewRow[] = [
    {
      label: "What the student pays",
      shown: `$${pricing.net.toLocaleString("en-US")} after a $${pricing.scholarship.toLocaleString("en-US")} scholarship`,
      level: priceWarn ? "warn" : "ok",
      ...(priceWarn ? { note: priceWarn } : {}),
    },
  ];

  const emailHost = rootDomain(contact.email?.split("@")[1] ?? null);
  const whoToAsk: ReviewRow[] = [
    row("Contact name", contact.name),
    row("Contact email", contact.email, {
      check: (v) => {
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return "That is not an email address.";
        if (siteRoot && emailHost && emailHost !== siteRoot) return `That address is at ${emailHost}, not ${siteRoot}.`;
        return null;
      },
    }),
  ];

  return [
    { title: "The school", rows: identity },
    { title: "The course", rows: theCourse },
    { title: "Registering", rows: registration },
    { title: "Cost", rows: money },
    { title: "Who to ask", rows: whoToAsk },
  ];
}

export function reviewCounts(groups: ReviewGroup[]): { missing: number; warn: number; ok: number } {
  const all = groups.flatMap((g) => g.rows);
  return {
    missing: all.filter((r) => r.level === "missing").length,
    warn: all.filter((r) => r.level === "warn").length,
    ok: all.filter((r) => r.level === "ok").length,
  };
}
