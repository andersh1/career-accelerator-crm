/**
 * A university partner: the one record everything for that school is built from.
 *
 * THIS FILE IS BYTE-IDENTICAL IN TWO REPOS, the CRM (which writes the record)
 * and the LMS (which renders the page). They are two deployments sharing one
 * database with no package between them. Change it in one, copy it to the
 * other in the same sitting; `node scripts/check-school-mirror.mjs` in the CRM
 * fails if they differ.
 *
 * Every sentence that states a fact about the course is written HERE, once, so
 * the landing page, the emails and the checklist can never disagree.
 *
 * DRAFT AND LIVE. The top level of the record is the DRAFT: what is being
 * edited. `live` is the copy a person approved, and it is the only thing the
 * public page reads. Editing a published school therefore changes nothing in
 * public until someone publishes the change.
 */

export interface SchoolBrand {
  website?: string;
  /** What the school calls itself on its own site. Checked against what we typed. */
  officialName?: string | null;
  palette?: string[];
  headingFont?: string | null;
  bodyFont?: string | null;
  photos?: string[];
  style?: { buttonColor?: string | null; radius?: string | null; uppercaseHeadings?: boolean };
  pulledAt?: number;
}

export interface SchoolCourse {
  courseNumber: string | null;
  termLabel: string;
  weeks: number;
  credits: number;
  audience: string;
  /** ISO dates, "2027-05-24". */
  startsOn: string | null;
  endsOn: string | null;
  /** "Tuesdays, 6:30 to 8 PM ET" */
  meetingPattern: string | null;
  registrationOpensOn: string | null;
  registrationUrl: string | null;
  /** The person at the school who signed the course off. Not the instructor. */
  facultyOfRecord: string | null;
}

/** An info session as planned: Eastern wall-clock time, "2027-03-10T18:00". */
export interface PlannedSession {
  at: string;
  minutes: number;
}

/** Who ticked a checklist section, and a fingerprint of what they were looking at. */
export interface SectionCheck {
  print: string;
  by: string;
  at: string;
}

export interface SchoolFacts {
  slug: string;
  name: string;
  shortName: string;
  collegeName: string | null;
  logo: string | null;
  logoHasName: boolean;
  /** The colour the page leads with. A person picks it; it is never assumed. */
  color: string | null;
  /** A second brand colour, used only as an accent. */
  accent: string | null;
  /** The hero photo. A path on our own site or a link to theirs. */
  photo: string | null;
  brand: SchoolBrand;
  course: SchoolCourse;
  pricing: { net: number; scholarship: number };
  contact: { name: string | null; email: string | null };
  /** "Can I take it alongside a summer job or internship?" */
  jobAnswer: string | null;
  /** Postal address. Bulk email legally has to carry one. */
  address: string | null;
  sessions: PlannedSession[];
  meetingUrl: string | null;
}

export interface School extends SchoolFacts {
  checks: Record<string, SectionCheck>;
  live: SchoolFacts | null;
  /** Who pressed launch last, and that they said Dan had approved it. */
  launch: { by: string; at: string } | null;
  /** The class in Cohorts this course is taught in, once someone has set it up. */
  classId: string | null;
}

export const SLUG_OK = /^[a-z0-9][a-z0-9-]{1,39}$/;
export const TIMEZONE = "America/New_York";
/** Where the public page is. The same app answers on lms.vantagecareer.co. */
export const PUBLIC_SITE = "https://www.vantagecareer.co";
export const publicUrl = (slug: string) => `${PUBLIC_SITE}/${slug}`;

/** The same for every partner until one tells us otherwise. From the wireframe. */
export const COURSE_DEFAULTS = {
  weeks: 14, credits: 3, audience: "Sophomores through seniors", net: 1869, scholarship: 600, sessionMinutes: 45,
} as const;

/* ------------------------------------------------------------------ */
/* Reading the JSON column                                             */
/* ------------------------------------------------------------------ */

const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const obj = (v: unknown): Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

