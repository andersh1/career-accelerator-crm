"use client";
/* eslint-disable @next/next/no-img-element */

/**
 * One school, one screen: the facts on the left, the result on the right.
 *
 * The left side is a checklist you fill in, not a form you submit. It opens on
 * the first unfinished section and moves on as each is ticked. Everything
 * saves by itself, and every save is to the DRAFT: the public page only
 * changes from the launch panel.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Check, ChevronDown, ClipboardCopy, ExternalLink, Loader2, Plus, Rocket, Trash2 } from "lucide-react";
import { COURSE_DEFAULTS, parseSchool, publicUrl, type PlannedSession, type School } from "@/lib/school";
import { askMessage, canTick, changes, checklist, standing, type Item, type Patch, type Section } from "@/lib/school-checklist";
import BrandChoice, { type Pull } from "@/components/crm/schools/BrandChoice";
import Preview, { type PreviewHandle, type View } from "@/components/crm/schools/Preview";
import LaunchPanel, { type Proof } from "@/components/crm/schools/LaunchPanel";
import { api, Btn, C, Input, inputClass, Note, post } from "@/components/crm/schools/ui";

interface State {
  school: School; publishedAt: string | null;
  sessions: { slug: string; startsAt: string; signedUp: number }[];
  examples: { approved: boolean; by?: string; at?: string };
  proof?: Proof;
}

/** Which section holds the field behind a piece of the preview. */
const HOME: Record<string, string> = {
  name: "school", shortName: "school", collegeName: "school", logo: "school", color: "school", photo: "school",
  courseNumber: "course", termLabel: "course", termDates: "course", meetingPattern: "course", facultyOfRecord: "course", credits: "course", audience: "course", price: "course",
  registrationOpensOn: "register", registrationUrl: "register", sessions: "sessions", meetingUrl: "sessions",
  contactName: "people", contactEmail: "people", jobAnswer: "people", address: "people", examples: "examples",
};

const when = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

function merge(s: School, p: Patch): School {
  const n: Record<string, unknown> = { ...s };
  for (const [k, v] of Object.entries(p)) {
    n[k] = v && typeof v === "object" && !Array.isArray(v) ? { ...(s[k as keyof School] as object), ...v } : v;
  }
  return parseSchool(n) ?? s;
}

