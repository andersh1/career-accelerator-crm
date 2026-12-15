"use client";

/**
 * One school: what we know, what we are waiting on, and the things we can
 * produce from it.
 *
 * The missing-facts list is generated from the record, so it cannot go stale
 * and nobody has to keep a separate checklist. Each entry is a field on this
 * page, so the chase and the fix are the same screen.
 */

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft, Loader2, Check, CalendarPlus, Plus, Trash2, ExternalLink, TriangleAlert, Globe,
  Download, Palette, Mail, Copy,
} from "lucide-react";
import type { School } from "@/lib/school";
import BrandPicker, { type BrandPull } from "@/components/crm/BrandPicker";
import SchoolPreview from "@/components/crm/SchoolPreview";
import SchoolChecklist from "@/components/crm/SchoolChecklist";

const INK = "#14211f";
const MUTED = "#5a6663";
const FAINT = "#949598";
const LINE = "#e4e0d6";
const GREEN = "#086c64";
const TINT = "#edf5f4";
const SURFACE = "#f1efe8";
const WARN = "#b45309";

type Session = {
  id: string; slug: string; title: string; startsAt: string;
  visibility: string; _count: { registrations: number };
};
type Data = {
  slug: string; publishedAt: string | null; profile: School;
  missing: { label: string; owner: string }[]; sessions: Session[];
};

type SchoolPatch = Omit<Partial<School>, "course" | "contact" | "brand"> & {
  course?: Partial<School["course"]>;
  contact?: Partial<School["contact"]>;
  brand?: Partial<School["brand"]>;
};

/**
 * Where the partner pages are served from.
 *
 * A hardcoded production URL is wrong on a preview build: the branch's own LMS
 * preview has the route and production does not until the branch is merged, so
 * the Preview button would send you to a 404 on the very deployment you are
 * testing. Set NEXT_PUBLIC_LMS_BASE_URL on a preview deployment to point at
 * that branch's LMS preview; production needs nothing.
 */
const LMS_BASE = (process.env.NEXT_PUBLIC_LMS_BASE_URL ?? "https://lms.vantagecareer.co").replace(/\/$/, "");

const field = { width: "100%", padding: "10px 12px", fontSize: 14, borderRadius: 12, border: `1px solid ${LINE}`, outline: "none" } as const;

