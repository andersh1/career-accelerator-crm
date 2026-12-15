"use client";

/**
 * Add a school: paste their website, check what we found, build.
 *
 * The website comes first because it can answer most of the form. Nothing is
 * created until a person has looked at the result and pressed the button, and
 * the name comes from the school's own site so nobody has to type it.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import { shorten, slugify, suggestAccent } from "@/lib/school";
import BrandChoice, { captureLogo, type Choice, type Pull } from "@/components/crm/schools/BrandChoice";
import { api, Btn, C, Input, inputClass, Note, post } from "@/components/crm/schools/ui";

/** The terms someone could plausibly be setting up: the next five from today. */
function terms(now = new Date()): string[] {
  const y = now.getFullYear(), m = now.getMonth();
  const all = [0, 1, 2].flatMap((d) => [{ t: `Spring ${y + d}`, at: new Date(y + d, 0, 10) }, { t: `Summer ${y + d}`, at: new Date(y + d, 4, 20) }, { t: `Fall ${y + d}`, at: new Date(y + d, 7, 25) }]);
  return all.filter((x) => x.at > new Date(y, m, now.getDate())).slice(0, 5).map((x) => x.t);
}

export default function NewSchool() {
  const router = useRouter();
  const [site, setSite] = useState("");
  const [busy, setBusy] = useState<"" | "reading" | "building">("");
  const [error, setError] = useState("");
  const [pull, setPull] = useState<Pull | null>(null);
  const [form, setForm] = useState({ name: "", shortName: "", collegeName: "", termLabel: terms()[1] ?? "", slug: "" });
  const [brand, setBrand] = useState<Choice>({ logo: null, color: null, accent: null, photo: "/partner/photos/students-table.jpg" });
  const set = (p: Partial<typeof form>) => setForm((f) => ({ ...f, ...p }));

  async function read(e: React.FormEvent) {
    e.preventDefault();
    setBusy("reading"); setError("");
    try {
      const d = await api<Pull>(`/api/crm/schools/brand?url=${encodeURIComponent(site.trim())}`);
      const name = d.officialName ?? "";
      const color = d.style.buttonColor ?? d.colors.brand[0]?.hex ?? null;
      setForm((f) => ({ ...f, name, shortName: name ? shorten(name) : "", slug: slugify(name) }));
      const logo = await (d.logos[0] ? captureLogo((d.logos.find((l) => /page|header/i.test(l.kind)) ?? d.logos[0]).src).catch(() => null) : null);
      setBrand((b) => ({ ...b, logo, color, accent: suggestAccent(d.colors.brand.map((c) => c.hex), color) }));
      setPull(d);
    } catch (err) { setError((err as Error).message); } finally { setBusy(""); }
  }

  async function build() {
    setBusy("building"); setError("");
    try {
      const { slug } = await api<{ slug: string }>("/api/crm/schools", post({
        ...form, ...brand,
        brand: pull ? { website: pull.url, officialName: pull.officialName, palette: pull.colors.brand.map((c) => c.hex).slice(0, 8), headingFont: pull.headingFont, bodyFont: pull.bodyFont, photos: pull.photos.map((p) => p.src).slice(0, 12), style: pull.style, pulledAt: Date.now() } : {},
      }));
      router.push(`/schools/${slug}`);
    } catch (err) { setError((err as Error).message); setBusy(""); }
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8">
      <Link href="/schools" className="inline-flex items-center gap-1.5 text-sm mb-6" style={{ color: C.muted }}><ArrowLeft size={14} /> Schools</Link>
      <h1 className="text-2xl font-bold" style={{ color: C.ink }}>{pull ? "Is this them?" : "Add a school"}</h1>
      <p className="text-sm mt-1 mb-6" style={{ color: C.muted }}>
        {pull ? "Read from their website. Fix anything that is off, then build." : "Start with their website. We read the name, logo, colors and photos from it."}
      </p>

      {!pull && (
        <form onSubmit={read} className="rounded-2xl border bg-white p-5" style={{ borderColor: C.line }}>
          <label className="text-sm font-semibold" style={{ color: C.ink }} htmlFor="site">Their website</label>
          <div className="flex gap-2 mt-2">
            <Input id="site" autoFocus required value={site} onChange={(e) => setSite(e.target.value)} placeholder="newhaven.edu" inputMode="url" autoCapitalize="none" spellCheck={false} />
            <Btn kind="main" type="submit" disabled={busy !== "" || !site.trim()}>{busy ? <><Loader2 size={15} className="animate-spin" /> Reading</> : <>Read it <ArrowRight size={15} /></>}</Btn>
          </div>
          {error && <div className="mt-3 space-y-2"><Note tone="red">{error}</Note>
            <Btn kind="quiet" onClick={() => setPull({ url: site, officialName: null, colors: { brand: [] }, headingFont: null, bodyFont: null, logos: [], photos: [], style: { buttonColor: null, radius: null, uppercaseHeadings: false } })}>Fill it in by hand instead</Btn></div>}
        </form>
      )}

      {pull && (
        <div className="rounded-2xl border bg-white p-5 space-y-5" style={{ borderColor: C.line }}>
          {!pull.officialName && <Note>We could not find their name on the page. Copy it from their site so it is exact.</Note>}
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="text-[13px] font-semibold sm:col-span-2" style={{ color: C.ink }}>Full name
              <Input className="mt-1.5 font-normal" value={form.name} onChange={(e) => set({ name: e.target.value, shortName: shorten(e.target.value), slug: slugify(e.target.value) })} /></label>
            <label className="text-[13px] font-semibold" style={{ color: C.ink }}>Short name
              <Input className="mt-1.5 font-normal" value={form.shortName} onChange={(e) => set({ shortName: e.target.value })} /></label>
            <label className="text-[13px] font-semibold" style={{ color: C.ink }}>College or department
              <Input className="mt-1.5 font-normal" value={form.collegeName} onChange={(e) => set({ collegeName: e.target.value })} placeholder="Optional" /></label>
            <label className="text-[13px] font-semibold" style={{ color: C.ink }}>Term
              <select className={`${inputClass} mt-1.5 font-normal`} style={{ borderColor: "#cfcabd" }} value={form.termLabel} onChange={(e) => set({ termLabel: e.target.value })}>{terms().map((t) => <option key={t}>{t}</option>)}</select></label>
            <label className="text-[13px] font-semibold" style={{ color: C.ink }}>Page address
              <span className="flex items-center mt-1.5 font-normal"><span className="text-sm pr-1" style={{ color: C.muted }}>vantagecareer.co/</span>
                <Input value={form.slug} onChange={(e) => set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} /></span></label>
          </div>
          <hr style={{ borderColor: C.line }} />
          <BrandChoice pull={pull} palette={pull.colors.brand.map((c) => c.hex)} value={brand} onChange={(p) => setBrand((b) => ({ ...b, ...p }))} />
          {error && <Note tone="red">{error}</Note>}
          <div className="flex items-center gap-3">
            <Btn kind="main" onClick={() => void build()} disabled={busy !== "" || !form.name.trim() || !form.slug}>{busy ? <><Loader2 size={15} className="animate-spin" /> Building</> : <>Build the draft <ArrowRight size={15} /></>}</Btn>
            <p className="text-[13px]" style={{ color: C.muted }}>Only we can see a draft.</p>
          </div>
        </div>
      )}
    </div>
  );
}