export default function SchoolStudio() {
  const { slug } = useParams<{ slug: string }>();
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState<"" | "saving" | "saved">("");
  const [version, setVersion] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [view, setView] = useState<View>("page");
  const [launching, setLaunching] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pull, setPull] = useState<Pull | null>(null);
  const preview = useRef<PreviewHandle>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    api<State>(`/api/crm/schools/${slug}`).then((v) => {
      setState(v);
      const secs = checklist(v.school);
      setOpen((secs.find((x) => !x.checked) ?? { id: null }).id);
    }).catch((e) => setError(e.message));
  }, [slug]);

  /** Saves run one at a time, in order, so a slow one can never land on top of a newer one. */
  const write = useCallback((body: object) => {
    setSaving("saving"); setError("");
    const run = queue.current.then(() => api<State>(`/api/crm/schools/${slug}`, post(body, "PATCH")));
    queue.current = run.catch(() => undefined);
    return run.then((v) => { setState(v); setSaving("saved"); setVersion((n) => n + 1); return v; })
      .catch((e) => { setSaving(""); setError((e as Error).message); return null; });
  }, [slug]);

  const save = useCallback((patch: Patch) => {
    setState((s) => (s ? { ...s, school: merge(s.school, patch) } : s));
    void write({ patch });
  }, [write]);

  // Read their site again when someone opens the brand section, or when this
  // record predates the name check.
  const site = state?.school.brand.website;
  const needsName = Boolean(state && site && state.school.brand.officialName === undefined);
  useEffect(() => {
    if (!site || pull || !(open === "school" || needsName)) return;
    api<Pull>(`/api/crm/schools/brand?url=${encodeURIComponent(site)}`).then((p) => {
      setPull(p);
      if (needsName) void write({ patch: { brand: { officialName: p.officialName } } });
    }).catch(() => undefined);
  }, [site, open, pull, needsName, write]);

  const sections = useMemo(() => (state ? checklist(state.school) : []), [state]);

  if (!state) return (
    <div className="max-w-xl mx-auto px-6 py-16 text-center">
      {error ? <><Note tone="red">{error}</Note><Link href="/schools" className="inline-block mt-4 text-sm font-semibold" style={{ color: C.green }}>Back to Schools</Link></>
        : <p className="inline-flex items-center gap-2 text-sm" style={{ color: C.faint }}><Loader2 size={16} className="animate-spin" /> Loading</p>}
    </div>
  );

  const { school, publishedAt, examples } = state;
  const live = Boolean(publishedAt && school.live);
  const at = standing(sections);
  const diff = live ? changes(school) : [];
  const ask = askMessage(school, sections);
  const asks = sections.flatMap((x) => x.items).filter((i) => i.owner === "school" && i.level === "missing" && i.ask).length;

  function goTo(field: string) {
    const home = HOME[field] ?? null;
    setOpen(home);
    setTimeout(() => {
      const el = document.querySelector<HTMLElement>(`[data-field="${field}"]`);
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
      el?.querySelector<HTMLElement>("input,textarea,select,button")?.focus({ preventScroll: true });
    }, 60);
  }

  async function tick(sec: Section, on: boolean) {
    const v = await write({ tick: { section: sec.id, on, print: sec.print } });
    if (v && on) setOpen(checklist(v.school).find((x) => !x.checked)?.id ?? null);
  }

  async function takeDown() {
    if (!window.confirm(`Take ${school.shortName}'s page down? Anyone with the link will see "not found". Info sessions stay open, because people may be signed up.`)) return;
    try { setState(await api<State>(`/api/crm/schools/${slug}/launch`, { method: "DELETE" })); } catch (e) { setError((e as Error).message); }
  }

  const point = (id: string) => preview.current?.point(id);
  const hint = at.blockers.length ? `${at.blockers.length} still to fill in or fix` : at.unchecked.length ? `Still to check: ${at.unchecked.join(", ")}` : live ? "Everything is checked" : "Everything is checked. Ready when you are.";

  return (
    <div className="flex flex-col lg:h-full p-4 sm:p-5 gap-4">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Link href="/schools" aria-label="Back to Schools" className="w-9 h-9 grid place-items-center rounded-lg border bg-white" style={{ borderColor: C.line, color: C.muted }}><ArrowLeft size={16} /></Link>
        <div className="min-w-0 mr-auto">
          <h1 className="text-xl font-bold truncate" style={{ color: C.ink }}>{school.name}</h1>
          <p className="text-[13px]" style={{ color: C.muted }}>
            {live ? <a href={publicUrl(school.slug)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold" style={{ color: C.green }}>Live at vantagecareer.co/{school.slug} <ExternalLink size={12} /></a> : "Draft. Nobody outside the CRM can see it."}
            <span aria-live="polite" className="ml-3">{saving === "saving" ? "Saving" : saving === "saved" ? "All changes saved" : ""}</span>
          </p>
        </div>
        <p className="text-[13px] text-right hidden sm:block" style={{ color: C.muted }}>{live && diff.length ? `${diff.length} unpublished ${diff.length === 1 ? "change" : "changes"}. ` : ""}{hint}</p>
        {live && <Btn onClick={() => void takeDown()}>Take it down</Btn>}
        {(!live || diff.length > 0) && <Btn kind="main" disabled={!at.ready || saving === "saving"} onClick={() => setLaunching(true)} title={at.ready ? undefined : hint}><Rocket size={15} /> {live ? "Publish changes" : "Review and launch"}</Btn>}
      </header>

      {error && <Note tone="red">{error}</Note>}

      <div className="flex flex-col lg:flex-row gap-4 lg:flex-1 lg:min-h-0">
        <div className="lg:w-[430px] shrink-0 lg:overflow-y-auto lg:pb-20 space-y-3 scrollbar-thin">
          <div className="rounded-2xl border bg-white p-4" style={{ borderColor: C.line }}>
            <div className="flex items-baseline justify-between text-sm"><strong style={{ color: C.ink }}>{at.done} of {at.total} facts in</strong><span style={{ color: C.muted }}>{sections.filter((x) => x.checked).length} of {sections.length} sections checked</span></div>
            <div className="h-2 rounded-full mt-2 overflow-hidden" style={{ background: "#ece8dd" }}><div className="h-full rounded-full transition-all" style={{ width: `${(at.done / at.total) * 100}%`, background: C.green }} /></div>
            {ask && (
              <div className="flex items-center gap-3 mt-3 pt-3 border-t" style={{ borderColor: C.line }}>
                <p className="text-[13px] flex-1" style={{ color: C.muted }}>{asks} of these only {school.shortName} can answer.</p>
                <Btn className="!min-h-[36px]" onClick={() => { void navigator.clipboard.writeText(ask).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); }); }}>{copied ? <><Check size={14} /> Copied</> : <><ClipboardCopy size={14} /> Copy the email asking them</>}</Btn>
              </div>
            )}
          </div>

          {sections.map((sec) => {
            const left = sec.items.filter((i) => (i.level === "missing" && i.needed !== "optional") || i.level === "error").length;
            const isOpen = open === sec.id;
            return (
              <section key={sec.id} className="rounded-2xl border bg-white" style={{ borderColor: isOpen ? C.green : C.line }}>
                <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : sec.id)} className="w-full flex items-center gap-3 px-4 min-h-[56px] text-left">
                  <span className="w-6 h-6 rounded-full grid place-items-center shrink-0" style={sec.checked ? { background: C.green, color: "#fff" } : { border: `2px solid ${left ? "#e0b35c" : C.green}` }}>{sec.checked && <Check size={14} strokeWidth={3} />}</span>
                  <span className="flex-1 font-semibold" style={{ color: C.ink }}>{sec.title}</span>
                  <span className="text-[13px]" style={{ color: sec.checked ? C.muted : left ? C.amber : C.green }}>{sec.checked ? `${sec.checked.by}, ${when(sec.checked.at)}` : left ? `${left} to go` : "Read and tick"}</span>
                  <ChevronDown size={16} className={`transition-transform ${isOpen ? "rotate-180" : ""}`} style={{ color: C.faint }} />
                </button>
                {isOpen && (
                  <div className="px-4 pb-4 space-y-4">
                    <Fields sec={sec} school={school} save={save} point={point} pull={pull} signedUp={state.sessions} />
                    <div className="pt-3 border-t" style={{ borderColor: C.line }}>
                      {sec.checked
                        ? <Btn onClick={() => void tick(sec, false)}>Undo the tick</Btn>
                        : <Btn kind="main" className="w-full" disabled={!canTick(sec) || saving === "saving"} onClick={() => void tick(sec, true)}><Check size={15} /> I have read this and it is right</Btn>}
                    </div>
                  </div>
                )}
              </section>
            );
          })}

          <section className="rounded-2xl border bg-white p-4" style={{ borderColor: C.line }} data-field="examples">
            <p className="font-semibold" style={{ color: C.ink }}>The three student examples</p>
            <p className="text-[13px] mt-1 mb-3" style={{ color: C.muted }}>“Don&apos;t tell an employer you can do the job. Show them.” One names Morgan Stanley. The section stays off every school&apos;s page until Dan confirms all three are true.</p>
            <label className="flex gap-3 items-start text-sm font-semibold cursor-pointer" style={{ color: C.ink }}>
              <input type="checkbox" checked={examples.approved} className="mt-0.5 w-[18px] h-[18px] accent-teal-700"
                onChange={(e) => { const approved = e.target.checked; api<State["examples"]>("/api/crm/schools/examples", post({ approved })).then((x) => { setState((s) => (s ? { ...s, examples: x } : s)); setVersion((n) => n + 1); }).catch((x) => setError(x.message)); }} />
              <span>Dan has confirmed all three{examples.approved && examples.by && examples.at ? <span className="block font-normal text-[13px]" style={{ color: C.muted }}>Recorded by {examples.by}, {when(examples.at)}</span> : null}</span>
            </label>
          </section>
        </div>

        <div className="flex-1 min-w-0 h-[75vh] lg:h-auto lg:min-h-0"><Preview ref={preview} slug={slug} version={version} live={live} view={view} onView={setView} onPick={goTo} /></div>
      </div>

      {launching && <LaunchPanel<State> school={school} live={live} examples={examples.approved} onClose={() => setLaunching(false)} onDone={(v) => { setState(v); setVersion((n) => n + 1); }} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */

/** One line of the checklist: the field, and what we make of what is in it. */
function Line({ item, children, save, bare }: { item: Item; children: React.ReactNode; save: (p: Patch) => void; bare?: boolean }) {
  const empty = item.level === "missing";
  return (
    <div data-field={item.id}>
      {!bare && <div className="flex items-baseline justify-between gap-3 mb-1.5">
        <label htmlFor={`f-${item.id}`} className="text-[13px] font-semibold" style={{ color: C.ink }}>{item.label}</label>
        {empty ? <span className="text-xs font-semibold shrink-0" style={{ color: C.amber }}>{item.needed === "emails" ? "Needed for the emails" : item.owner === "school" ? "Ask the school" : "Needed"}</span>
          : item.level === "ok" && item.shown ? <Check size={14} aria-label="Filled in" style={{ color: C.green }} /> : item.needed === "optional" ? <span className="text-xs" style={{ color: C.faint }}>Optional</span> : null}
      </div>}
      {children}
      {item.say && <div className="mt-1.5 flex flex-wrap items-center gap-2 rounded-lg px-3 py-2 text-[13px]" style={item.level === "error" ? { background: C.redBg, color: C.red } : { background: C.amberBg, color: C.amber }}>
        <span className="flex-1 min-w-[150px]">{empty ? <>Suggested: “{item.say}”</> : item.say}</span>
        {item.fix && <button type="button" onClick={() => save(item.fix!.patch)} className="font-semibold underline underline-offset-2">{item.fix.label}</button>}
      </div>}
    </div>
  );
}

/** Types freely, saves when you pause or leave. Follows the record if someone else changes it. */
function Text({ id, value, onSave, type = "text", placeholder, area, onFocus }: { id: string; value: string; onSave: (v: string) => void; type?: string; placeholder?: string; area?: boolean; onFocus?: () => void }) {
  const [draft, setDraft] = useState(value);
  const typing = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => { if (!typing.current) setDraft(value); }, [value]);
  const commit = (v: string) => { clearTimeout(timer.current); if (v.trim() !== value.trim()) onSave(v.trim()); };
  const props = {
    id: `f-${id}`, value: draft, placeholder,
    onFocus: () => { typing.current = true; onFocus?.(); },
    onBlur: () => { typing.current = false; commit(draft); },
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const v = e.target.value;
      setDraft(v); clearTimeout(timer.current);
      timer.current = setTimeout(() => commit(v), 900);
    },
  };
  return area ? <textarea {...props} rows={3} className={`${inputClass} py-2`} style={{ borderColor: "#cfcabd" }} /> : <Input {...props} type={type} />;
}

