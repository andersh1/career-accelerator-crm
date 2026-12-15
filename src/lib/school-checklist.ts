import {
  contrast, longDay, priceLine, sessionLabel, shorten, suggestAccent, suggestedJobAnswer, type School, type SchoolFacts,
} from "@/lib/school";

/**
 * Everything that has to be right before a partner page goes live.
 *
 * Two different failures, handled two different ways:
 *
 *   MISSING OR BROKEN   A machine can tell. These block launch.
 *   PRESENT BUT WRONG   Only a person can tell. The first school went in as
 *                       "Unviersity of New haven" and every field was "filled".
 *                       So each section is ticked by a human who read it, and
 *                       the tick is tied to the exact values they saw: change
 *                       one and the tick comes off.
 *
 * In between are NOTES: things that look odd and usually come with a one-click
 * fix. They never block, because a rule that is wrong sometimes and blocks
 * always teaches people to work around it.
 */

export type Patch = { [K in keyof SchoolFacts]?: SchoolFacts[K] extends object | null ? Partial<SchoolFacts[K]> | null : SchoolFacts[K] };
export type Level = "missing" | "error" | "note" | "ok";

export interface Item {
  id: string;
  label: string;
  /** The value in words, as a person would read it. Null when missing. */
  shown: string | null;
  level: Level;
  say?: string;
  fix?: { label: string; patch: Patch };
  /** Who has the answer. Drives the message we send the school. */
  owner: "school" | "us";
  /** How to ask the school for it. */
  ask?: string;
  /** What being empty stops. */
  needed: "launch" | "emails" | "optional";
}

export interface Section { id: string; title: string; items: Item[]; print: string; checked: School["checks"][string] | null }

const domain = (v: string | null | undefined): string | null => {
  if (!v) return null;
  try {
    const h = v.includes("@") ? v.split("@")[1] : new URL(v).hostname;
    return h.toLowerCase().split(".").slice(-2).join(".");
  } catch { return null; }
};

/** Main photos are always ours, served from the LMS. */
export const OUR_PHOTOS = "/partner/photos/";

const SMALL = new Set(["of", "the", "at", "for", "and", "in", "on", "de"]);
const titled = (v: string) => v.trim().split(/\s+/).map((w, i) => (i > 0 && SMALL.has(w) ? w : w[0].toUpperCase() + w.slice(1))).join(" ");

type Found = { level: "error" | "note"; say: string; fix?: Item["fix"] } | null;
const spacing = (v: string): Found => (/\s{2,}/.test(v) ? { level: "note", say: "There are two spaces in a row." } : null);

function item(base: Omit<Item, "level" | "shown"> & { shown: string | null }, found: Found = null): Item {
  if (base.shown === null) return { ...base, level: base.needed === "optional" ? "ok" : "missing" };
  return found ? { ...base, ...found } : { ...base, level: "ok" };
}

/** "today" in Eastern time, as an ISO date and as a wall clock. */
export function easternNow(now = new Date()): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
}

