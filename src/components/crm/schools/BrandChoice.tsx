"use client";
/* eslint-disable @next/next/no-img-element */

import { useMemo, useRef, useState } from "react";
import { Loader2, Upload } from "lucide-react";
import { api, Btn, C, Input, Note, post } from "./ui";

/**
 * Logo, colors and main photo, picked from what the school's website gave us.
 *
 * A logo is COPIED into the record, so the page cannot lose it when the school
 * redesigns. A school's photo is only linked, because we have no right to copy
 * it; ours are always safe to use.
 */
export interface Pull {
  url: string; officialName: string | null;
  colors: { brand: { hex: string }[] };
  headingFont: string | null; bodyFont: string | null;
  logos: { src: string; kind: string }[]; photos: { src: string; alt: string }[];
  style: { buttonColor: string | null; radius: string | null; uppercaseHeadings: boolean };
  notes?: string[];
}
export interface Choice { logo: string | null; color: string | null; accent: string | null; photo: string | null }

const proxied = (src: string) => `/api/crm/schools/brand?img=${encodeURIComponent(src)}`;
const LMS = (process.env.NEXT_PUBLIC_LMS_BASE_URL ?? "https://lms.vantagecareer.co").replace(/\/$/, "");
const OURS = [["students-table", "Students at a table"], ["study-group", "Study group"], ["students-sunset", "Students outside"], ["campus", "Campus at sunset"]]
  .map(([f, alt]) => ({ src: `/partner/photos/${f}.jpg`, alt }));
export const photoSrc = (p: string) => (p.startsWith("/") ? `${LMS}${p}` : proxied(p));

export const captureLogo = (url: string) => api<{ dataUrl: string }>("/api/crm/schools/brand/capture", post({ url })).then((d) => d.dataUrl);

const Head = ({ children }: { children: React.ReactNode }) => <p className="text-[13px] font-semibold mb-2" style={{ color: C.ink }}>{children}</p>;

export default function BrandChoice({ pull, palette, value, onChange }: { pull: Pull | null; palette: string[]; value: Choice; onChange: (p: Partial<Choice>) => void }) {
  // A site usually offers the same square icon in several sizes. One is plenty.
  const logos = (pull?.logos ?? []).filter((l, i, all) => !/icon/i.test(l.kind) || all.findIndex((x) => /icon/i.test(x.kind)) === i);
  const [broken, setBroken] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const drop = (s: string) => setBroken((b) => new Set(b).add(s));

  const photos = useMemo(() => {
    const theirs = (pull?.photos ?? []).filter((p) => /^https:\/\/.+\.(jpe?g|png|webp)(\?|$)/i.test(p.src) && !/headshot|spotlight|faculty|staff|%20\+|icon|logo/i.test(p.src));
    if (value.photo && !value.photo.startsWith("/") && !theirs.some((t) => t.src === value.photo)) theirs.unshift({ src: value.photo, alt: "Current photo" });
    return [...theirs.slice(0, 6), ...OURS];
  }, [pull, value.photo]);

  async function take(src: string) {
    setBusy(src); setError("");
    try { onChange({ logo: await captureLogo(src) }); } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  }
  function upload(f: File | undefined) {
    if (!f) return;
    if (f.size > 250_000) return setError("That file is over 250 KB. Export a smaller one.");
    const r = new FileReader();
    r.onload = () => { setError(""); onChange({ logo: String(r.result) }); };
    r.readAsDataURL(f);
  }

  const Swatches = ({ k, label }: { k: "color" | "accent"; label: string }) => (
    <div>
      <p className="text-xs mb-1.5" style={{ color: C.muted }}>{label}</p>
      <div className="flex flex-wrap items-center gap-2">
        {palette.slice(0, 7).map((h) => (
          <button key={h} type="button" onClick={() => onChange({ [k]: h })} aria-label={`${label} ${h}`} aria-pressed={value[k]?.toLowerCase() === h.toLowerCase()}
            className="w-9 h-9 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-600"
            style={{ background: h, boxShadow: value[k]?.toLowerCase() === h.toLowerCase() ? `0 0 0 2px #fff, 0 0 0 4px ${C.ink}` : "inset 0 0 0 1px rgba(0,0,0,.14)" }} />
        ))}
        <Input aria-label={`${label}, as a hex code`} key={value[k] ?? "none"} defaultValue={value[k] ?? ""} placeholder="#1c2b48" style={{ width: 104 }}
          onBlur={(e) => { const v = e.target.value.trim(); if (/^#[0-9a-f]{6}$/i.test(v)) onChange({ [k]: v.toLowerCase() }); else e.target.value = value[k] ?? ""; }} />
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <div data-field="logo">
        <Head>Logo</Head>
        <div className="flex flex-wrap gap-2 items-center">
          {value.logo && (
            <span className="h-16 px-4 rounded-lg grid place-items-center bg-white" style={{ boxShadow: `0 0 0 2px ${C.green}` }}><img src={value.logo} alt="The logo in use" style={{ maxHeight: 44, maxWidth: 150 }} /></span>
          )}
          {logos.filter((l) => !broken.has(l.src)).slice(0, 5).map((l) => (
            <button key={l.src} type="button" onClick={() => void take(l.src)} disabled={busy !== null} title={l.kind} aria-label={`Use this logo: ${l.kind}`}
              className="h-16 w-24 p-2 rounded-lg grid place-items-center" style={{ background: "#d5d3cc" }}>
              {busy === l.src ? <Loader2 size={16} className="animate-spin" /> : <img src={proxied(l.src)} alt="" onError={() => drop(l.src)} style={{ maxWidth: "100%", maxHeight: 48, objectFit: "contain" }} />}
            </button>
          ))}
          <Btn onClick={() => file.current?.click()}><Upload size={14} /> Upload</Btn>
          <input ref={file} type="file" accept="image/png,image/svg+xml,image/jpeg,image/webp" hidden onChange={(e) => upload(e.target.files?.[0])} />
        </div>
        {error && <div className="mt-2"><Note tone="red">{error}</Note></div>}
      </div>

      <div data-field="color" className="space-y-3">
        <Head>Colors</Head>
        <Swatches k="color" label="Main: buttons, headings, closing band" />
        <Swatches k="accent" label="Accent: thin rules and small touches" />
      </div>

      <div data-field="photo">
        <Head>Main photo</Head>
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
          {photos.filter((p) => !broken.has(p.src)).map((p) => {
            const on = value.photo === p.src;
            return (
              <button key={p.src} type="button" onClick={() => onChange({ photo: p.src })} aria-pressed={on} aria-label={p.alt || "Photo from their website"}
                className="relative rounded-lg overflow-hidden" style={{ aspectRatio: "4/3", boxShadow: on ? `0 0 0 2px #fff, 0 0 0 4px ${C.ink}` : "none" }}>
                <img src={photoSrc(p.src)} alt="" onError={() => drop(p.src)} className="w-full h-full object-cover" />
                {p.src.startsWith("/") && <span className="absolute left-1 bottom-1 text-[11px] font-semibold px-1.5 rounded bg-white/90" style={{ color: C.ink }}>Ours</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