function Fields({ sec, school: s, save, point, pull, signedUp }: { sec: Section; school: School; save: (p: Patch) => void; point: (id: string) => void; pull: Pull | null; signedUp: State["sessions"] }) {
  const by = Object.fromEntries(sec.items.map((i) => [i.id, i])) as Record<string, Item>;
  const orNull = (v: string) => v || null;
  const num = (v: string, fallback: number) => { const n = Number(v.replace(/[^\d.]/g, "")); return Number.isFinite(n) ? n : fallback; };
  const c = s.course;
  const line = (id: string, value: string | null, patch: (v: string) => Patch, extra: { type?: string; placeholder?: string; area?: boolean } = {}) => (
    <Line key={id} item={by[id]} save={save}><Text id={id} value={value ?? ""} onSave={(v) => save(patch(v))} onFocus={() => point(id)} {...extra} /></Line>
  );

  switch (sec.id) {
    case "school": return <>
      {line("name", s.name, (v) => (v ? { name: v } : {}))}
      {line("shortName", s.shortName, (v) => (v ? { shortName: v } : {}))}
      {line("collegeName", s.collegeName, (v) => ({ collegeName: orNull(v) }), { placeholder: "Pompea College of Business" })}
      <BrandChoice pull={pull} palette={s.brand.palette ?? pull?.colors.brand.map((x) => x.hex) ?? []} value={s} onChange={save} />
      {["logo", "color", "photo"].map((id) => by[id].say || by[id].level === "missing" ? <Line key={id} item={{ ...by[id], id: `${id}-note`, say: by[id].say ?? `${by[id].label}: choose one above.` }} save={save} bare>{null}</Line> : null)}
    </>;
    case "course": return <>
      {line("courseNumber", c.courseNumber, (v) => ({ course: { courseNumber: orNull(v) } }), { placeholder: "BUSA 3390" })}
      {line("termLabel", c.termLabel, (v) => ({ course: { termLabel: v } }))}
      <Line item={by.termDates} save={save}><div className="grid grid-cols-2 gap-2">
        <Input id="f-termDates" type="date" aria-label="First day" value={c.startsOn ?? ""} onFocus={() => point("termDates")} onChange={(e) => save({ course: { startsOn: orNull(e.target.value) } })} />
        <Input type="date" aria-label="Last day" value={c.endsOn ?? ""} min={c.startsOn ?? undefined} onFocus={() => point("termDates")} onChange={(e) => save({ course: { endsOn: orNull(e.target.value) } })} />
      </div></Line>
      {line("meetingPattern", c.meetingPattern, (v) => ({ course: { meetingPattern: orNull(v) } }), { placeholder: "Tuesdays, 6:30 to 8 PM ET" })}
      {line("facultyOfRecord", c.facultyOfRecord, (v) => ({ course: { facultyOfRecord: orNull(v) } }), { placeholder: "Dr. Jane Smith" })}
      <Line item={by.credits} save={save}><div className="flex items-center gap-2 text-sm" style={{ color: C.muted }}>
        <span className="w-16"><Text id="credits" value={String(c.weeks)} onFocus={() => point("credits")} onSave={(v) => save({ course: { weeks: num(v, c.weeks) } })} /></span> weeks
        <span className="w-16 ml-3"><Text id="credits-n" value={String(c.credits)} onFocus={() => point("credits")} onSave={(v) => save({ course: { credits: num(v, c.credits) } })} /></span> credits
      </div></Line>
      {line("audience", c.audience, (v) => (v ? { course: { audience: v } } : {}))}
      <Line item={by.price} save={save}><div className="flex items-center gap-2 text-sm" style={{ color: C.muted }}>
        $<span className="w-24"><Text id="price" value={String(s.pricing.net)} onFocus={() => point("price")} onSave={(v) => save({ pricing: { net: num(v, s.pricing.net) } })} /></span> after a
        $<span className="w-20"><Text id="price-s" value={String(s.pricing.scholarship)} onFocus={() => point("price")} onSave={(v) => save({ pricing: { scholarship: num(v, s.pricing.scholarship) } })} /></span> scholarship
      </div></Line>
    </>;
    case "register": return <>
      <Line item={by.registrationOpensOn} save={save}><Input id="f-registrationOpensOn" type="date" value={c.registrationOpensOn ?? ""} onFocus={() => point("registrationOpensOn")} onChange={(e) => save({ course: { registrationOpensOn: orNull(e.target.value) } })} /></Line>
      {line("registrationUrl", c.registrationUrl, (v) => ({ course: { registrationUrl: orNull(v) } }), { type: "url", placeholder: "https://" })}
    </>;
    case "sessions": return <>
      <Line item={by.sessions} save={save}><Sessions list={s.sessions} onSave={(sessions) => save({ sessions })} onFocus={() => point("sessions")} /></Line>
      {line("meetingUrl", s.meetingUrl, (v) => ({ meetingUrl: orNull(v) }), { type: "url", placeholder: "https://us02web.zoom.us/j/…" })}
      <p className="text-[13px]" style={{ color: C.muted }}>Only people who sign up get the Zoom link. They are reminded 7 days and 24 hours before.</p>
      {signedUp.length > 0 && <p className="text-[13px] font-semibold" style={{ color: C.green }}>{signedUp.reduce((n, e) => n + e.signedUp, 0)} signed up so far. <Link href="/events" className="underline underline-offset-2">See who</Link></p>}
    </>;
    default: return <>
      {line("contactName", s.contact.name, (v) => ({ contact: { name: orNull(v) } }))}
      {line("contactEmail", s.contact.email, (v) => ({ contact: { email: orNull(v) } }), { type: "email" })}
      {line("jobAnswer", s.jobAnswer, (v) => ({ jobAnswer: orNull(v) }), { area: true })}
      {line("address", s.address, (v) => ({ address: orNull(v) }), { placeholder: "300 Boston Post Road, West Haven, CT 06516" })}
    </>;
  }
}