export function checklist(s: School, now = new Date()): Section[] {
  const c = s.course;
  const clock = easternNow(now), today = clock.slice(0, 10);
  const site = domain(s.brand.website);
  const official = s.brand.officialName ?? null;

  const nameFound = ((): Found => {
    if (official && official !== s.name) {
      return { level: "note", say: `Their website says "${official}".`, fix: { label: "Use theirs", patch: { name: official, shortName: shorten(official) } } };
    }
    const t = titled(s.name);
    return t !== s.name ? { level: "note", say: "A word is missing its capital.", fix: { label: `Change to ${t}`, patch: { name: t } } } : spacing(s.name);
  })();

  const shortFound = ((): Found => {
    // Fixing the full name fixes this one too, so do not offer to polish a typo.
    if (nameFound?.fix) return null;
    const want = shorten(s.name);
    if (s.shortName === s.name && want !== s.name) return { level: "note", say: "The page reads better with the short version.", fix: { label: `Use ${want}`, patch: { shortName: want } } };
    const t = titled(s.shortName);
    return t !== s.shortName ? { level: "note", say: "A word is missing its capital.", fix: { label: `Change to ${t}`, patch: { shortName: t } } } : spacing(s.shortName);
  })();

  const second = s.accent ? null : suggestAccent(s.brand.palette, s.color);
  const school: Item[] = [
    item({ id: "name", label: "Full name", shown: s.name, owner: "us", needed: "launch" }, nameFound),
    item({ id: "shortName", label: "Short name", shown: s.shortName, owner: "us", needed: "launch" }, shortFound),
    item({ id: "collegeName", label: "College or department", shown: s.collegeName, owner: "school", needed: "optional" }, s.collegeName ? spacing(s.collegeName) : null),
    item({ id: "logo", label: "Logo", shown: s.logo ? "Chosen" : null, owner: "school", ask: "Your logo, as a PNG or SVG", needed: "launch" }),
    item({ id: "color", label: "Brand colors", shown: s.color, owner: "us", needed: "launch" },
      s.color && contrast(s.color, "#ffffff") < 4.5 ? { level: "note", say: "White text is hard to read on this, so buttons use a darker shade." }
        : second ? { level: "note", say: "Their site uses a second color. It makes the page look more like theirs.", fix: { label: `Add ${second}`, patch: { accent: second } } } : null),
    item({ id: "photo", label: "Main photo", shown: s.photo ? "Chosen" : null, owner: "us", needed: "launch" },
      s.photo && !s.photo.startsWith(OUR_PHOTOS) ? { level: "error", say: "We use our own photos on school pages.", fix: { label: "Use students at a table", patch: { photo: `${OUR_PHOTOS}students-table.jpg` } } } : null),
  ];

  const weeksApart = c.startsOn && c.endsOn ? Math.round((Date.parse(c.endsOn) - Date.parse(c.startsOn)) / 604_800_000) : null;
  const course: Item[] = [
    item({ id: "courseNumber", label: "Course number", shown: c.courseNumber, owner: "school", ask: "The course number students will register for", needed: "launch" }),
    item({ id: "termLabel", label: "Term", shown: c.termLabel || null, owner: "us", needed: "launch" },
      c.termLabel && titled(c.termLabel) !== c.termLabel ? { level: "note", say: "The season needs a capital.", fix: { label: `Change to ${titled(c.termLabel)}`, patch: { course: { termLabel: titled(c.termLabel) } } } }
        : c.termLabel && !/\b20\d\d\b/.test(c.termLabel) ? { level: "error", say: "Add the year." } : null),
    item({ id: "termDates", label: "First and last day", shown: c.startsOn && c.endsOn ? `${longDay(c.startsOn)} to ${longDay(c.endsOn)}` : null, owner: "school", ask: "The first and last day of class", needed: "launch" },
      weeksApart === null ? null
        : weeksApart <= 0 ? { level: "error", say: "The last day is not after the first day." }
        : c.startsOn! < today ? { level: "error", say: "The first day has already passed." }
        : Math.abs(weeksApart - c.weeks) > 1 ? { level: "note", say: `Those dates are ${weeksApart} weeks apart, and the page says ${c.weeks}.`, fix: { label: `Change to ${weeksApart} weeks`, patch: { course: { weeks: weeksApart } } } }
        : null),
    item({ id: "meetingPattern", label: "Days and times", shown: c.meetingPattern, owner: "school", ask: "The days and times it meets, with the time zone", needed: "launch" },
      c.meetingPattern && !/\b(ET|CT|MT|PT|E[SD]T|C[SD]T|M[SD]T|P[SD]T)\b/.test(c.meetingPattern) ? { level: "note", say: "Add the time zone. Students will be joining from home." } : null),
    item({ id: "facultyOfRecord", label: "Faculty of record", shown: c.facultyOfRecord, owner: "school", ask: "The faculty member of record, named as they would like to appear", needed: "launch" }),
    item({ id: "credits", label: "Length and credits", shown: `${c.weeks} weeks, ${c.credits} credits`, owner: "us", needed: "launch" }, c.weeks > 0 && c.credits > 0 ? null : { level: "error", say: "Both need to be more than zero." }),
    item({ id: "audience", label: "Who can take it", shown: c.audience, owner: "us", needed: "launch" }),
    item({ id: "price", label: "What students pay", shown: priceLine(s), owner: "us", needed: "launch" },
      s.pricing.net <= 0 ? { level: "error", say: "The price is zero." } : s.pricing.scholarship >= s.pricing.net ? { level: "note", say: "The scholarship is bigger than what students pay. Is that right?" } : null),
  ];

  const link = c.registrationUrl;
  const register: Item[] = [
    item({ id: "registrationOpensOn", label: "Registration opens", shown: c.registrationOpensOn ? longDay(c.registrationOpensOn) : null, owner: "school", ask: "The date registration opens", needed: "launch" },
      c.registrationOpensOn && c.startsOn && c.registrationOpensOn >= c.startsOn ? { level: "error", say: "Registration opens after the course starts." } : null),
    item({ id: "registrationUrl", label: "Registration link", shown: link, owner: "school", ask: "The web page where students register", needed: "launch" },
      !link ? null : !/^https:\/\/[^\s.]+\.[^\s]+$/i.test(link) ? { level: "error", say: "Paste the full link, starting with https://" }
        : site && domain(link) !== site ? { level: "note", say: `This goes to ${domain(link)}, not ${site}. Check it is theirs.` } : null),
  ];

  const past = s.sessions.filter((x) => x.at <= clock);
  const sessions: Item[] = [
    item({ id: "sessions", label: "Dates and times, Eastern", shown: s.sessions.length ? s.sessions.map((x) => sessionLabel(x.at)).join("; ") : null, owner: "us", needed: "launch" },
      past.length && !s.live ? { level: "error", say: `${sessionLabel(past[0].at)} has already passed.` }
        : c.startsOn && s.sessions.some((x) => x.at.slice(0, 10) >= c.startsOn!) ? { level: "note", say: "One of these is after the course starts." } : null),
    item({ id: "meetingUrl", label: "Zoom link", shown: s.meetingUrl, owner: "us", needed: "launch" },
      s.meetingUrl && !/^https:\/\/[^\s.]+\.[^\s]+$/i.test(s.meetingUrl) ? { level: "error", say: "Paste the full link, starting with https://" } : null),
  ];

  const mail = s.contact.email;
  const people: Item[] = [
    item({ id: "contactName", label: "Who students ask", shown: s.contact.name, owner: "school", ask: "The name and email of the person students should ask", needed: "launch" }),
    item({ id: "contactEmail", label: "Their email", shown: mail, owner: "school", needed: "launch" },
      !mail ? null : !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail) ? { level: "error", say: "That is not a complete email address." }
        : site && domain(mail) !== site ? { level: "note", say: `That address is at ${domain(mail)}, not ${site}.` } : null),
    item({ id: "jobAnswer", label: "Can I take it alongside a summer job or internship?", shown: s.jobAnswer, owner: "us", needed: "launch",
      ...(s.jobAnswer ? {} : { say: suggestedJobAnswer(s), fix: { label: "Use this answer", patch: { jobAnswer: suggestedJobAnswer(s) } } }) }),
    item({ id: "address", label: "Mailing address, for the emails", shown: s.address, owner: "school", ask: "The mailing address for the footer of the emails", needed: "emails" }),
  ];

  return [
    { id: "school", title: "The school", items: school },
    { id: "course", title: "The course", items: course },
    { id: "register", title: "Registering", items: register },
    { id: "sessions", title: "Info sessions", items: sessions },
    { id: "people", title: "Questions and contact", items: people },
  ].map((sec) => {
    const print = fingerprint(sec.id, s);
    const tick = s.checks[sec.id];
    return { ...sec, print, checked: tick && tick.print === print ? tick : null };
  });
}

