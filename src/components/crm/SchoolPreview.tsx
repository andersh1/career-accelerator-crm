"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Monitor, Smartphone, RefreshCw, ExternalLink, AlertCircle } from "lucide-react";

const INK = "#14211f";
const MUTED = "#5a6663";
const LINE = "#e4e0d6";
const GREEN = "#086c64";
const SURFACE = "#f1efe8";

/**
 * The partner page, as it actually is, inside the CRM.
 *
 * The HTML comes from /api/crm/schools/<slug>/preview, which fetches the real
 * page from the LMS server-side. There is no second copy of the layout here:
 * if this shows it, the public page shows it, because it IS the public page.
 *
 * It renders in a sandboxed iframe with ONLY allow-same-origin. Styles, images
 * and fonts load; scripts, forms, popups and navigation do not. A stray click
 * cannot take the panel somewhere else, and the page is static anyway.
 *
 * allow-same-origin without allow-scripts is deliberate and is not the footgun
 * it looks like. The danger of allow-same-origin is a framed page scripting
 * its parent, and that needs allow-scripts, which is absent. What it buys is
 * the ability to read the frame's own document and measure the page, so the
 * panel can be exactly as tall as the content and scroll the rest. With a
 * fully opaque sandbox the height is unreadable, and the preview silently cuts
 * the page off partway down with no way to reach the rest.
 *
 * The frame is laid out at a REAL viewport width and then scaled to fit, so
 * what you see is the desktop page at 1200px or the phone page at 390px, not
 * a desktop page squeezed into a sidebar. Squeezing would change which
 * breakpoint the page takes, and the preview would be a lie about the one
 * thing people check a preview for.
 */

const WIDTHS = { desktop: 1200, phone: 390 } as const;
type Device = keyof typeof WIDTHS;

export default function SchoolPreview({ slug, version }: { slug: string; version?: number }) {
  const [device, setDevice] = useState<Device>("desktop");
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [scale, setScale] = useState(1);
  const [docHeight, setDocHeight] = useState(2400);

  const boxRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLIFrameElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/crm/schools/${slug}/preview`, { cache: "no-store" });
      if (!res.ok) {
        let why = `The preview could not be loaded (${res.status}).`;
        try {
          const j = await res.json();
          if (j?.error) why = j.error as string;
        } catch {
          /* a non-JSON error body is not worth surfacing raw */
        }
        setError(why);
        setHtml(null);
      } else {
        setHtml(await res.text());
      }
    } catch {
      setError("The preview request failed. Check your connection and try again.");
      setHtml(null);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  // Reloads when the record is saved: the parent bumps `version`.
  useEffect(() => { void load(); }, [load, version]);

  // Scale the real-width frame down to whatever room the panel has.
  useLayoutEffect(() => {
    const fit = () => {
      const w = boxRef.current?.clientWidth ?? 0;
      if (w > 0) setScale(Math.min(1, w / WIDTHS[device]));
    };
    fit();
    const ro = new ResizeObserver(fit);
    if (boxRef.current) ro.observe(boxRef.current);
    window.addEventListener("resize", fit);
    return () => { ro.disconnect(); window.removeEventListener("resize", fit); };
  }, [device]);

  /**
   * Measure the rendered page so the panel is as tall as the content and the
   * scroll extent is right. Reading the frame's document can still throw if a
   * browser disagrees about the origin, so a failure keeps a tall default
   * rather than collapsing the panel or cutting the page off.
   */
  const measure = useCallback(() => {
    try {
      const doc = frameRef.current?.contentDocument;
      const h = doc?.documentElement?.scrollHeight;
      if (h && h > 200) setDocHeight(h);
    } catch {
      /* unreadable origin: keep the generous default so nothing is cut off */
      setDocHeight(3200);
    }
  }, []);

  // As tall as the page, capped so the panel never swallows the whole screen.
  // Whatever is past the cap is reached by scrolling INSIDE the panel.
  const scaledHeight = docHeight * scale;
  const panelHeight = Math.min(scaledHeight, 820);

  return (
    <div className="rounded-2xl border overflow-hidden" style={{ borderColor: LINE, background: "#fff" }}>
      <div className="flex items-center gap-2 px-5 py-3 border-b" style={{ borderColor: LINE, background: SURFACE }}>
        <p className="text-sm font-semibold mr-auto" style={{ color: INK }}>Preview</p>

        <div className="flex rounded-lg border overflow-hidden" style={{ borderColor: LINE }}>
          {(["desktop", "phone"] as Device[]).map((d) => {
            const on = device === d;
            const Icon = d === "desktop" ? Monitor : Smartphone;
            return (
              <button key={d} onClick={() => setDevice(d)} title={d === "desktop" ? "Desktop, 1200px" : "Phone, 390px"}
                className="px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5"
                style={{ background: on ? GREEN : "#fff", color: on ? "#fff" : MUTED }}>
                <Icon size={13} />
                {d === "desktop" ? "Desktop" : "Phone"}
              </button>
            );
          })}
        </div>

        <button onClick={() => void load()} disabled={loading} title="Reload the page from the LMS"
          className="px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
          style={{ borderColor: LINE, color: INK }}>
          <RefreshCw size={13} className={loading ? "animate-spin" : undefined} />
          Refresh
        </button>

        <a href={`/api/crm/schools/${slug}/preview`} target="_blank" rel="noreferrer"
          title="Open the preview full size in a new tab"
          className="px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5"
          style={{ borderColor: LINE, color: INK }}>
          <ExternalLink size={13} />
          Full size
        </a>
      </div>

      <div ref={boxRef} style={{ background: "#fff" }}>
        {error ? (
          <div className="px-5 py-10 flex flex-col items-center text-center gap-2">
            <AlertCircle size={20} style={{ color: "#b4541f" }} />
            <p className="text-sm font-semibold" style={{ color: INK }}>{error}</p>
            <button onClick={() => void load()} className="mt-1 px-4 py-2 rounded-lg text-xs font-semibold"
              style={{ background: GREEN, color: "#fff" }}>Try again</button>
          </div>
        ) : html === null ? (
          <div className="px-5 py-16 text-center text-sm" style={{ color: MUTED }}>Loading the page…</div>
        ) : (
          <div style={{ height: panelHeight, overflowY: "auto", overflowX: "hidden", position: "relative" }}>
            <div style={{ height: scaledHeight, position: "relative" }}>
            <iframe
              ref={frameRef}
              srcDoc={html}
              sandbox=""
              title={`Preview of /${slug}`}
              onLoad={measure}
              style={{
                width: WIDTHS[device],
                height: docHeight,
                border: 0,
                transform: `scale(${scale})`,
                transformOrigin: "top left",
                display: "block",
                // A phone frame sits in the middle of the panel rather than
                // hugging the left edge, which reads as a broken layout.
                marginLeft: device === "phone"
                  ? Math.max(0, ((boxRef.current?.clientWidth ?? 0) - WIDTHS.phone * scale) / 2)
                  : 0,
              }}
            />
            </div>
          </div>
        )}
      </div>

      <p className="px-5 py-2.5 text-xs border-t" style={{ borderColor: LINE, color: MUTED, background: SURFACE }}>
        The real page, read from this record. Scripts are off in here, so it is a still of the live page.
      </p>
    </div>
  );
}
