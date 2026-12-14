"use client";

/**
 * Add a university partner: name, website, term, one button.
 *
 * The shape of this page is the point. The brand pull is a GUESS, shown for
 * confirmation, never applied silently. The colour in particular has to be
 * clicked: the pull ranks a site's colours by how it uses them, which is good
 * enough to put three swatches in front of a person and not good enough to
 * paint a university's co-branded page with. Everything the pull cannot know
 * stays empty and comes back as the ask list after saving.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2, Check, Download, Building2, TriangleAlert } from "lucide-react";
import { schoolFromBrandPull, slugify, type BrandPull, type School } from "@/lib/school";

const INK = "#14211f";
const MUTED = "#5a6663";
const FAINT = "#949598";
const LINE = "#e4e0d6";
const GREEN = "#086c64";
const TINT = "#edf5f4";
const SURFACE = "#f1efe8";

type Pull = BrandPull & {
  name: string;
  fonts: { name: string; google: boolean }[];
  notes: string[];
};

export default function NewSchoolPage() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [website, setWebsite] = useState("");
  const [collegeName, setCollegeName] = useState("");
  const [termLabel, setTermLabel] = useState("");
  const [slug, setSlug] = useState("");

  const [pull, setPull] = useState<Pull | null>(null);
  const [color, setColor] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ slug: string; missing: { label: string; owner: string }[] } | null>(null);

  const effectiveSlug = slug.trim() || (name.trim() ? slugify(name) : "");

  async function pullBrand() {
    if (!website.trim()) return setError("Add the school's website first.");
    setPulling(true);
    setError(null);
    try {
      const res = await fetch(`/api/crm/schools/brand?url=${encodeURIComponent(website.trim())}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not read that site.");
      setPull(data);
      // A site's declared theme colour is the strongest single signal, so it is
      // pre-selected. It still shows as a choice, and it is still confirmed by
      // saving rather than assumed.
      setColor(data.themeColor ?? null);
      if (!name.trim() && data.name && data.name.toLowerCase() !== "home") setName(data.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read that site.");
      setPull(null);
    } finally {
      setPulling(false);
    }
  }

  async function save() {
    if (!name.trim()) return setError("Add the school's name.");
    if (!termLabel.trim()) return setError("Add the term, for example Summer 2027.");
    setSaving(true);
    setError(null);
    try {
      const profile: School = {
        ...schoolFromBrandPull(
          { name, collegeName: collegeName || null, termLabel, slug: effectiveSlug },
          pull,
        ),
        color,
      };
      const res = await fetch("/api/crm/schools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not save.");
      setDone({ slug: data.slug, missing: data.missing ?? [] });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  if (done) {
    const theirs = done.missing.filter((m) => m.owner === "school");
    const ours = done.missing.filter((m) => m.owner !== "school");
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16">
        <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-5" style={{ background: TINT }}>
          <Check size={28} style={{ color: GREEN }} />
        </div>
        <h1 className="text-2xl font-bold mb-1 text-center" style={{ color: INK }}>{name} is set up.</h1>
        <p className="text-sm mb-8 text-center" style={{ color: MUTED }}>
          Their page will be served at <code>/{done.slug}</code> once these are filled in.
        </p>

        {theirs.length > 0 && (
          <div className="rounded-2xl border p-5 mb-4" style={{ borderColor: LINE, background: "#fff" }}>
            <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: FAINT }}>
              Ask {name} for
            </p>
            <ul className="space-y-1.5">
              {theirs.map((m) => (
                <li key={m.label} className="text-sm" style={{ color: INK }}>· {m.label}</li>
              ))}
            </ul>
          </div>
        )}

        {ours.length > 0 && (
          <div className="rounded-2xl border p-5 mb-6" style={{ borderColor: LINE, background: SURFACE }}>
            <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: FAINT }}>Ours to do</p>
            <ul className="space-y-1.5">
              {ours.map((m) => (
                <li key={m.label} className="text-sm" style={{ color: INK }}>· {m.label}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex gap-3">
          <button onClick={() => router.push("/schools")}
            className="flex-1 py-3 rounded-xl text-sm font-semibold text-white" style={{ background: GREEN }}>
            All schools
          </button>
          <button onClick={() => { setDone(null); setPull(null); setName(""); setWebsite(""); setCollegeName(""); setSlug(""); setColor(null); }}
            className="flex-1 py-3 rounded-xl text-sm font-semibold border hover:bg-slate-50" style={{ borderColor: LINE, color: INK }}>
            Add another
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8">
      <Link href="/schools" className="inline-flex items-center gap-1.5 text-sm mb-6" style={{ color: MUTED }}>
        <ArrowLeft size={15} /> Schools
      </Link>

      <h1 className="text-2xl font-bold mb-1" style={{ color: INK }}>Add a school</h1>
      <p className="text-sm mb-6" style={{ color: MUTED }}>
        Their name and their website. Everything we can read from the site is read once and shown for you to confirm.
      </p>

      <div className="rounded-2xl border p-5 space-y-4 mb-4" style={{ borderColor: LINE, background: "#fff" }}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: INK }}>School name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="University of New Haven"
              className="w-full px-3 py-2.5 text-sm rounded-xl border outline-none" style={{ borderColor: LINE }} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: INK }}>Term</label>
            <input value={termLabel} onChange={(e) => setTermLabel(e.target.value)} placeholder="Summer 2027"
              className="w-full px-3 py-2.5 text-sm rounded-xl border outline-none" style={{ borderColor: LINE }} />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1" style={{ color: INK }}>Website</label>
          <div className="flex gap-2">
            <input value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="newhaven.edu"
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void pullBrand(); } }}
              className="flex-1 px-3 py-2.5 text-sm rounded-xl border outline-none" style={{ borderColor: LINE }} />
            <button onClick={() => void pullBrand()} disabled={pulling}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white shrink-0 disabled:opacity-60"
              style={{ background: GREEN }}>
              {pulling ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
              {pulling ? "Reading…" : "Pull brand"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: INK }}>
              College <span style={{ color: FAINT }}>optional</span>
            </label>
            <input value={collegeName} onChange={(e) => setCollegeName(e.target.value)} placeholder="Pompea College of Business"
              className="w-full px-3 py-2.5 text-sm rounded-xl border outline-none" style={{ borderColor: LINE }} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: INK }}>Page path</label>
            <div className="flex items-center rounded-xl border overflow-hidden" style={{ borderColor: LINE }}>
              <span className="px-3 py-2.5 text-xs shrink-0 border-r" style={{ color: FAINT, borderColor: LINE, background: SURFACE }}>/</span>
              <input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder={effectiveSlug || "newhaven"}
                className="flex-1 px-3 py-2.5 text-sm outline-none" />
            </div>
          </div>
        </div>
      </div>

      {pull && (
        <div className="rounded-2xl border p-5 space-y-5 mb-4" style={{ borderColor: LINE, background: "#fff" }}>
          <div className="flex items-center gap-2">
            <Building2 size={15} style={{ color: GREEN }} />
            <p className="text-sm font-semibold" style={{ color: INK }}>What their site says</p>
          </div>

          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: FAINT }}>
              Brand colour · pick the one they lead with
            </p>
            <div className="flex flex-wrap gap-2">
              {pull.colors.brand.slice(0, 8).map((c) => (
                <button key={c.hex} onClick={() => setColor(c.hex)} title={c.hex}
                  className="w-11 h-11 rounded-xl border-2 transition-all"
                  style={{ background: c.hex, borderColor: color === c.hex ? INK : "transparent", transform: color === c.hex ? "scale(1.06)" : undefined }} />
              ))}
            </div>
            <p className="text-xs mt-2" style={{ color: color ? MUTED : "#b45309" }}>
              {color ? `Leading with ${color}.` : "Nothing picked yet, so the page falls back to Vantage green."}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest mb-1.5" style={{ color: FAINT }}>Type</p>
              <p className="text-sm" style={{ color: INK }}>{pull.headingFont ?? "not found"}</p>
              <p className="text-xs" style={{ color: MUTED }}>body: {pull.bodyFont ?? "not found"}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest mb-1.5" style={{ color: FAINT }}>Found</p>
              <p className="text-sm" style={{ color: INK }}>{pull.logos.length} logo candidates, {pull.photos.length} photos</p>
              <p className="text-xs" style={{ color: MUTED }}>
                Photos stay linked to their site, never copied, until we have written permission.
              </p>
            </div>
          </div>

          {pull.notes?.length > 0 && (
            <p className="text-xs" style={{ color: MUTED }}>{pull.notes.join(" · ")}</p>
          )}
        </div>
      )}

      {error && (
        <div className="rounded-2xl border p-4 mb-4 flex items-start gap-2.5" style={{ borderColor: "#f0d9c0", background: "#fdf6ec" }}>
          <TriangleAlert size={16} style={{ color: "#b45309" }} className="shrink-0 mt-0.5" />
          <p className="text-sm" style={{ color: "#7c4a07" }}>{error}</p>
        </div>
      )}

      <button onClick={() => void save()} disabled={saving || !name.trim() || !termLabel.trim()}
        className="w-full py-3 rounded-xl text-sm font-semibold text-white disabled:opacity-50"
        style={{ background: GREEN }}>
        {saving ? "Saving…" : `Create ${name.trim() || "school"}`}
      </button>
      <p className="text-xs mt-3 text-center" style={{ color: FAINT }}>
        You can save before the brand pull. Anything missing comes back as a list to chase.
      </p>
    </div>
  );
}