function parseFacts(value: unknown): SchoolFacts | null {
  const s = obj(value);
  const slug = text(s.slug), name = text(s.name);
  if (!slug || !SLUG_OK.test(slug) || !name) return null;
  const c = obj(s.course), p = obj(s.pricing), who = obj(s.contact), b = obj(s.brand) as SchoolBrand;
  return {
    slug,
    name,
    shortName: text(s.shortName) ?? name,
    collegeName: text(s.collegeName),
    logo: text(s.logo),
    logoHasName: s.logoHasName !== false,
    color: text(s.color),
    accent: text(s.accent),
    // Records made before `photo` existed kept the chosen one first in the list.
    photo: "photo" in s ? text(s.photo) : b.photos?.[0] ?? null,
    brand: b,
    course: {
      courseNumber: text(c.courseNumber),
      termLabel: text(c.termLabel) ?? "",
      weeks: num(c.weeks, COURSE_DEFAULTS.weeks),
      credits: num(c.credits, COURSE_DEFAULTS.credits),
      audience: text(c.audience) ?? COURSE_DEFAULTS.audience,
      startsOn: text(c.startsOn),
      endsOn: text(c.endsOn),
      meetingPattern: text(c.meetingPattern),
      registrationOpensOn: text(c.registrationOpensOn),
      registrationUrl: text(c.registrationUrl),
      facultyOfRecord: text(c.facultyOfRecord),
    },
    pricing: { net: num(p.net, COURSE_DEFAULTS.net), scholarship: num(p.scholarship, COURSE_DEFAULTS.scholarship) },
    contact: { name: text(who.name), email: text(who.email) },
    jobAnswer: text(s.jobAnswer),
    address: text(s.address),
    sessions: (Array.isArray(s.sessions) ? s.sessions : [])
      .map((x) => ({ at: text(obj(x).at) ?? "", minutes: num(obj(x).minutes, COURSE_DEFAULTS.sessionMinutes) }))
      .filter((x) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(x.at))
      .sort((a, z) => a.at.localeCompare(z.at)),
    meetingUrl: text(s.meetingUrl),
  };
}

/**
 * The column is plain JSON, so it is input like any other. Returns null for a
 * record with no usable name or address; fills in everything else, so a record
 * written by an older version of the CRM still opens.
 */
export function parseSchool(value: unknown): School | null {
  const facts = parseFacts(value);
  if (!facts) return null;
  const raw = obj(value);
  const l = obj(raw.launch);
  return {
    ...facts,
    checks: obj(raw.checks) as unknown as Record<string, SectionCheck>,
    live: parseFacts(raw.live),
    launch: text(l.by) && text(l.at) ? { by: l.by as string, at: l.at as string } : null,
    classId: text(raw.classId),
  };
}

/** The facts alone, without the bookkeeping. This is what gets copied to `live`. */
export function factsOf(school: SchoolFacts): SchoolFacts {
  return parseFacts(school) as SchoolFacts;
}

/* ------------------------------------------------------------------ */
/* Sentences                                                           */
/* ------------------------------------------------------------------ */

const day = (iso: string, withYear = false): string =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "long", day: "numeric", timeZone: "UTC", ...(withYear ? { year: "numeric" as const } : {}),
  });

export const longDay = (iso: string) => day(iso, true);
const money = (n: number) => `$${n.toLocaleString("en-US")}`;

/** "summer", for "when summer registration opens". Empty when the term has no season. */
export const season = (s: SchoolFacts): string =>
  /^(spring|summer|fall|autumn|winter)\b/i.exec(s.course.termLabel)?.[1].toLowerCase() ?? "";

export const registrationPhrase = (s: SchoolFacts) => `${season(s)} registration`.trim();

export const termDates = (s: SchoolFacts): string | null =>
  s.course.startsOn && s.course.endsOn ? `${day(s.course.startsOn)} to ${day(s.course.endsOn)}` : null;

export const registrationOpens = (s: SchoolFacts): string | null =>
  s.course.registrationOpensOn ? day(s.course.registrationOpensOn) : null;

export const priceLine = (s: SchoolFacts): string =>
  s.pricing.scholarship > 0 ? `${money(s.pricing.net)} after a ${money(s.pricing.scholarship)} scholarship` : money(s.pricing.net);

/** Who the course is hosted by: the college within the university, or the university. */
export const host = (s: SchoolFacts): string => s.collegeName ?? s.name;

/** David's question, which only says "summer" when the course is in the summer. */
export const jobQuestion = (s: SchoolFacts): string =>
  `Can I take it alongside a ${season(s) === "summer" ? "summer " : ""}job or internship?`;

/** The proposed answer, offered in the CRM for someone to accept or rewrite. */
export const suggestedJobAnswer = (s: SchoolFacts): string =>
  s.course.meetingPattern
    ? `Yes. It meets live online, ${s.course.meetingPattern}, so you can take it from wherever you are working.`
    : "Yes. It meets live online, so you can take it from wherever you are working.";

/** "March 10" from an Eastern wall-clock string. No timezone maths, so it cannot slip a day. */
export const sessionDay = (at: string): string => day(at.slice(0, 10));

/** "Wednesday, March 10 at 6 PM ET" */
export function sessionLabel(at: string): string {
  const d = new Date(`${at}:00Z`);
  const date = d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).replace(":00", "");
  return `${date} at ${time} ET`;
}

export const listOf = (items: string[]): string =>
  new Intl.ListFormat("en-US", { style: "long", type: "conjunction" }).format(items);

/* ------------------------------------------------------------------ */
/* Colour and type                                                     */
/* ------------------------------------------------------------------ */

