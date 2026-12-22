"use client";
/**
 * CONTACTS, by whose turn it is.
 *
 * Dan, 23 Oct 2026: he wanted "an active view of contacts etc. so it's clear
 * what it is". The old page was an address book: names, emails and "3
 * activities". This one answers what he opens it to find out: who is waiting on
 * us, who we are waiting on, and who has nothing planned. Nobody has to drag
 * anyone anywhere; see lib/relationship for how it is worked out.
 */
import { useEffect, useMemo, useState, useCallback } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Plus, Search, Loader2 } from "lucide-react";
import ContactForm from "@/components/crm/ContactForm";
import { CONTACT_LABELS } from "@/components/crm/constants";
import { STANDINGS, type Standing } from "@/lib/relationship";

interface Contact {
  id: string; firstName: string; lastName: string; email: string; company: string | null; jobTitle: string | null;
  tags: string[]; assignedTo: string | null; organization: { id: string; name: string } | null;
  standing: Standing; days: number | null; lastLine: string | null; lastAt: string | null;
  next: { id: string; title: string; dueAt: string | null } | null;
}

const INK = "#14211f", MUTED = "#5a6663", TEAL = "#086c64", LINE = "#e4e0d6";
const day = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const firstNameOf = (email: string) => { const n = email.split("@")[0]; return n.charAt(0).toUpperCase() + n.slice(1); };

function Next({ c }: { c: Contact }) {
  if (!c.next) return <span style={{ color: MUTED }}>{c.standing === "NEW" ? "" : "Nothing planned"}</span>;
  const late = !!c.next.dueAt && new Date(c.next.dueAt) < new Date(new Date().toDateString());
  return (
    <span className="line-clamp-2" style={{ color: late ? "#b45309" : INK }} title={c.next.title}>
      {c.next.dueAt ? <strong className="font-semibold">{late ? "Late, " : ""}{day(c.next.dueAt)}: </strong> : null}{c.next.title}
    </span>
  );
}

