"use client";
/**
 * ⌘K: find anything. People, organizations, deals, cohorts, pages, and how to
 * do things. It used to search people only, so "deals" and "recordings" came
 * back "No leads found" for pages one click away.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Search, X, Loader2, CornerDownLeft } from "lucide-react";
import { matchPlaces, PLACES } from "./places";

interface Hit { kind: string; title: string; note: string; href: string }
const RECENT = "crm-search-recent";

export default function GlobalSearch() {
  const router = useRouter();
  const { data: session } = useSession();
  const isAdmin = (session?.user as { crmRole?: string } | undefined)?.crmRole === "ADMIN";
  const [open, setOpen]       = useState(false);
  const [query, setQuery]     = useState("");
  const [records, setRecords] = useState<Hit[]>([]);
  const [state, setState]     = useState<"idle" | "loading" | "failed">("idle");
  const [cursor, setCursor]   = useState(0);
  const [recent, setRecent]   = useState<Hit[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef  = useRef<HTMLUListElement>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen(v => !v); }
      if (e.key === "Escape") setOpen(false);
    }
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("crm-search-open", onOpen);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("crm-search-open", onOpen); };
  }, []);

  useEffect(() => {
    if (!open) return;
    setQuery(""); setRecords([]); setCursor(0); setState("idle");
    try { setRecent(JSON.parse(localStorage.getItem(RECENT) ?? "[]")); } catch { setRecent([]); }
    setTimeout(() => inputRef.current?.focus(), 40);
  }, [open]);

  // The latest question wins: a slow answer to "da" must not replace "dan cohen".
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) { setRecords([]); setState("idle"); return; }
    const stop = new AbortController();
    setState("loading");
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/crm/search?q=${encodeURIComponent(q)}`, { signal: stop.signal });
        if (!r.ok) throw new Error();
        setRecords(await r.json()); setState("idle");
      } catch { if (!stop.signal.aborted) { setRecords([]); setState("failed"); } }
    }, 160);
    return () => { clearTimeout(t); stop.abort(); };
  }, [query]);

  const hits: Hit[] = useMemo(() => {
    const q = query.trim();
    if (!q) {
      const pages = PLACES.filter(p => p.group !== undefined && p.group !== "more" && (isAdmin || !p.adminOnly))
        .map(p => ({ kind: "Page", title: p.label, note: p.does, href: p.href }));
      return [...recent.map(r => ({ ...r, kind: "Recent" })), ...pages];
    }
    const places = matchPlaces(q, isAdmin);
    // A page whose name you typed goes first; a loose match goes under the people.
    return [...places.filter(p => p.s >= 3), ...records, ...places.filter(p => p.s < 3)];
  }, [query, records, recent, isAdmin]);

  useEffect(() => { listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }); }, [cursor]);

  function go(h: Hit) {
    if (h.kind !== "Page" && h.kind !== "How to") {
      const kept = [{ ...h, kind: "Recent" }, ...recent.filter(r => r.href !== h.href)].slice(0, 5);
      try { localStorage.setItem(RECENT, JSON.stringify(kept)); } catch { /* private mode */ }
    }
    router.push(h.href); setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") { setCursor(c => Math.min(c + 1, hits.length - 1)); e.preventDefault(); }
    if (e.key === "ArrowUp")   { setCursor(c => Math.max(c - 1, 0)); e.preventDefault(); }
    if (e.key === "Enter" && hits[cursor]) go(hits[cursor]);
  }

  if (!open) return null;
  const q = query.trim();

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center pt-[10vh] px-4 bg-black/30" onClick={() => setOpen(false)}>
      <div role="dialog" aria-modal="true" aria-label="Find anything"
        className="bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden" style={{ border: "1px solid #e4e0d6" }}
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 px-4 py-3.5" style={{ borderBottom: "1px solid #e4e0d6" }}>
          <Search size={17} style={{ color: "#5a6663" }} className="shrink-0" />
          <input ref={inputRef} value={query} onChange={e => { setQuery(e.target.value); setCursor(0); }} onKeyDown={onKeyDown}
            role="combobox" aria-expanded="true" aria-controls="crm-search-list" aria-activedescendant={hits[cursor] ? `crm-hit-${cursor}` : undefined}
            aria-label="Find a person, school, deal or page" placeholder="Find a person, school, deal or page"
            className="flex-1 text-base focus:outline-none" style={{ color: "#14211f" }} />
          {state === "loading" ? <Loader2 size={15} className="animate-spin" style={{ color: "#949598" }} />
            : query && <button onClick={() => { setQuery(""); inputRef.current?.focus(); }} aria-label="Clear" style={{ color: "#5a6663" }}><X size={16} /></button>}
        </div>

        <ul ref={listRef} id="crm-search-list" role="listbox" className="max-h-[56vh] overflow-y-auto py-1.5">
          {hits.map((h, i) => (
            <li key={`${h.kind}-${h.href}-${h.title}`} id={`crm-hit-${i}`} role="option" aria-selected={i === cursor}
              onClick={() => go(h)} onMouseMove={() => setCursor(i)}
              className="flex items-center gap-3 px-4 py-2.5 cursor-pointer" style={{ background: i === cursor ? "#edf5f4" : "transparent" }}>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-semibold truncate" style={{ color: "#14211f" }}>{h.title}</span>
                <span className="block text-xs truncate" style={{ color: "#5a6663" }}>{h.note}</span>
              </span>
              <span className="text-xs shrink-0" style={{ color: "#5a6663" }}>{h.kind}</span>
              <CornerDownLeft size={13} className="shrink-0" style={{ color: "#086c64", visibility: i === cursor ? "visible" : "hidden" }} />
            </li>
          ))}
          {q.length >= 2 && state !== "loading" && hits.length === 0 && (
            <li className="px-4 py-8 text-center text-sm" style={{ color: "#5a6663" }}>
              {state === "failed" ? "Search did not load. Try again in a moment."
                : <>Nothing called &ldquo;{q}&rdquo;. Try a last name, a school, or what you want to do.</>}
            </li>
          )}
        </ul>
        {state === "failed" && hits.length > 0 && (
          <p className="px-4 py-2 text-xs" style={{ color: "#b45309", borderTop: "1px solid #e4e0d6" }}>People and schools did not load. Only pages are shown.</p>
        )}
      </div>
    </div>
  );
}