/** A short fingerprint of exactly what a section says, so a tick can be tied to it. */
export function fingerprint(section: string, s: SchoolFacts): string {
  const c = s.course;
  const values: Record<string, unknown[]> = {
    school: [s.name, s.shortName, s.collegeName, s.logo, s.color, s.accent, s.photo],
    course: [c.courseNumber, c.termLabel, c.startsOn, c.endsOn, c.meetingPattern, c.facultyOfRecord, c.weeks, c.credits, c.audience, s.pricing.net, s.pricing.scholarship],
    register: [c.registrationOpensOn, c.registrationUrl],
    sessions: [s.sessions.map((x) => [x.at, x.minutes]), s.meetingUrl],
    people: [s.contact.name, s.contact.email, s.jobAnswer, s.address],
  };
  const text = JSON.stringify(values[section] ?? null);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

const stops = (i: Item) => (i.level === "missing" && i.needed === "launch") || i.level === "error";

export interface Standing { done: number; total: number; blockers: string[]; unchecked: string[]; ready: boolean }

export function standing(sections: Section[]): Standing {
  const items = sections.flatMap((x) => x.items).filter((i) => i.needed !== "optional");
  const blockers = items.filter(stops).map((i) => (i.level === "error" ? `${i.label}: ${i.say}` : i.label));
  const unchecked = sections.filter((x) => !x.checked).map((x) => x.title);
  return { done: items.filter((i) => i.level === "ok" || i.level === "note").length, total: items.length, blockers, unchecked, ready: !blockers.length && !unchecked.length };
}

export const canTick = (sec: Section) => !sec.items.some(stops);

/** The note to send the school, listing only what they have to give us. */
export function askMessage(s: School, sections: Section[]): string | null {
  const asks = [...new Set(sections.flatMap((x) => x.items).filter((i) => i.owner === "school" && i.level === "missing" && i.ask).map((i) => i.ask!))];
  if (!asks.length) return null;
  return [
    `Hi${s.contact.name ? ` ${s.contact.name.split(" ")[0]}` : ""},`, "",
    `We are building the ${s.course.termLabel} course page for ${s.shortName}. To finish it, could you send us:`, "",
    ...asks.map((a, i) => `${i + 1}. ${a}`), "",
    "Once we have these we will send you the finished page to look over before anything goes live.", "", "Thank you,",
  ].join("\n");
}

/** What is different between the draft and what the public sees. */
export function changes(s: School): { label: string; from: string; to: string }[] {
  if (!s.live) return [];
  const say = (f: SchoolFacts) => new Map(checklist({ ...f, checks: {}, live: null, launch: null }).flatMap((x) => x.items).map((i) => [i.id, { label: i.label, v: i.shown ?? "Empty" }]));
  const now = say(s), was = say(s.live);
  const out = [...now].filter(([id, n]) => n.v !== was.get(id)?.v).map(([id, n]) => ({ label: n.label, from: was.get(id)?.v ?? "Empty", to: n.v }));
  // Pictures and colours all read "Chosen", so compare those by value.
  for (const [label, a, b] of [["Logo", s.live.logo, s.logo], ["Main photo", s.live.photo, s.photo], ["Accent color", s.live.accent, s.accent]] as const) {
    if (a !== b && !out.some((o) => o.label === label)) out.push({ label, from: "The old one", to: "A new one" });
  }
  return out;
}