export default function ContactsPage() {
  const { data: session } = useSession();
  const me = (session?.user?.email ?? "").toLowerCase();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [state, setState]   = useState<"loading" | "ready" | "failed">("loading");
  const [search, setSearch] = useState("");
  const [label, setLabel]   = useState("");
  const [owner, setOwner]   = useState<string>("");
  const [only, setOnly]     = useState<Standing | "">("");
  const [showForm, setShowForm] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/crm/relationships");
      if (!res.ok) throw new Error();
      setContacts(await res.json()); setState("ready");
    } catch { setState(s => (s === "ready" ? s : "failed")); }
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 60_000);
    return () => clearInterval(t);
  }, [load]);

  const owners = useMemo(() => Array.from(new Set(contacts.map(c => c.assignedTo).filter((x): x is string => !!x))).sort(), [contacts]);
  const matching = useMemo(() => {
    const terms = search.toLowerCase().split(/\s+/).filter(Boolean);
    return contacts.filter(c => {
      const hay = `${c.firstName} ${c.lastName} ${c.email} ${c.company ?? ""} ${c.organization?.name ?? ""} ${c.jobTitle ?? ""}`.toLowerCase();
      return terms.every(t => hay.includes(t)) && (!label || c.tags.includes(label))
        && (!owner || (owner === "none" ? !c.assignedTo : c.assignedTo === owner));
    });
  }, [contacts, search, label, owner]);

  const groups = STANDINGS.map(s => ({
    ...s,
    people: matching.filter(c => c.standing === s.key)
      // Longest wait first; it is the one most likely to be forgotten.
      .sort((a, b) => (b.days ?? 0) - (a.days ?? 0) || a.lastName.localeCompare(b.lastName)),
  }));
  const shown = groups.filter(g => g.people.length && (!only || g.key === only));
  const select = "text-sm rounded-xl px-3 bg-white min-h-[42px]";

  return (
    <div className="p-6 max-w-6xl mx-auto animate-fade-up">
      <div className="flex items-start justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-display font-semibold" style={{ color: INK }}>Contacts</h1>
          <p className="text-sm mt-0.5" style={{ color: MUTED }}>Deans, partners and referrers, sorted by whose turn it is.</p>
        </div>
        <button onClick={() => setShowForm(true)} className="flex items-center gap-2 text-white text-sm font-semibold px-4 min-h-[42px] rounded-xl flex-shrink-0" style={{ background: TEAL }}>
          <Plus size={15} /> Add contact
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 mb-4">
        {groups.map(g => (
          <button key={g.key} onClick={() => setOnly(only === g.key ? "" : g.key)} aria-pressed={only === g.key} title={g.hint}
            className="text-left rounded-xl px-4 py-3 bg-white" style={{ border: `1px solid ${only === g.key ? TEAL : LINE}`, boxShadow: only === g.key ? `inset 0 0 0 1px ${TEAL}` : "none" }}>
            <span className="block text-2xl font-semibold tabular-nums" style={{ color: g.key === "YOUR_TURN" && g.people.length ? "#b45309" : INK }}>{g.people.length}</span>
            <span className="block text-sm" style={{ color: MUTED }}>{g.label}</span>
          </button>
        ))}
      </div>

      <div className="flex gap-2.5 flex-wrap mb-6">
        <label className="relative flex-1 min-w-[220px]">
          <span className="sr-only">Search contacts</span>
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: MUTED }} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Name, school or title"
            className="w-full pl-9 pr-3 rounded-xl text-sm bg-white min-h-[42px]" style={{ border: `1px solid ${LINE}`, color: INK }} />
        </label>
        <select aria-label="Whose contacts" value={owner} onChange={e => setOwner(e.target.value)} className={select} style={{ border: `1px solid ${LINE}`, color: INK }}>
          <option value="">Everyone&apos;s</option>
          {owners.map(o => <option key={o} value={o}>{o.toLowerCase() === me ? "Mine" : `${firstNameOf(o)}'s`}</option>)}
          <option value="none">No owner</option>
        </select>
        <select aria-label="What they are to us" value={label} onChange={e => setLabel(e.target.value)} className={select} style={{ border: `1px solid ${LINE}`, color: INK }}>
          <option value="">Any relationship</option>
          {CONTACT_LABELS.map(l => <option key={l.key} value={l.key}>{l.label}</option>)}
        </select>
      </div>

      {state === "loading" ? <div className="flex justify-center py-20"><Loader2 size={24} className="animate-spin" style={{ color: MUTED }} /></div>
        : state === "failed" ? <p className="py-16 text-center text-sm" style={{ color: MUTED }}>Contacts did not load. <button onClick={load} className="font-semibold underline" style={{ color: TEAL }}>Try again</button></p>
        : !shown.length ? <p className="py-16 text-center text-sm" style={{ color: MUTED }}>{contacts.length ? "Nobody matches that." : "No contacts yet. Add the first one above."}</p>
        : shown.map(g => (
          <section key={g.key} className="mb-8" aria-labelledby={`g-${g.key}`}>
            <h2 id={`g-${g.key}`} className="text-base font-semibold" style={{ color: INK }}>{g.label} <span className="font-normal" style={{ color: MUTED }}>{g.people.length}</span></h2>
            <p className="text-sm mb-2" style={{ color: MUTED }}>{g.hint}</p>
            <div className="bg-white rounded-xl overflow-hidden" style={{ border: `1px solid ${LINE}` }}>
              {g.people.map((c, i) => (
                <Link key={c.id} href={`/leads/${c.id}`} className="grid gap-x-5 gap-y-1 px-4 py-3 hover:bg-[#f8f6f1] md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)_minmax(0,1.2fr)_64px]"
                  style={{ borderTop: i ? `1px solid ${LINE}` : "none" }}>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold truncate" style={{ color: INK }}>{c.firstName} {c.lastName}</span>
                    <span className="block text-sm truncate" style={{ color: MUTED }}>{c.organization?.name ?? c.company ?? c.email}</span>
                    {c.jobTitle && <span className="block text-xs truncate" style={{ color: MUTED }} title={c.jobTitle}>{c.jobTitle}</span>}
                  </span>
                  <span className="min-w-0 text-sm">
                    {c.lastAt && <span className="block" style={{ color: c.standing === "WAITING" && (c.days ?? 0) >= 7 ? "#b45309" : INK }}>{c.days === 0 ? "Today" : c.days === 1 ? "Yesterday" : `${c.days} days ago`}</span>}
                    <span className="line-clamp-2" style={{ color: MUTED }}>{c.lastLine ?? "Nothing sent or logged yet"}</span>
                  </span>
                  <span className="min-w-0 text-sm"><Next c={c} /></span>
                  <span className="text-xs md:text-right" style={{ color: MUTED }}>{c.assignedTo ? firstNameOf(c.assignedTo) : "No owner"}</span>
                </Link>
              ))}
            </div>
          </section>
        ))}

      {showForm && <ContactForm onClose={() => setShowForm(false)} onSaved={() => { setShowForm(false); load(); }} />}
    </div>
  );
}