export const VANTAGE_GREEN = "#086c64";
const HEX = /^#[0-9a-f]{6}$/i;
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (c: number[]) => "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
export const mix = (a: string, b: string, t: number): string => {
  const [x, y] = [rgb(a), rgb(b)];
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
};
const luminance = (h: string) => {
  const [r, g, b] = rgb(h).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

export interface Palette {
  /** Buttons and big numbers. Always readable with white on it. */
  brand: string;
  /** The closing band. */
  deep: string;
  /** Section backgrounds. */
  wash: string;
  /** Rules and small shapes, never text on white. */
  accent: string;
  /** The accent, or white if the accent cannot be read on the dark band. */
  accentOnDeep: string;
}

/**
 * The page's colours from the school's. The lead colour is darkened until white
 * text on it passes WCAG AA, so a school with a bright yellow brand still gets
 * a button people can read.
 */
export function paletteOf(s: SchoolFacts): Palette {
  let brand = s.color && HEX.test(s.color) ? s.color.toLowerCase() : VANTAGE_GREEN;
  for (let i = 0; i < 24 && contrast(brand, "#ffffff") < 4.5; i++) brand = mix(brand, "#000000", 0.08);
  const accent = s.accent && HEX.test(s.accent) ? s.accent.toLowerCase() : brand;
  const deep = contrast(brand, "#ffffff") > 10 ? brand : mix(brand, "#000000", 0.3);
  return {
    brand, deep, wash: mix(brand, "#ffffff", 0.95), accent,
    accentOnDeep: contrast(accent, deep) >= 3 ? accent : "#ffffff",
  };
}

/** A colour that can sit beside the lead as an accent: saturated, and clearly different. */
export function suggestAccent(palette: string[] = [], lead: string | null): string | null {
  return palette.find((c) => {
    if (!HEX.test(c) || c.toLowerCase() === lead?.toLowerCase()) return false;
    const [r, g, b] = rgb(c);
    return Math.max(r, g, b) - Math.min(r, g, b) > 80 && (!lead || contrast(c, lead) > 3);
  }) ?? null;
}

/**
 * Schools mostly use licensed typefaces we may not serve. Each maps to the
 * closest free one; the school's own comes first, so a device that has it
 * (Avenir ships on every Mac and iPhone) shows the real thing.
 */
const FACES: [RegExp, string, string][] = [
  [/avenir/i, '"Avenir Next", Avenir', "Nunito Sans"],
  [/gotham|montserrat/i, "Gotham", "Montserrat"],
  [/proxima|metropolis/i, '"Proxima Nova"', "Figtree"],
  [/helvetica|arial|univers|neue haas/i, '"Helvetica Neue"', "Inter"],
  [/futura|century gothic/i, "Futura", "Jost"],
  [/garamond/i, '"Adobe Garamond Pro"', "EB Garamond"],
  [/georgia|times|serif|minion|caslon|tiempos|mercury/i, "Georgia", "Source Serif 4"],
  [/trade gothic|franklin|knockout|league gothic/i, '"Trade Gothic"', "Libre Franklin"],
  [/open ?sans/i, '"Open Sans"', "Open Sans"],
  [/roboto/i, "Roboto", "Roboto"],
  [/lato/i, "Lato", "Lato"],
];

export interface Type { stack: string; google: string; italicHeads: boolean }

export function typeOf(s: SchoolFacts): Type {
  const head = s.brand.headingFont ?? s.brand.bodyFont ?? "";
  const [, own, free] = FACES.find(([rx]) => rx.test(head)) ?? [/./, "", "Inter"];
  return {
    stack: `${own ? `${own}, ` : ""}"${free}", system-ui, sans-serif`,
    google: `https://fonts.googleapis.com/css2?family=${free.replace(/ /g, "+")}:ital,wght@${free === "Lato" ? "0,400;0,700;0,900;1,900" : "0,400..800;1,400..800"}&display=swap`,
    italicHeads: /oblique|italic/i.test(head),
  };
}

/** The school's own corner radius, kept within sensible bounds. */
export function radiusOf(s: SchoolFacts): number {
  const m = /^([\d.]+)(px|rem|em)?/.exec(s.brand.style?.radius ?? "");
  if (!m) return 6;
  return Math.min(28, Math.max(0, Number(m[1]) * (m[2] === "rem" || m[2] === "em" ? 16 : 1)));
}

/** The terms someone could plausibly be setting up: the next five from today. */
export function comingTerms(now = new Date()): string[] {
  const y = now.getFullYear();
  return [0, 1, 2]
    .flatMap((d) => [{ t: `Spring ${y + d}`, at: new Date(y + d, 0, 10) }, { t: `Summer ${y + d}`, at: new Date(y + d, 4, 20) }, { t: `Fall ${y + d}`, at: new Date(y + d, 7, 25) }])
    .filter((x) => x.at > now).slice(0, 5).map((x) => x.t);
}

/** Sorts terms in the order they happen. "Summer 2027" comes after "Spring 2027". */
const termOrder = (t: string): number => {
  const m = /^(Winter|Spring|Summer|Fall) (20\d\d)$/i.exec(t.trim());
  return m ? Number(m[2]) * 10 + ["winter", "spring", "summer", "fall"].indexOf(m[1].toLowerCase()) : 0;
};
export const termsAfter = (current: string): string[] => comingTerms().filter((t) => termOrder(t) > termOrder(current));

/** "University of New Haven" gives "newhaven". */
export function slugify(name: string): string {
  return name.toLowerCase()
    .replace(/\b(the|university|college|of|at|school|institute)\b/g, "")
    .replace(/[^a-z0-9]+/g, "").slice(0, 40);
}

/** "University of New Haven" gives "New Haven"; "Wake Forest University" gives "Wake Forest". */
export const shorten = (name: string): string =>
  name.replace(/^(the\s+)?(university|college) (of|at)\s+/i, "").replace(/\s+(university|college)$/i, "").trim() || name;

/* ------------------------------------------------------------------ */
/* The school's look inside the LMS                                    */
/* ------------------------------------------------------------------ */

/**
 * What ONE class's students see. A copy, taken when someone switches it on, and
 * keyed to that class: editing the school's page later, or starting its next
 * term, changes nothing for students already in a class.
 *
 * Stored in AppSetting under classLookKey(cohortId). It carries its own
 * cohortId as well, and parseClassLook refuses a record whose id is not the
 * class being asked about, so a mis-keyed row shows Vantage, never a stranger's
 * colors.
 */
export interface ClassLook {
  cohortId: string;
  on: boolean;
  slug: string;
  name: string;
  logo: string | null;
  color: string;
  accent: string | null;
  by: string;
  at: string;
}

export const classLookKey = (cohortId: string) => `class_look:${cohortId}`;

export function parseClassLook(value: string | null | undefined, cohortId: string): ClassLook | null {
  let raw: Record<string, unknown>;
  try { raw = obj(JSON.parse(value ?? "null")); } catch { return null; }
  const color = text(raw.color), accent = text(raw.accent), logo = text(raw.logo), name = text(raw.name);
  if (raw.cohortId !== cohortId || !name || !color || !HEX.test(color)) return null;
  return {
    cohortId, on: raw.on === true, slug: text(raw.slug) ?? "", name, color,
    accent: accent && HEX.test(accent) ? accent : null,
    logo: logo && /^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(logo) ? logo : null,
    by: text(raw.by) ?? "", at: text(raw.at) ?? "",
  };
}

export const lookOf = (s: SchoolFacts, cohortId: string, on: boolean, by: string): ClassLook => ({
  cohortId, on, slug: s.slug, name: s.shortName, logo: s.logo, color: s.color ?? VANTAGE_GREEN, accent: s.accent, by, at: new Date().toISOString(),
});

const channels = (h: string) => rgb(h).join(" ");

/**
 * The eleven steps the LMS is drawn in, from one school color. Step 600 carries
 * white text everywhere in the app, so it is the color already darkened to pass
 * WCAG AA. Every value comes out of a checked hex, so nothing a person typed
 * can reach the stylesheet.
 */
export function lookVars(look: Pick<ClassLook, "color" | "accent">): Record<string, string> {
  const base = paletteOf({ color: look.color, accent: look.accent } as SchoolFacts).brand;
  const w = (t: number) => channels(mix(base, "#ffffff", t)), k = (t: number) => channels(mix(base, "#000000", t));
  const deep = mix(base, "#000000", 0.42);
  // Highlights on the dark menu: their accent if it reads there, else white.
  const glow = look.accent && contrast(look.accent, base) >= 3 && contrast(look.accent, deep) >= 3 ? look.accent : "#ffffff";
  return {
    "--vc-50": w(0.93), "--vc-100": w(0.84), "--vc-200": w(0.7), "--vc-300": w(0.52), "--vc-400": w(0.34), "--vc-500": w(0.14),
    "--vc-600": channels(base), "--vc-700": k(0.2), "--vc-800": channels(deep), "--vc-900": k(0.6), "--vc-950": k(0.78),
    "--vc-glow": channels(base), "--vc-mint": channels(glow),
    "--vc-tint": mix(base, "#ffffff", 0.95), "--vc-line": mix(base, "#ffffff", 0.82), "--vc-deep": mix(base, "#000000", 0.2), "--vc-lift": mix(base, "#ffffff", 0.14),
    "--vc-side": channels(glow), "--vc-cta": channels(glow), "--vc-cta-ink": channels(contrast("#ffffff", glow) >= 4.5 ? "#ffffff" : deep),
  };
}
