/**
 * EVERY PLACE IN THE CRM, once: what it is called, what you do there, and the
 * other words people use for it.
 *
 * The menu and ⌘K both read this, so a page cannot be in one and missing from
 * the other. Dan, 12 Nov 2026: "I can't find where deals and organizations
 * live." They were on the menu; searching for them said "No leads found".
 */
import {
  Kanban, TrendingUp, CheckSquare, Mail, LifeBuoy, LayoutDashboard, Zap, UserRound, UsersRound, GraduationCap,
  BookOpen, Handshake, Trophy, Tag, Share2, Calendar, Sparkles, ListChecks, Building2, Layers, Rocket, Settings, CircleHelp, Send,
} from "lucide-react";

export interface Place {
  href: string; label: string; does: string; icon: React.ElementType;
  /** Menu group. Left out: reachable by search and links only. */
  group?: string;
  adminOnly?: boolean;
  /** Other words for it, for search. */
  words?: string;
  /** Also counts as "you are here" on these paths. */
  covers?: string[];
}

export const GROUPS = [
  { key: "",         label: "" },
  { key: "partners", label: "Schools and partners" },
  { key: "students", label: "Students" },
  { key: "sending",  label: "Course and email" },
  { key: "growth",   label: "Growth" },
  { key: "more",     label: "More" },
] as const;

export const PLACES: Place[] = [
  { group: "", href: "/home",  label: "Home",       does: "What needs you today", icon: LayoutDashboard, words: "dashboard brief today start" },
  { group: "", href: "/tasks", label: "Follow-ups", does: "Every open task, yours or everyone's", icon: CheckSquare, words: "tasks to do todo reminders due overdue" },
  { group: "", href: "/ask",   label: "Ask Claude", does: "Ask a question about anything in here", icon: Sparkles, adminOnly: true, words: "ai question assistant chat" },

  { group: "partners", href: "/partnerships/contacts",      label: "Contacts",      does: "Deans, partners and referrers, and whose turn it is", icon: UserRound, words: "people outreach relationships deans provosts replies waiting partner referral speakers coaches active view" },
  { group: "partners", href: "/partnerships/organizations", label: "Organizations", does: "Schools and companies, with everyone we know there", icon: Building2, words: "schools universities colleges companies accounts employers" },
  { group: "partners", href: "/partnerships/deals",         label: "Deals",         does: "Agreements with schools, from first talk to signed", icon: Handshake, words: "partnerships agreements contracts proposals signed pilot seats" },
  { group: "partners", href: "/partnerships/launch",        label: "Course Launch", does: "A school's course page, sign-ups and class", icon: Rocket, adminOnly: true, words: "landing page school site co-branded" },

  { group: "students", href: "/pipeline", label: "Applicants", does: "People deciding whether to join", icon: Kanban, covers: ["/leads"], words: "pipeline leads prospects waitlist consultation board enrollment" },
  { group: "students", href: "/students", label: "Students",   does: "Everyone enrolled, and graduates", icon: GraduationCap, words: "fellows participants progress prework graduates alumni" },
  { group: "students", href: "/cohorts",  label: "Cohorts",    does: "Dates, Zoom links, recordings and rosters", icon: BookOpen, words: "class schedule sessions zoom recording deck roster calendar invites" },
  { group: "students", href: "/outcomes", label: "Outcomes",   does: "Where graduates landed, and quotes we can use", icon: Trophy, adminOnly: true, words: "proof testimonials quotes placements jobs landed marketing social" },

  { group: "sending", href: "/content",    label: "Course content", does: "Which version of the course each cohort gets", icon: Layers, adminOnly: true, words: "modules versions curriculum" },
  { group: "sending", href: "/blast",      label: "Send an email",  does: "One email to a group", icon: Send, words: "email blast announcement newsletter bulk" },
  { group: "sending", href: "/automation", label: "Automatic emails", does: "What sends by itself, and switching it off", icon: Zap, adminOnly: true, words: "automation playbook templates reminders rules webhooks" },

  { group: "more", href: "/analytics",   label: "Analytics",      does: "Numbers over time", icon: TrendingUp, adminOnly: true, words: "reports charts metrics conversion lost reasons" },
  { group: "more", href: "/tickets",     label: "Support",        does: "Help requests from students", icon: LifeBuoy, words: "tickets issues help desk" },
  { group: "growth", href: "/events",      label: "Events",         does: "Info sessions and sign-ups", icon: Calendar, words: "info session webinar registration" },
  { group: "growth", href: "/sequences",   label: "Sequences",      does: "A series of emails to one person", icon: Mail, words: "drip campaign follow up series" },
  { group: "growth", href: "/referrals",   label: "Referrals",      does: "Who referred whom", icon: Share2, adminOnly: true, words: "refer a friend codes" },
  { group: "growth", href: "/promo-codes", label: "Promo codes",    does: "Discount codes", icon: Tag, adminOnly: true, words: "coupon discount" },
  { group: "more", href: "/issues",      label: "Product requests", does: "Bugs and ideas for the LMS and CRM", icon: ListChecks, adminOnly: true, words: "bugs features build board tasks" },
  { group: "more", href: "/team",        label: "Team",           does: "Who can sign in, and what they can see", icon: UsersRound, adminOnly: true, words: "users access permissions invite admin" },

  { href: "/leads",    label: "Applicant list", does: "Every applicant as a table, with import and export", icon: Kanban, words: "all leads csv export import recycle bin duplicates table" },
  { href: "/settings", label: "Settings", does: "Your profile, Gmail and booking links", icon: Settings, words: "gmail reconnect sync integrations slack profile calendly password" },
  { href: "/help",     label: "Help",     does: "How everything works", icon: CircleHelp, words: "guide how to docs" },
];