export default function SchoolDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [data, setData] = useState<Data | null>(null);
  const [draft, setDraft] = useState<School | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Bumped on every successful save so the preview refetches the real page.
  const [previewVersion, setPreviewVersion] = useState(0);
  const [saved, setSaved] = useState(false);

  const [copied, setCopied] = useState<string | null>(null);

  const [pull, setPull] = useState<BrandPull | null>(null);
  const [pulling, setPulling] = useState(false);

  const [dates, setDates] = useState<string[]>([""]);
  const [meetingUrl, setMeetingUrl] = useState("");
  const [scheduling, setScheduling] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/crm/schools/${slug}`);
    const d = await res.json();
    if (!res.ok) return setError(d.error ?? "Could not load this school.");
    setData(d); setDraft(d.profile);
  }, [slug]);

  useEffect(() => { void load(); }, [load]);

  // Omit before intersecting: a plain `Partial<School> & { course?: Partial<...> }`
  // intersects course with its own full type, so TypeScript then demands every
  // course field on a patch that sets one.
  function edit(patch: SchoolPatch) {
    setDraft((d) => d && ({
      ...d, ...patch,
      course: { ...d.course, ...(patch.course ?? {}) },
      contact: { ...d.contact, ...(patch.contact ?? {}) },
      brand: { ...d.brand, ...(patch.brand ?? {}) },
    }));
    setSaved(false);
  }

  async function save(publish?: boolean) {
    if (!draft) return;
    setSaving(true); setError(null);
    try {
      const res = await fetch(`/api/crm/schools/${slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile: draft, ...(publish === undefined ? {} : { publish }) }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "Could not save.");
      setSaved(true); setPreviewVersion((v) => v + 1); await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally { setSaving(false); }
  }

  function copy(what: string, value: string) {
    void navigator.clipboard.writeText(value).then(() => {
      setCopied(what);
      setTimeout(() => setCopied((c) => (c === what ? null : c)), 1800);
    });
  }

  /** The logo as a file, because the brand kit's form takes an upload. */
  function downloadLogo() {
    if (!draft?.logo) return;
    const a = document.createElement("a");
    a.href = draft.logo;
    a.download = `${data?.slug ?? "school"}-logo${draft.logo.includes("image/svg") ? ".svg" : ".png"}`;
    a.click();
  }

  async function pullBrand() {
    const site = draft?.brand.website?.trim();
    if (!site) return setError("Add their website first.");
    setPulling(true); setError(null);
    try {
      const res = await fetch(`/api/crm/schools/brand?url=${encodeURIComponent(site)}`);
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "Could not read that site.");
      setPull(d);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read that site.");
    } finally { setPulling(false); }
  }

  async function schedule() {
    const picked = dates.map((d) => d.trim()).filter(Boolean);
    if (picked.length === 0) return setError("Pick at least one date and time.");
    setScheduling(true); setError(null);
    try {
      const res = await fetch(`/api/crm/schools/${slug}/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dates: picked, meetingUrl: meetingUrl.trim() || undefined }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "Could not schedule.");
      setDates([""]); setMeetingUrl(""); await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not schedule.");
    } finally { setScheduling(false); }
  }

  if (error && !data) return <div className="max-w-2xl mx-auto px-6 py-16"><p className="text-sm" style={{ color: WARN }}>{error}</p></div>;
  if (!data || !draft) return <div className="flex items-center gap-2 py-16 justify-center" style={{ color: FAINT }}><Loader2 size={16} className="animate-spin" /><span className="text-sm">Loading…</span></div>;

  const theirs = data.missing.filter((m) => m.owner === "school");
  const ready = data.missing.length === 0;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
      <Link href="/schools" className="inline-flex items-center gap-1.5 text-sm mb-6" style={{ color: MUTED }}>
        <ArrowLeft size={15} /> Schools
      </Link>

      <div className="flex items-start justify-between gap-4 mb-6">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold truncate" style={{ color: INK }}>{draft.name}</h1>
          <p className="text-sm" style={{ color: MUTED }}>
            <code>/{data.slug}</code> · {data.publishedAt ? "published" : "not published"}
          </p>
        </div>
        <a href={`${LMS_BASE}/${data.slug}`} target="_blank" rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-sm font-semibold px-4 py-2 rounded-xl border shrink-0 hover:bg-slate-50"
          style={{ borderColor: LINE, color: INK }}>
          <ExternalLink size={14} /> Preview
        </a>
      </div>

      {/* What we are waiting on, generated from the record */}
      {theirs.length > 0 && (
        <div className="rounded-2xl border p-5 mb-4" style={{ borderColor: "#f0d9c0", background: "#fdf6ec" }}>
          <p className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: WARN }}>
            Waiting on {draft.shortName}
          </p>
          <p className="text-sm" style={{ color: "#7c4a07" }}>{theirs.map((m) => m.label).join(" · ")}</p>
        </div>
      )}

      {/* The facts, as they come in */}
      <div className="rounded-2xl border p-5 space-y-4 mb-4" style={{ borderColor: LINE, background: "#fff" }}>
        <p className="text-sm font-semibold" style={{ color: INK }}>Course</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block"><span className="block text-xs font-semibold mb-1" style={{ color: INK }}>Course number</span>
            <input style={field} value={draft.course.courseNumber ?? ""} placeholder="BUS 301"
              onChange={(e) => edit({ course: { courseNumber: e.target.value || null } })} /></label>
          <label className="block"><span className="block text-xs font-semibold mb-1" style={{ color: INK }}>Term</span>
            <input style={field} value={draft.course.termLabel}
              onChange={(e) => edit({ course: { termLabel: e.target.value } })} /></label>
          <label className="block"><span className="block text-xs font-semibold mb-1" style={{ color: INK }}>Starts</span>
            <input style={field} type="date" value={draft.course.startsOn ?? ""}
              onChange={(e) => edit({ course: { startsOn: e.target.value || null } })} /></label>
          <label className="block"><span className="block text-xs font-semibold mb-1" style={{ color: INK }}>Ends</span>
            <input style={field} type="date" value={draft.course.endsOn ?? ""}
              onChange={(e) => edit({ course: { endsOn: e.target.value || null } })} /></label>
          <label className="block"><span className="block text-xs font-semibold mb-1" style={{ color: INK }}>Meets</span>
            <input style={field} value={draft.course.meetingPattern ?? ""} placeholder="Tuesdays 6:30 to 8 PM ET"
              onChange={(e) => edit({ course: { meetingPattern: e.target.value || null } })} /></label>
          <label className="block"><span className="block text-xs font-semibold mb-1" style={{ color: INK }}>Faculty of record</span>
            <input style={field} value={draft.course.facultyOfRecord ?? ""}
              onChange={(e) => edit({ course: { facultyOfRecord: e.target.value || null } })} /></label>
          <label className="block"><span className="block text-xs font-semibold mb-1" style={{ color: INK }}>Registration opens</span>
            <input style={field} type="date" value={draft.course.registrationOpensOn ?? ""}
              onChange={(e) => edit({ course: { registrationOpensOn: e.target.value || null } })} /></label>
          <label className="block"><span className="block text-xs font-semibold mb-1" style={{ color: INK }}>Registration link</span>
            <input style={field} value={draft.course.registrationUrl ?? ""} placeholder="https://…"
              onChange={(e) => edit({ course: { registrationUrl: e.target.value || null } })} /></label>
          <label className="block"><span className="block text-xs font-semibold mb-1" style={{ color: INK }}>Contact name</span>
            <input style={field} value={draft.contact.name ?? ""}
              onChange={(e) => edit({ contact: { name: e.target.value || null } })} /></label>
          <label className="block"><span className="block text-xs font-semibold mb-1" style={{ color: INK }}>Contact email</span>
            <input style={field} value={draft.contact.email ?? ""}
              onChange={(e) => edit({ contact: { email: e.target.value || null } })} /></label>
          <label className="block"><span className="block text-xs font-semibold mb-1" style={{ color: INK }}>Logo URL</span>
            {/* A logo picked above is stored as a copy, so there is no URL to show
                and a hundred kilobytes of base64 in a text box helps nobody. The
                field stays available for pasting a direct link instead. */}
            {draft.logo?.startsWith("data:") ? (
              <div className="flex items-center gap-2" style={{ ...field, display: "flex", background: "#faf9f6" }}>
                <span className="text-sm flex-1" style={{ color: MUTED }}>Copied from their site</span>
                <button type="button" onClick={() => edit({ logo: null })}
                  className="text-xs font-semibold shrink-0" style={{ color: GREEN }}>Clear</button>
              </div>
            ) : (
              <input style={field} value={draft.logo ?? ""} placeholder="https://…"
                onChange={(e) => edit({ logo: e.target.value || null })} />
            )}</label>
          <label className="block"><span className="block text-xs font-semibold mb-1" style={{ color: INK }}>Brand colour</span>
            <div className="flex items-center gap-2">
              <input style={field} value={draft.color ?? ""} placeholder="#1c2b48"
                onChange={(e) => edit({ color: e.target.value || null })} />
              <span className="w-10 h-10 rounded-xl border shrink-0" style={{ background: draft.color ?? "transparent", borderColor: LINE }} />
            </div></label>
        </div>
        <div className="flex items-center gap-3 pt-1">
          <button onClick={() => void save()} disabled={saving}
            className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-60" style={{ background: GREEN }}>
            {saving ? "Saving…" : "Save"}
          </button>
          {saved && <span className="inline-flex items-center gap-1.5 text-sm" style={{ color: GREEN }}><Check size={15} /> Saved</span>}
        </div>
      </div>

      {/* Brand: re-pullable, because a school's site changes and because the
          logo is usually picked later than the record is created. */}
      <div className="rounded-2xl border p-5 mb-4" style={{ borderColor: LINE, background: "#fff" }}>
        <div className="flex items-center gap-2 mb-1">
          <Palette size={15} style={{ color: GREEN }} />
          <p className="text-sm font-semibold" style={{ color: INK }}>Brand</p>
        </div>
        <p className="text-xs mb-4" style={{ color: MUTED }}>
          Read from their website and shown for you to confirm. Nothing is applied until you pick it.
        </p>

        <div className="flex gap-2 mb-4">
          <input style={field} value={draft.brand.website ?? ""} placeholder="newhaven.edu"
            onChange={(e) => edit({ brand: { website: e.target.value || undefined } })}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void pullBrand(); } }} />
          <button onClick={() => void pullBrand()} disabled={pulling}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white shrink-0 disabled:opacity-60"
            style={{ background: GREEN }}>
            {pulling ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
            {pulling ? "Reading…" : pull ? "Read again" : "Pull brand"}
          </button>
        </div>

        {pull ? (
          <BrandPicker
            pull={pull}
            color={draft.color} onColor={(v) => edit({ color: v })}
            logo={draft.logo} onLogo={(v) => edit({ logo: v })}
            photo={draft.brand.photos?.[0] ?? null}
            onPhoto={(v) => edit({ brand: { photos: v
              ? [v, ...(draft.brand.photos ?? []).filter((x) => x !== v)]
              : (draft.brand.photos ?? []).slice(1) } })}
          />
        ) : (
          <div className="flex items-center gap-3">
            {draft.logo
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={draft.logo} alt="" style={{ maxHeight: 40, maxWidth: 160, objectFit: "contain" }} />
              : <span className="text-xs" style={{ color: MUTED }}>No logo yet, so the page shows their name as text.</span>}
            {draft.color && <span className="w-8 h-8 rounded-lg border shrink-0" style={{ background: draft.color, borderColor: LINE }} />}
          </div>
        )}
        <p className="text-xs mt-3" style={{ color: FAINT }}>
          Remember to Save below after picking.
        </p>
      </div>

      {/* Info sessions, produced from the record */}
      <div className="rounded-2xl border p-5 mb-4" style={{ borderColor: LINE, background: "#fff" }}>
        <div className="flex items-center gap-2 mb-1">
          <CalendarPlus size={15} style={{ color: GREEN }} />
          <p className="text-sm font-semibold" style={{ color: INK }}>Info sessions</p>
        </div>
        <p className="text-xs mb-4" style={{ color: MUTED }}>
          These become ordinary CRM events, so registration, reminders and follow-up all work as they already do.
          The landing page names the dates and links the button.
        </p>

        {data.sessions.length > 0 && (
          <div className="space-y-2 mb-4">
            {data.sessions.map((s) => (
              <div key={s.id} className="flex items-center gap-3 p-3 rounded-xl" style={{ background: SURFACE }}>
                <div className="flex-1 min-w-0">
                  <p className="text-sm truncate" style={{ color: INK }}>
                    {new Date(s.startsAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                  </p>
                  <code className="text-xs" style={{ color: FAINT }}>{s.slug}</code>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full shrink-0" style={{ background: TINT, color: GREEN }}>
                  {s._count.registrations} registered
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-2">
          {dates.map((d, i) => (
            <div key={i} className="flex gap-2">
              <input style={field} type="datetime-local" value={d}
                onChange={(e) => setDates((xs) => xs.map((x, j) => (j === i ? e.target.value : x)))} />
              {dates.length > 1 && (
                <button onClick={() => setDates((xs) => xs.filter((_, j) => j !== i))}
                  className="px-3 rounded-xl border shrink-0 hover:bg-slate-50" style={{ borderColor: LINE, color: FAINT }}>
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          ))}
          <button onClick={() => setDates((xs) => [...xs, ""])}
            className="inline-flex items-center gap-1.5 text-xs font-semibold" style={{ color: GREEN }}>
            <Plus size={13} /> Another date
          </button>
          <input style={{ ...field, marginTop: 8 }} value={meetingUrl} placeholder="Zoom link (optional, can be added later)"
            onChange={(e) => setMeetingUrl(e.target.value)} />
          <button onClick={() => void schedule()} disabled={scheduling}
            className="w-full py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-60 mt-1" style={{ background: GREEN }}>
            {scheduling ? "Scheduling…" : "Schedule these sessions"}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border p-4 mb-4 flex items-start gap-2.5" style={{ borderColor: "#f0d9c0", background: "#fdf6ec" }}>
          <TriangleAlert size={16} style={{ color: WARN }} className="shrink-0 mt-0.5" />
          <p className="text-sm" style={{ color: "#7c4a07" }}>{error}</p>
        </div>
      )}

      {/* Co-branded emails. A transfer, not a sync: see the partner route for why. */}
      <div className="rounded-2xl border p-5 mb-4" style={{ borderColor: LINE, background: "#fff" }}>
        <div className="flex items-center gap-2 mb-1">
          <Mail size={15} style={{ color: GREEN }} />
          <p className="text-sm font-semibold" style={{ color: INK }}>Co-branded emails</p>
        </div>
        <p className="text-xs mb-4" style={{ color: MUTED }}>
          The brand kit keeps its partners in your browser, so nothing here can write to it directly.
          These are the three things its &ldquo;Add partner&rdquo; form asks for, taken from this record so
          you are not pulling the same brand twice.
        </p>

        <div className="space-y-2">
          {([
            ["Name", draft.name],
            ["Colour", draft.color ?? "not picked yet"],
            ["Logo already shows the name", draft.logoHasName ? "Yes" : "No"],
          ] as const).map(([k, v]) => (
            <div key={k} className="flex items-center gap-3 p-3 rounded-xl" style={{ background: SURFACE }}>
              <span className="text-xs font-semibold w-48 shrink-0" style={{ color: MUTED }}>{k}</span>
              <span className="text-sm flex-1 truncate" style={{ color: INK }}>{v}</span>
              <button type="button" onClick={() => copy(k, String(v))}
                className="inline-flex items-center gap-1 text-xs font-semibold shrink-0"
                style={{ color: copied === k ? GREEN : FAINT }}>
                {copied === k ? <Check size={12} /> : <Copy size={12} />}
                {copied === k ? "Copied" : "Copy"}
              </button>
            </div>
          ))}
        </div>

        <button type="button" onClick={downloadLogo} disabled={!draft.logo}
          className="w-full py-2.5 rounded-xl text-sm font-semibold border mt-3 disabled:opacity-50 hover:bg-slate-50"
          style={{ borderColor: LINE, color: INK }}>
          {draft.logo ? "Download the logo to upload there" : "Pick a logo first"}
        </button>
      </div>

      {/* Read the values back, then look at the page, then publish. In that
          order on purpose: the checklist catches what is wrong, the preview
          catches what looks wrong, and neither is any use after the fact. */}
      {draft && <SchoolChecklist school={draft as School} />}

      <SchoolPreview slug={slug} version={previewVersion} />

      {/* Publishing, refused while a fact is missing */}
      <div className="rounded-2xl border p-5" style={{ borderColor: LINE, background: ready ? TINT : SURFACE }}>
        <div className="flex items-center gap-2 mb-1">
          <Globe size={15} style={{ color: ready ? GREEN : FAINT }} />
          <p className="text-sm font-semibold" style={{ color: INK }}>
            {data.publishedAt ? "Published" : ready ? "Ready to publish" : `Waiting on ${data.missing.length} facts`}
          </p>
        </div>
        <p className="text-xs mb-4" style={{ color: MUTED }}>
          {data.publishedAt
            ? <>Live at <code>/{data.slug}</code>. Still out of search on purpose, so the school decides when it is announced.</>
            : <>Nobody can reach <code>/{data.slug}</code> yet. It returns a 404 until you publish, so an unfinished page cannot be found by guessing the address. The preview above is the way to see it meanwhile.</>}
        </p>
        <button onClick={() => void save(!data.publishedAt)} disabled={saving || (!ready && !data.publishedAt)}
          className="px-5 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50"
          style={data.publishedAt
            ? { border: `1px solid ${LINE}`, color: INK, background: "#fff" }
            : { background: GREEN, color: "#fff" }}>
          {data.publishedAt ? "Unpublish" : "Publish"}
        </button>
      </div>
    </div>
  );
}
