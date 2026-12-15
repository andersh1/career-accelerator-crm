"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Copy, ExternalLink, Loader2, Mail, Monitor, Smartphone } from "lucide-react";
import { api, Btn, C, Note, post } from "./ui";

/**
 * What the school and its students will see, next to the facts that make it.
 *
 * The frame is laid out at a real desktop or phone width and scaled to fit, so
 * it takes the breakpoint a visitor would. Scripts are off inside it; this
 * component reaches in from outside to do two things: click any text to jump
 * to its field, and light up the text for the field being edited.
 *
 * An update swaps the page's contents in place, which keeps the scroll
 * position and avoids a white flash on every keystroke's save.
 */
export type View = "page" | "signup" | "invite" | "letter";
const VIEWS: { id: View; name: string }[] = [
  { id: "page", name: "Landing page" }, { id: "signup", name: "Info session sign-up" }, { id: "invite", name: "Course invite" }, { id: "letter", name: "Personal note" },
];
const USE: Record<View, string> = {
  page: "Click anything on the page to edit it. Yellow is still missing.",
  signup: "Opens over the page when a student presses “Sign up for an info session”.",
  invite: "The designed email, for a school-wide or department send.",
  letter: "Reads like a note from a person. For a dean or an advisor to send.",
};

export interface PreviewHandle { point: (field: string) => void }

