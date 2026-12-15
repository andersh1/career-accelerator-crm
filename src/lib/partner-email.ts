import { INVITE_HTML, LETTER_HTML } from "@/lib/partner-email-html";
import { host, listOf, mix, paletteOf, priceLine, publicUrl, PUBLIC_SITE, registrationOpens, season, sessionDay, termDates, type SchoolFacts } from "@/lib/school";

/**
 * A partner's two emails, filled from the same record as their page.
 *
 *   invite   the designed course invite, in the school's colours
 *   letter   a plain note that reads like it came from a person on staff
 *
 * Every button goes to the school's page, tagged so sign-ups trace back to the
 * email. {{first_name}} and {{unsubscribe}} are left in: they are merge tags
 * for whatever the school sends with.
 */
export type EmailId = "invite" | "letter";
export const EMAILS: { id: EmailId; name: string; use: string }[] = [
  { id: "invite", name: "Course invite", use: "The designed email, for a school-wide or department send." },
  { id: "letter", name: "Personal note", use: "Plain text style, to come from a dean or an advisor." },
];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const gap = (label: string) => `<span style="background:#ffe9a8;color:#5c4300;font-weight:700;padding:1px 6px;border-radius:4px;">[${label}]</span>`;

export function subjectOf(id: EmailId, s: SchoolFacts): string {
  const when = season(s) ? `this ${season(s)}` : "this term";
  return id === "invite" ? "Launch your career the way a founder launches a business" : `A new ${s.course.credits}-credit course ${when}`;
}

export function renderEmail(id: EmailId, s: SchoolFacts, logo: string | null): { subject: string; html: string; missing: string[] } {
  const missing: string[] = [];
  const need = (value: string | null | undefined, label: string) => {
    if (value) return esc(value);
    missing.push(label);
    return gap(label.toUpperCase());
  };
  const p = paletteOf(s);
  const subject = subjectOf(id, s);
  const tokens: Record<string, string> = {
    SUBJECT: esc(subject),
    LOGO: logo ?? "",
    SITE: PUBLIC_SITE,
    PAGE: esc(`${publicUrl(s.slug)}?utm_source=school_email&utm_medium=email&utm_campaign=${s.slug}_${id}`),
    NAME: esc(s.name),
    HOST: esc(host(s)),
    THIS_TERM: season(s) ? `This ${season(s)}` : "This term",
    TERM_CAPS: esc(s.course.termLabel.toUpperCase()),
    WEEKS: String(s.course.weeks),
    CREDITS: String(s.course.credits),
    AUDIENCE: esc(s.course.audience),
    PRICE: esc(priceLine(s)),
    COURSE: need(s.course.courseNumber, "Course number"),
    OPENS: need(registrationOpens(s), "Registration date"),
    MEETS: need(s.course.meetingPattern, "Days and times"),
    DATES: need(termDates(s), "Term dates"),
    SESSIONS: need(s.sessions.length ? listOf(s.sessions.map((x) => sessionDay(x.at))) : null, "Info session dates"),
    CONTACT: need(s.contact.name, "Contact name"),
    EMAIL: need(s.contact.email, "Contact email"),
    ADDRESS: need(s.address, "Mailing address"),
  };
  const source = id === "invite" ? INVITE_HTML : LETTER_HTML;
  const used = new Set<string>();
  const html = source
    .replace(/%%([A-Z_]+)%%/g, (_, k: string) => { used.add(k); return tokens[k] ?? ""; })
    // Tribe's four tones of the lead colour, from a stand-in maroon to the school's own.
    .replace(/#7a1f2b/gi, p.brand)
    .replace(/#5c1720/gi, p.deep)
    .replace(/#efe4e6/gi, mix(p.brand, "#ffffff", 0.9))
    .replace(/#73373f/gi, mix(p.deep, "#ffffff", 0.14));
  const labels: Record<string, string> = { COURSE: "Course number", OPENS: "Registration date", MEETS: "Days and times", DATES: "Term dates", SESSIONS: "Info session dates", CONTACT: "Contact name", EMAIL: "Contact email", ADDRESS: "Mailing address" };
  return { subject, html, missing: missing.filter((m) => [...used].some((k) => labels[k] === m)) };
}