function Sessions({ list, onSave, onFocus }: { list: PlannedSession[]; onSave: (v: PlannedSession[]) => void; onFocus: () => void }) {
  const [at, setAt] = useState("");
  const add = () => { if (!at) return; onSave([...list.filter((x) => x.at !== at), { at, minutes: COURSE_DEFAULTS.sessionMinutes }]); setAt(""); };
  return (
    <div className="space-y-2">
      {list.map((x, i) => (
        <div key={x.at} className="flex items-center gap-2">
          <Input type="datetime-local" aria-label={`Session ${i + 1}`} defaultValue={x.at} onFocus={onFocus} onBlur={(e) => { const v = e.target.value; if (v && v !== x.at) onSave(list.map((y) => (y === x ? { ...y, at: v } : y))); }} />
          <button type="button" aria-label={`Remove session ${i + 1}`} onClick={() => onSave(list.filter((y) => y !== x))} className="w-10 h-10 grid place-items-center rounded-lg shrink-0" style={{ color: C.faint }}><Trash2 size={16} /></button>
        </div>
      ))}
      <div className="flex gap-2"><Input id="f-sessions" type="datetime-local" aria-label="New session, Eastern time" value={at} onFocus={onFocus} onChange={(e) => setAt(e.target.value)} /><Btn onClick={add} disabled={!at} className="shrink-0"><Plus size={14} /> Add</Btn></div>
    </div>
  );
}
