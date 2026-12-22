/**
 * WHERE A RELATIONSHIP STANDS, worked out from what has happened.
 *
 * A contact used to have a stage, and all 49 of them said "Lead", because
 * nobody drags a dean across a board built for enrolling students. So this asks
 * nothing of anyone: the emails, calls and notes already on the record say
 * whose turn it is.
 *
 *   YOUR_TURN   they wrote last
 *   WAITING     we wrote last and have never heard back
 *   TALKING     we have spoken, or gone back and forth, in the last 30 days
 *   QUIET       nothing either way for 30 days
 *   NEW         no outreach on record
 *
 * LinkedIn messages have no sync, so they arrive as notes ("Dan sent a cold
 * LinkedIn message"). Notes are read for that, first lines only, and the line
 * itself is shown beside the status so a wrong reading is visible.
 */
export type Standing = "YOUR_TURN" | "WAITING" | "TALKING" | "QUIET" | "NEW";

export const STANDINGS: { key: Standing; label: string; hint: string }[] = [
  { key: "YOUR_TURN", label: "Your turn",         hint: "They wrote last." },
  { key: "WAITING",   label: "Waiting on them",   hint: "We wrote last. No reply on record." },
  { key: "TALKING",   label: "In conversation",   hint: "Spoke or wrote back and forth in the last 30 days." },
  { key: "QUIET",     label: "Gone quiet",        hint: "Nothing either way for 30 days or more." },
  { key: "NEW",       label: "Nothing logged",     hint: "No email, call or message on record. LinkedIn messages only count once they are logged." },
];

const DAY = 86_400_000;
export const QUIET_DAYS = 30;

export interface Act { type: string; subject?: string | null; content?: string | null; metadata?: string | null; createdAt: Date | string }
type Touch = { way: "OUT" | "IN" | "MET"; at: number; line: string; answer?: boolean };

const clean = (s: string) => s.replace(/^\s*🗣️[^:]*:\s*/u, "").replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim();
const first = (s: string, n = 110) => {
  const t = clean(s);
  return t.length <= n ? t : `${t.slice(0, n).replace(/\s+\S*$/, "")}…`;
};

export function touchOf(a: Act): Touch | null {
  const at = new Date(a.createdAt).getTime();
  if (a.type === "EMAIL") {
    let dir = "";
    try { dir = String(JSON.parse(a.metadata ?? "{}").direction ?? "").toLowerCase(); } catch { /* old rows */ }
    const inbound = dir.startsWith("in") || dir === "received";
    return { way: inbound ? "IN" : "OUT", at, answer: /^\s*re:/i.test(a.subject ?? ""), line: `${inbound ? "They wrote" : "We wrote"}: ${first(a.subject || "(no subject)", 80)}` };
  }
  if (a.type === "CALL" || a.type === "MEETING") return { way: "MET", at, line: first(a.content || a.subject || (a.type === "CALL" ? "Call" : "Meeting")) };
  if (a.type !== "NOTE") return null;
  const head = clean(a.content ?? "").slice(0, 220);
  if (/no contact yet|has not (spoken|written)|contact record created|reclassify/i.test(head)) return null;
  if (/\b(sent|emailed|messaged|pinged)\b/i.test(head)) return { way: "OUT", at, line: first(head) };
  if (/\b(call|catch-up|coffee|meeting|met with|interview(ed|ee)?)\b/i.test(head)) return { way: "MET", at, line: first(head) };
  return null;
}

export interface Reading { standing: Standing; days: number | null; lastLine: string | null; lastAt: string | null }

export function readRelationship(acts: Act[], now: Date = new Date()): Reading {
  const t = acts.map(touchOf).filter((x): x is Touch => !!x).sort((a, b) => b.at - a.at);
  if (!t.length) return { standing: "NEW", days: null, lastLine: null, lastAt: null };
  const last = t[0];
  const days = Math.max(0, Math.floor((now.getTime() - last.at) / DAY));
  // Our "Re:" means there was something of theirs to answer.
  const heard = t.some(x => x.way !== "OUT" || x.answer);
  const standing: Standing =
    last.way === "IN" ? "YOUR_TURN"
    : days >= QUIET_DAYS ? "QUIET"
    : heard ? "TALKING"
    : "WAITING";
  return { standing, days, lastLine: last.line, lastAt: new Date(last.at).toISOString() };
}
