/**
 * A university partner's profile: the one record a partner page is built from.
 *
 * MIRRORED BY HAND with the LMS's src/lib/school.ts, the same way the two
 * prisma schemas are mirrored and for the same reason: these are two
 * deployments sharing one database, with no package between them. The CRM
 * WRITES this shape into SchoolProfile.profile; the LMS READS it to render
 * /<slug>. If you change the shape here, change it there in the same commit,
 * or the page will quietly render a field the CRM no longer sets.
 *
 * The division of labour that makes this safe: the database column is plain
 * JSON, so adding a field needs no migration. The cost is that nothing but
 * these two files enforces the shape, which is why `validateSchool()` below
 * exists and why the API route runs it before every write.
 */

/**
 * A school's visual identity. Mirrors `PartnerBrand` in the brand kit's email
 * builder, so one brand pull fills a school's emails and its landing page at
 * once.
 */
export interface SchoolBrand {
  website?: string;
  /** Brand colours, most important first. The first entry is the one the page leads with. */
  palette?: string[];
  headingFont?: string | null;
  bodyFont?: string | null;
  /** Full URLs on the school's own site. Linked, never copied, until we have written permission. */
  photos?: string[];
  style?: {
    buttonColor?: string | null;
    radius?: string | null;
    uppercaseHeadings?: boolean;
  };
  /** When the brand pull last ran, as epoch ms. Absent means it has never run. */
  pulledAt?: number;
}

export interface SchoolPricing {
  /** What the student pays after the scholarship, in whole dollars. */
  net: number;
  /** The scholarship applied, in whole dollars. Zero means the line is not shown. */
  scholarship: number;
}

/**
 * `facultyOfRecord` is the person at the school who signed the course off, not
 * the instructor who teaches it. The faculty of record is known at partnership
 * time, so the line can be published long before a teacher is hired.
 */
export interface SchoolCourse {
  courseNumber: string | null;
  termLabel: string;
  weeks: number;
  credits: number;
  audience: string;
  startsOn: string | null;
  endsOn: string | null;
  meetingPattern: string | null;
  registrationOpensOn: string | null;
  registrationUrl: string | null;
  facultyOfRecord: string | null;
}

export interface SchoolContact {
  name: string | null;
  email: string | null;
}

export interface School {
  slug: string;
  name: string;
  shortName: string;
  collegeName: string | null;
  logo: string | null;
  logoHasName: boolean;
  color: string | null;
  brand: SchoolBrand;
  course: SchoolCourse;
  pricing: SchoolPricing;
  contact: SchoolContact;
}

/** What the brand pull returns, narrowed to the parts a school record uses. */
export interface BrandPull {
  url: string;
  colors: { brand: { hex: string }[] };
  themeColor: string | null;
  headingFont: string | null;
  bodyFont: string | null;
  photos: { src: string }[];
  logos: { src: string; kind: string }[];
  style: { buttonColor: string | null; radius: string | null; uppercaseHeadings: boolean };
}

/** A URL path from a school's name: "University of New Haven" gives "newhaven". */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(the|university|college|of|at|school|institute)\b/g, "")
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 40);
}

/**
 * The defaults every partner course starts from. These come from David's
 * wireframe and are the same for every school until one tells us otherwise, so
 * they are defaults rather than fields someone retypes per school.
 */
export const COURSE_DEFAULTS = {
  weeks: 14,
  credits: 3,
  audience: "Sophomores through seniors",
  priceNet: 1869,
  priceScholarship: 600,
} as const;

/**
 * Build a school record from a name and a brand pull.
 *
 * Everything the pull cannot know stays null: those are the facts only the
 * school can give us, and a null is what makes them show up in
 * `missingForLaunch()` instead of being silently invented. In particular the
 * colour is NOT set from the pull's first swatch automatically. The pull
 * ranks colours by how a site uses them, which is a good guess and not a
 * confirmation, and an unconfirmed guess shipped on a co-branded page is the
 * kind of thing a university's marketing office notices first. The person
 * clicking the button picks it.
 */
export function schoolFromBrandPull(
  input: { name: string; shortName?: string; collegeName?: string | null; termLabel: string; slug?: string },
  pull: BrandPull | null,
): School {
  const palette = pull
    ? [...new Set([...(pull.themeColor ? [pull.themeColor] : []), ...pull.colors.brand.map((c) => c.hex)])]
    : undefined;
  return {
    slug: input.slug?.trim() || slugify(input.name),
    name: input.name.trim(),
    shortName: input.shortName?.trim() || input.name.replace(/^(the|university of|college of)\s+/i, "").trim(),
    collegeName: input.collegeName?.trim() || null,
    logo: null,
    logoHasName: true,
    color: null,
    brand: pull
      ? {
          website: pull.url,
          palette,
          headingFont: pull.headingFont,
          bodyFont: pull.bodyFont,
          photos: pull.photos.map((p) => p.src).slice(0, 12),
          style: pull.style,
          pulledAt: Date.now(),
        }
      : {},
    course: {
      courseNumber: null,
      termLabel: input.termLabel,
      weeks: COURSE_DEFAULTS.weeks,
      credits: COURSE_DEFAULTS.credits,
      audience: COURSE_DEFAULTS.audience,
      startsOn: null,
      endsOn: null,
      meetingPattern: null,
      registrationOpensOn: null,
      registrationUrl: null,
      facultyOfRecord: null,
    },
    pricing: { net: COURSE_DEFAULTS.priceNet, scholarship: COURSE_DEFAULTS.priceScholarship },
    contact: { name: null, email: null },
  };
}