/** Things people ask how to do, and where doing them starts. */
export const HOW_TO: { title: string; note: string; href: string; words: string; adminOnly?: boolean }[] = [
  { title: "Send a Fellow a note",         note: "Tell Claude: \"Send Julia a note: ...\". It lands on their 1-on-1 page", href: "/students", words: "note coach message post additional notes write-up recap" },
  { title: "Get an email onto a record",   note: "Cc crm@inbound.vantagecareer.co, or connect Gmail in Settings", href: "/settings", words: "log email cc gmail timeline sync mailbox" },
  { title: "Post a recording or deck",     note: "Cohorts, open the cohort, Schedule", href: "/cohorts", words: "recording slides deck upload video session" },
  { title: "Log where a graduate landed",  note: "Outcomes, open the person, Log outcome", href: "/outcomes", words: "outcome job placed internship landed", adminOnly: true },
  { title: "Add a contact at a school",    note: "Contacts, Add Contact", href: "/partnerships/contacts", words: "new add dean create person" },
  { title: "Turn an automatic email off",  note: "Automatic emails, find it, switch it off", href: "/automation", words: "stop disable email reminder", adminOnly: true },
  { title: "Give someone access",          note: "Team, Invite", href: "/team", words: "invite user login access add teammate", adminOnly: true },
];

export function matchPlaces(q: string, isAdmin: boolean) {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const score = (label: string, rest: string) => {
    const l = label.toLowerCase(), r = rest.toLowerCase();
    if (!terms.every(t => l.includes(t) || r.includes(t))) return 0;
    return l === q.toLowerCase() ? 4 : l.startsWith(terms[0]) ? 3 : terms.every(t => l.includes(t)) ? 2 : 1;
  };
  const ok = <T extends { adminOnly?: boolean }>(x: T) => isAdmin || !x.adminOnly;
  return [
    ...PLACES.filter(ok).map(p => ({ kind: "Page", title: p.label, note: p.does, href: p.href, s: score(p.label, `${p.does} ${p.words ?? ""}`) })),
    ...HOW_TO.filter(ok).map(h => ({ kind: "How to", title: h.title, note: h.note, href: h.href, s: score(h.title, `${h.note} ${h.words}`) })),
  ].filter(x => x.s > 0).sort((a, b) => b.s - a.s);
}
