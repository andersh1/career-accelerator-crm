"use client";

/**
 * Launch a course: pick the school, check what we found, build.
 *
 * It starts from the schools already in Organizations, because that is where
 * the contacts and the deal are, and because picking a name cannot misspell
 * it. Their website answers most of the rest. Nothing is created until a
 * person has looked at the result and pressed the button.
 */

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import { comingTerms, shorten, slugify, suggestAccent } from "@/lib/school";
import BrandChoice, { captureLogo, type Choice, type Pull } from "@/components/crm/launch/BrandChoice";
import { api, Btn, C, Input, inputClass, Note, post } from "@/components/crm/launch/ui";

interface Account { id: string; name: string; website: string | null; contacts: number; deals: number; slug: string | null }
const BLANK: Pull = { url: "", officialName: null, colors: { brand: [] }, headingFont: null, bodyFont: null, logos: [], style: { buttonColor: null, radius: null, uppercaseHeadings: false } };
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const same = (a: string, b: string) => a.toLowerCase().replace(/^the /, "").replace(/[^a-z0-9]/g, "") === b.toLowerCase().replace(/^the /, "").replace(/[^a-z0-9]/g, "");

export default function NewLaunch() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [who, setWho] = useState("");
  const [picked, setPicked] = useState<Account | null>(null);
  const [site, setSite] = useState("");
  const [busy, setBusy] = useState<"" | "reading" | "building">("");
  const [error, setError] = useState("");
  const [pull, setPull] = useState<Pull | null>(null);
  const [form, setForm] = useState({ name: "", shortName: "", collegeName: "", termLabel: comingTerms()[1] ?? "", slug: "" });
  const [brand, setBrand] = useState<Choice>({ logo: null, color: null, accent: null, photo: "/partner/photos/students-table.jpg" });
  const set = (p: Partial<typeof form>) => setForm((f) => ({ ...f, ...p }));

  useEffect(() => {
    api<Account[]>("/api/crm/schools/accounts").then((list) => {
      setAccounts(list);
      // Arriving from an organization or a deal: that school is already chosen.
      const q = new URLSearchParams(window.location.search);
      const from = list.find((a) => a.id === q.get("org") || (q.get("name") && same(a.name, q.get("name")!)));
      if (from) choose(from);
    }).catch((e) => setError(e.message));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const matches = useMemo(() => {
    const q = who.trim().toLowerCase();
    return accounts.filter((a) => a.name.toLowerCase().includes(q)).sort((a, b) => b.deals - a.deals || b.contacts - a.contacts || a.name.localeCompare(b.name)).slice(0, 7);
  }, [accounts, who]);

  function choose(a: Account) { setPicked(a); setWho(a.name); setSite(a.website ?? ""); setError(""); }

  async function read(e: React.FormEvent) {
    e.preventDefault();
    setBusy("reading"); setError("");
    try {
      const d = await api<Pull>(`/api/crm/schools/brand?url=${encodeURIComponent(site.trim())}`);
      const name = d.officialName ?? picked?.name ?? who.trim();
      const color = d.style.buttonColor ?? d.colors.brand[0]?.hex ?? null;
      setForm((f) => ({ ...f, name, shortName: shorten(name), slug: slugify(name) }));
      const logo = await (d.logos[0] ? captureLogo((d.logos.find((l) => /page|header/i.test(l.kind)) ?? d.logos[0]).src).catch(() => null) : null);
      setBrand((b) => ({ ...b, logo, color, accent: suggestAccent(d.colors.brand.map((c) => c.hex), color) }));
      setPull(d);
    } catch (err) { setError((err as Error).message); } finally { setBusy(""); }
  }

  function byHand() {
    const name = picked?.name ?? who.trim();
    set({ name, shortName: shorten(name), slug: slugify(name) });
    setPull({ ...BLANK, url: site });
  }

  async function build() {
    setBusy("building"); setError("");
    try {
      const { slug } = await api<{ slug: string }>("/api/crm/schools", post({
        ...form, ...brand, organizationId: picked?.id,
        brand: pull?.colors.brand.length || pull?.officialName ? { website: pull.url, officialName: pull.officialName, palette: pull.colors.brand.map((c) => c.hex).slice(0, 8), headingFont: pull.headingFont, bodyFont: pull.bodyFont, style: pull.style, pulledAt: Date.now() } : site ? { website: site } : {},
      }));
      router.push(`/partnerships/launch/${slug}`);
    } catch (err) { setError((err as Error).message); setBusy(""); }
  }

  const label = "text-[13px] font-semibold";
  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8">
      <Link href="/partnerships/launch" className="inline-flex items-center gap-1.5 text-sm mb-6" style={{ color: C.muted }}><ArrowLeft size={14} /> Course Launch</Link>
      <h1 className="text-2xl font-bold" style={{ color: C.ink }}>{pull ? "Does this look right?" : "Launch a course"}</h1>
      <p className="text-sm mt-1 mb-6" style={{ color: C.muted }}>{pull ? "Fix anything that is off, then build the draft." : "Pick the school. We read their name, logo and colors from their website."}</p>

      {!pull && (
        <form onSubmit={read} className="rounded-2xl border bg-white p-5 space-y-4" style={{ borderColor: C.line }}>
          <div>
            <label className={label} style={{ color: C.ink }} htmlFor="who">School</label>
            <Input id="who" className="mt-1.5" autoFocus autoComplete="off" required value={who} placeholder="Start typing a name" onChange={(e) => { setWho(e.target.value); if (picked) { setPicked(null); setSite(""); } }} />
            {!picked && matches.length > 0 && (
              <ul className="mt-2 rounded-xl border divide-y overflow-hidden" style={{ borderColor: C.line }}>
                {matches.map((a) => (
                  <li key={a.id} style={{ borderColor: C.line }}>
                    <button type="button" onClick={() => choose(a)} className="w-full flex items-center justify-between gap-3 px-3 min-h-[44px] text-left text-sm hover:bg-[#f8f6f1]">
                      <span className="font-semibold" style={{ color: C.ink }}>{a.name}</span>
                      <span className="text-[13px] shrink-0" style={{ color: C.muted }}>{a.slug ? "Already here" : [a.contacts ? plural(a.contacts, "contact") : "", a.deals ? plural(a.deals, "deal") : ""].filter(Boolean).join(", ")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {!picked && who.trim().length > 2 && accounts.length > 0 && matches.length === 0 && <p className="text-[13px] mt-2" style={{ color: C.muted }}>Not in Organizations yet. Carry on and we will add them.</p>}
          </div>
          {picked?.slug ? (
            <Note>{picked.name} already has a course here. <Link href={`/partnerships/launch/${picked.slug}`} className="font-semibold underline underline-offset-2">Open it</Link>. If they are renewing, you can start the next term from there.</Note>
          ) : (
            <div>
              <label className={label} style={{ color: C.ink }} htmlFor="site">Their website</label>
              <div className="flex gap-2 mt-1.5">
                <Input id="site" required value={site} onChange={(e) => setSite(e.target.value)} placeholder="newhaven.edu" inputMode="url" autoCapitalize="none" spellCheck={false} />
                <Btn kind="main" type="submit" disabled={busy !== "" || !site.trim() || !who.trim()}>{busy ? <><Loader2 size={15} className="animate-spin" /> Reading</> : <>Continue <ArrowRight size={15} /></>}</Btn>
              </div>
            </div>
          )}
          {error && <div className="space-y-2"><Note tone="red">{error}</Note>{who.trim() && <Btn kind="quiet" onClick={byHand}>Fill it in by hand instead</Btn>}</div>}
        </form>
      )}

      {pull && (
        <div className="rounded-2xl border bg-white p-5 space-y-5" style={{ borderColor: C.line }}>
          {picked && !same(picked.name, form.name) && <Note>This is filed under {picked.name}, with its contacts and deals. Their website calls them {form.name}.</Note>}
          <div className="grid sm:grid-cols-2 gap-4">
            <label className={`${label} sm:col-span-2`} style={{ color: C.ink }}>Full name
              <Input className="mt-1.5 font-normal" value={form.name} onChange={(e) => set({ name: e.target.value, shortName: shorten(e.target.value), slug: slugify(e.target.value) })} /></label>
            <label className={label} style={{ color: C.ink }}>Short name
              <Input className="mt-1.5 font-normal" value={form.shortName} onChange={(e) => set({ shortName: e.target.value })} /></label>
            <label className={label} style={{ color: C.ink }}>College or department
              <Input className="mt-1.5 font-normal" value={form.collegeName} onChange={(e) => set({ collegeName: e.target.value })} placeholder="Optional" /></label>
            <label className={label} style={{ color: C.ink }}>Term
              <select className={`${inputClass} mt-1.5 font-normal`} style={{ borderColor: "#cfcabd" }} value={form.termLabel} onChange={(e) => set({ termLabel: e.target.value })}>{comingTerms().map((t) => <option key={t}>{t}</option>)}</select></label>
            <label className={label} style={{ color: C.ink }}>Page address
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