const LAUNCH_REQUIREMENTS: {
  label: string;
  owner: "school" | "us";
  missing: (s: School) => boolean;
}[] = [
  { label: "Course number", owner: "school", missing: (s) => !s.course.courseNumber },
  { label: "Term start and end dates", owner: "school", missing: (s) => !s.course.startsOn || !s.course.endsOn },
  { label: "Meeting days and times", owner: "school", missing: (s) => !s.course.meetingPattern },
  { label: "Date registration opens", owner: "school", missing: (s) => !s.course.registrationOpensOn },
  { label: "Registration URL", owner: "school", missing: (s) => !s.course.registrationUrl },
  { label: "Faculty of record", owner: "school", missing: (s) => !s.course.facultyOfRecord },
  { label: "Contact name and email for questions", owner: "school", missing: (s) => !s.contact.name || !s.contact.email },
  { label: "Logo file", owner: "school", missing: (s) => !s.logo },
  { label: "Brand colour confirmed", owner: "us", missing: (s) => !s.color },
];

/**
 * The facts still missing before this school's page can go live. An empty
 * array means it is publishable.
 *
 * Nothing here checks the testimonial quotes or the project examples. Those
 * are claims about real people and are signed off by a human, never by a null
 * check.
 */
export function missingForLaunch(school: School): { label: string; owner: "school" | "us" }[] {
  return LAUNCH_REQUIREMENTS.filter((r) => r.missing(school)).map(({ label, owner }) => ({ label, owner }));
}

export const isLaunchReady = (school: School): boolean => missingForLaunch(school).length === 0;

const SLUG_OK = /^[a-z0-9][a-z0-9-]{1,39}$/;

/**
 * Check a School before it goes into the database.
 *
 * The column is plain JSON, so this function is the only thing standing
 * between a typo and a page that renders "undefined" at a partner university.
 * Returns the problems; an empty array means it is safe to store.
 */
export function validateSchool(value: unknown): string[] {
  const problems: string[] = [];
  if (typeof value !== "object" || value === null) return ["Not an object."];
  const s = value as Partial<School>;

  if (typeof s.slug !== "string" || !SLUG_OK.test(s.slug)) {
    problems.push("Slug must be 2 to 40 characters, lowercase letters, digits and hyphens, starting with a letter or digit.");
  }
  if (typeof s.name !== "string" || !s.name.trim()) problems.push("Name is required.");
  if (typeof s.shortName !== "string" || !s.shortName.trim()) problems.push("Short name is required.");
  if (typeof s.logoHasName !== "boolean") problems.push("logoHasName must be true or false.");
  if (s.color != null && !/^#[0-9a-f]{6}$/i.test(s.color)) problems.push("Colour must be a six-digit hex like #1c2b48.");

  const c = s.course;
  if (typeof c !== "object" || c === null) {
    problems.push("Course block is missing.");
  } else {
    if (typeof c.termLabel !== "string" || !c.termLabel.trim()) problems.push("Term label is required.");
    if (typeof c.weeks !== "number" || c.weeks <= 0) problems.push("Weeks must be a positive number.");
    if (typeof c.credits !== "number" || c.credits <= 0) problems.push("Credits must be a positive number.");
    for (const [field, iso] of [["startsOn", c.startsOn], ["endsOn", c.endsOn], ["registrationOpensOn", c.registrationOpensOn]] as const) {
      if (iso != null && !/^\d{4}-\d{2}-\d{2}$/.test(iso)) problems.push(`${field} must be an ISO date like 2027-05-24.`);
    }
    if (c.startsOn && c.endsOn && c.startsOn > c.endsOn) problems.push("The course ends before it starts.");
    if (c.registrationUrl != null && !/^https:\/\//i.test(c.registrationUrl)) problems.push("Registration URL must start with https://.");
  }

  const p = s.pricing;
  if (typeof p !== "object" || p === null) {
    problems.push("Pricing block is missing.");
  } else {
    if (typeof p.net !== "number" || p.net < 0) problems.push("Net price must be zero or more.");
    if (typeof p.scholarship !== "number" || p.scholarship < 0) problems.push("Scholarship must be zero or more.");
  }

  const contact = s.contact;
  if (typeof contact !== "object" || contact === null) {
    problems.push("Contact block is missing.");
  } else if (contact.email != null && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact.email)) {
    problems.push("Contact email does not look like an email address.");
  }

  return problems;
}
