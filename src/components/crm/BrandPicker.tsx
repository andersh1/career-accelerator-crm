"use client";

/**
 * Choose a school's brand from what its website gave us.
 *
 * Everything here is a GUESS shown for confirmation. The extractor ranks a
 * site's colours by how it uses them and collects anything logo-shaped, which
 * is good enough to put candidates in front of a person and not good enough to
 * paint a university's co-branded page unattended. Nothing is applied until
 * it is clicked.
 *
 * Two deliberate differences in how logos and photos are handled:
 *
 * A LOGO IS COPIED. Clicking one fetches it and stores a data: URL, so the
 * partner page holds its own copy. Hotlinking a university's logo breaks the
 * day they redesign or turn on hotlink protection, and it breaks silently:
 * the page still returns 200, with a blank where the partner's mark should be.
 *
 * A PHOTO IS LINKED. We have no permission to copy a school's photography, so
 * the page points at theirs and the panel says so out loud. Permission is a
 * conversation with the university, not a default in a form.
 */

import { useState } from "react";
import { Loader2, Check, ImageOff } from "lucide-react";

const INK = "#14211f";
const MUTED = "#5a6663";
const FAINT = "#949598";
const LINE = "#e4e0d6";
const GREEN = "#086c64";
const WARN = "#b45309";

export interface BrandPull {
  url: string;
  name: string;
  colors: { brand: { hex: string }[] };
  themeColor: string | null;
  headingFont: string | null;
  bodyFont: string | null;
  logos: { src: string; kind: string }[];
  photos: { src: string; alt: string }[];
  style: { buttonColor: string | null; radius: string | null; uppercaseHeadings: boolean };
  notes?: string[];
}

/** Render someone else's image through our own proxy, with its SSRF guards. */
export const proxied = (src: string) =>
  `/api/crm/schools/brand?img=${encodeURIComponent(src)}`;

const Label = ({ children }: { children: React.ReactNode }) => (
  <p className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: FAINT }}>{children}</p>
);

export default function BrandPicker({
  pull, color, onColor, logo, onLogo, photo, onPhoto,
}: {
  pull: BrandPull;
  color: string | null; onColor: (v: string | null) => void;
  logo: string | null; onLogo: (v: string | null) => void;
  photo: string | null; onPhoto: (v: string | null) => void;
}) {
  const [capturing, setCapturing] = useState<string | null>(null);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [broken, setBroken] = useState<Set<string>>(new Set());

  const markBroken = (src: string) => setBroken((s) => new Set(s).add(src));

  async function pickLogo(src: string) {
    setCapturing(src); setCaptureError(null);
    try {
      const res = await fetch("/api/crm/schools/brand/capture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: src }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "Could not take a copy of that.");
      onLogo(d.dataUrl);
    } catch (e) {
      setCaptureError(e instanceof Error ? e.message : "Could not take a copy of that.");
    } finally {
      setCapturing(null);
    }
  }

  const usableLogos = pull.logos.filter((l) => !broken.has(l.src));
  const usablePhotos = pull.photos.filter((p) => !broken.has(p.src));

  return (
    <div className="space-y-5">
      {/* Colour */}
      <div>
        <Label>Brand colour · pick the one they lead with</Label>
        <div className="flex flex-wrap gap-2">
          {pull.colors.brand.slice(0, 8).map((c) => (
            <button key={c.hex} type="button" onClick={() => onColor(c.hex)} title={c.hex}
              className="w-11 h-11 rounded-xl border-2 transition-all"
              style={{ background: c.hex, borderColor: color === c.hex ? INK : "transparent",
                       transform: color === c.hex ? "scale(1.06)" : undefined }} />
          ))}
        </div>
        <p className="text-xs mt-2" style={{ color: color ? MUTED : WARN }}>
          {color ? `Leading with ${color}.` : "Nothing picked yet, so the page falls back to Vantage green."}
        </p>
      </div>

      {/* Logo */}
      <div>
        <Label>Logo · the page shows their name as text until one is picked</Label>
        {usableLogos.length === 0 ? (
          <p className="text-xs flex items-center gap-1.5" style={{ color: MUTED }}>
            <ImageOff size={13} /> Nothing logo-shaped on their site. Paste a direct link in the Logo URL field.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {usableLogos.slice(0, 8).map((l) => {
              const busy = capturing === l.src;
              return (
                <button key={l.src} type="button" onClick={() => void pickLogo(l.src)} disabled={busy} title={l.kind}
                  className="relative w-28 h-16 rounded-xl border-2 flex items-center justify-center p-2 transition-all disabled:opacity-60"
                  // Mid grey, not white: plenty of university logos are white
                  // for use on a dark header and would be invisible on white.
                  style={{ background: "#d8d6d0", borderColor: "transparent" }}>
                  {busy
                    ? <Loader2 size={16} className="animate-spin" style={{ color: INK }} />
                    /* eslint-disable-next-line @next/next/no-img-element */
                    : <img src={proxied(l.src)} alt={l.kind} onError={() => markBroken(l.src)}
                        style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />}
                </button>
              );
            })}
          </div>
        )}

        {logo && (
          <div className="flex items-center gap-3 mt-3 p-3 rounded-xl" style={{ background: "#d8d6d0" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo} alt="Chosen logo" style={{ maxHeight: 44, maxWidth: 180, objectFit: "contain" }} />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold flex items-center gap-1.5" style={{ color: GREEN }}>
                <Check size={13} /> Copied, so the page does not depend on their server.
              </p>
            </div>
            <button type="button" onClick={() => onLogo(null)}
              className="text-xs font-semibold shrink-0" style={{ color: MUTED }}>Clear</button>
          </div>
        )}
        {captureError && <p className="text-xs mt-2" style={{ color: WARN }}>{captureError}</p>}
      </div>

      {/* Hero photo */}
      <div>
        <Label>Hero photo · optional</Label>
        {usablePhotos.length === 0 ? (
          <p className="text-xs" style={{ color: MUTED }}>No usable photos found on their site.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {usablePhotos.slice(0, 8).map((p) => (
              <button key={p.src} type="button" onClick={() => onPhoto(photo === p.src ? null : p.src)}
                className="w-28 h-20 rounded-xl border-2 overflow-hidden transition-all"
                style={{ borderColor: photo === p.src ? INK : "transparent",
                         transform: photo === p.src ? "scale(1.04)" : undefined }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={proxied(p.src)} alt={p.alt} onError={() => markBroken(p.src)}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              </button>
            ))}
          </div>
        )}
        <p className="text-xs mt-2" style={{ color: MUTED }}>
          Photos stay linked to their site, never copied. Get their sign-off before the page goes live.
        </p>
      </div>

      {/* What else the pull found */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
        <div>
          <Label>Type</Label>
          <p className="text-sm" style={{ color: INK }}>{pull.headingFont ?? "not found"}</p>
          <p className="text-xs" style={{ color: MUTED }}>body: {pull.bodyFont ?? "not found"}</p>
        </div>
        <div>
          <Label>Read from</Label>
          <p className="text-sm break-all" style={{ color: INK }}>{pull.url}</p>
        </div>
      </div>
      {pull.notes && pull.notes.length > 0 && (
        <p className="text-xs" style={{ color: MUTED }}>{pull.notes.join(" · ")}</p>
      )}
    </div>
  );
}