const Preview = forwardRef<PreviewHandle, { slug: string; version: number; live: boolean; onPick: (field: string) => void; view: View; onView: (v: View) => void }>(
  function Preview({ slug, version, live, onPick, view, onView }, ref) {
    const [phone, setPhone] = useState(false);
    const [html, setHtml] = useState<string | null>(null);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);
    const [box, setBox] = useState({ w: 800, h: 600 });
    const [say, setSay] = useState<{ ok: boolean; text: string } | null>(null);
    const room = useRef<HTMLDivElement>(null);
    const frame = useRef<HTMLIFrameElement>(null);
    const shown = useRef<View | null>(null);
    const pick = useRef(onPick);
    pick.current = onPick;

    const email = view === "invite" || view === "letter";
    const width = phone ? 390 : email ? 720 : 1280;
    const scale = Math.min(1, box.w / width);

    useEffect(() => {
      if (!room.current) return;
      const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
      ro.observe(room.current);
      return () => ro.disconnect();
    }, []);

    useEffect(() => {
      let gone = false;
      setLoading(true);
      fetch(`/api/crm/schools/${slug}/preview?view=${view}`, { cache: "no-store" })
        .then(async (r) => { if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? "The preview did not load."); return r.text(); })
        .then((next) => {
          if (gone) return;
          setError("");
          const doc = frame.current?.contentDocument;
          if (shown.current === view && doc?.body) doc.body.innerHTML = new DOMParser().parseFromString(next, "text/html").body.innerHTML;
          else { shown.current = view; setHtml(next); }
        })
        .catch((e) => { if (!gone) setError(e instanceof TypeError ? "No connection. Your work is saved." : e.message); })
        .finally(() => { if (!gone) setLoading(false); });
      return () => { gone = true; };
    }, [slug, view, version]);

    const wire = useCallback(() => {
      const doc = frame.current?.contentDocument;
      if (!doc) return;
      const css = doc.createElement("style");
      css.textContent = "[data-f]{cursor:pointer}[data-f]:hover{outline:2px dashed #086c64;outline-offset:3px}[data-lit]{outline:3px solid #086c64!important;outline-offset:4px;border-radius:2px}";
      doc.head.appendChild(css);
      doc.addEventListener("click", (e) => {
        const t = e.target as HTMLElement;
        const f = t.closest<HTMLElement>("[data-f]")?.dataset.f;
        if (t.closest("a,button,summary,label") || f) e.preventDefault();
        if (f) pick.current(f);
      });
      doc.addEventListener("submit", (e) => e.preventDefault());
    }, []);

    useImperativeHandle(ref, () => ({
      point(field) {
        const doc = frame.current?.contentDocument;
        doc?.querySelectorAll("[data-lit]").forEach((x) => x.removeAttribute("data-lit"));
        const hits = doc?.querySelectorAll<HTMLElement>(`[data-f="${field}"]`);
        hits?.forEach((x) => x.setAttribute("data-lit", ""));
        hits?.[0]?.scrollIntoView({ block: "center", behavior: "smooth" });
      },
    }), []);

    async function act(what: "copy" | "test") {
      setSay(null);
      try {
        if (what === "copy") {
          const { html: code } = await api<{ html: string }>(`/api/crm/schools/${slug}/email?id=${view}`);
          await navigator.clipboard.writeText(code);
          setSay({ ok: true, text: "Copied. Paste it into the HTML editor of whatever sends the email." });
        } else {
          const { sentTo } = await api<{ sentTo: string }>(`/api/crm/schools/${slug}/email`, post({ id: view }));
          setSay({ ok: true, text: `Sent to ${sentTo}.` });
        }
      } catch (e) { setSay({ ok: false, text: (e as Error).message }); }
    }

    return (
      <section aria-label="Preview" className="flex flex-col h-full min-h-0 bg-white rounded-2xl border overflow-hidden" style={{ borderColor: C.line }}>
        <div className="flex flex-wrap items-center gap-x-1 gap-y-2 px-3 pt-2 border-b" style={{ borderColor: C.line }}>
          <div role="tablist" aria-label="What to preview" className="flex flex-wrap">
            {VIEWS.map((v) => (
              <button key={v.id} role="tab" aria-selected={view === v.id} type="button" onClick={() => { setSay(null); onView(v.id); }}
                className="px-3 min-h-[44px] text-sm font-semibold border-b-2 -mb-px" style={{ borderColor: view === v.id ? C.green : "transparent", color: view === v.id ? C.green : C.muted }}>{v.name}</button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-1 pb-1">
            {loading && <Loader2 size={15} className="animate-spin mr-1" style={{ color: C.faint }} aria-label="Updating" />}
            {([[false, Monitor, "Desktop"], [true, Smartphone, "Phone"]] as const).map(([p, Icon, name]) => (
              <button key={name} type="button" aria-label={name} title={name} aria-pressed={phone === p} onClick={() => setPhone(p)} className="w-9 h-9 grid place-items-center rounded-lg"
                style={{ background: phone === p ? C.tint : "transparent", color: phone === p ? C.green : C.faint }}><Icon size={17} /></button>
            ))}
            <a href={`/api/crm/schools/${slug}/preview?view=${view}`} target="_blank" rel="noreferrer" aria-label="Open full size in a new tab" title="Open full size" className="w-9 h-9 grid place-items-center rounded-lg" style={{ color: C.faint }}><ExternalLink size={16} /></a>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 px-4 py-2 text-[13px]" style={{ background: C.surface, color: C.muted }}>
          <span className="mr-auto">{USE[view]}</span>
          {email && <span className="flex gap-2">
            <Btn className="!min-h-[34px] !px-3" onClick={() => void act("test")}><Mail size={14} /> Send me a test</Btn>
            <Btn className="!min-h-[34px] !px-3" onClick={() => void act("copy")} disabled={!live} title={live ? undefined : "Available once the page is live"}><Copy size={14} /> Copy the email</Btn>
          </span>}
        </div>
        {say && <div className="px-4 py-2"><Note tone={say.ok ? "green" : "red"}>{say.text}</Note></div>}
        {error && <div className="px-4 py-2"><Note tone="red">{error}</Note></div>}

        <div ref={room} className="flex-1 min-h-0 overflow-hidden flex justify-center" style={{ background: "#e9e6de" }}>
          {html && (
            <div style={{ width: width * scale, height: box.h }}>
              <iframe ref={frame} title={VIEWS.find((v) => v.id === view)?.name} srcDoc={html} sandbox="allow-same-origin" onLoad={wire}
                style={{ width, height: box.h / scale, border: 0, background: "#fff", transform: `scale(${scale})`, transformOrigin: "top left" }} />
            </div>
          )}
        </div>
      </section>
    );
  });
export default Preview;
