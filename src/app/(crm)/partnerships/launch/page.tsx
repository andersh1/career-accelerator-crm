"use client";
/* eslint-disable @next/next/no-img-element */

/** Every course we are launching at a school, and the one thing each is waiting on. */

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Rocket, Loader2, Plus } from "lucide-react";
import { api, C, Note } from "@/components/crm/launch/ui";

type Row = { slug: string; name: string; term: string; logo: string | null; color: string | null; live: boolean; hasClass: boolean; done: number; total: number; ready: boolean; unpublished: number };

export default function CourseLaunch() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api<Row[]>("/api/crm/schools").then(setRows).catch((e) => setError(e.message)); }, []);

  const status = (r: Row) =>
    r.live ? (r.unpublished ? { t: `Live, ${r.unpublished} unpublished ${r.unpublished === 1 ? "change" : "changes"}`, bg: C.amberBg, c: C.amber } : r.hasClass ? { t: "Live, class set up", bg: C.tint, c: C.green } : { t: "Live, class not set up", bg: C.tint, c: C.green })
      : r.ready ? { t: "Ready to launch", bg: C.tint, c: C.green }
      : r.done < r.total ? { t: `Draft, ${r.total - r.done} to fill in`, bg: C.amberBg, c: C.amber }
      : { t: "Draft, needs checking", bg: C.amberBg, c: C.amber };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: C.ink }}>Course Launch</h1>
          <p className="text-sm mt-1" style={{ color: C.muted }}>From signed school to students in class: their page, sign-ups, emails and the class itself.</p>
        </div>
        <Link href="/partnerships/launch/new" className="inline-flex items-center gap-2 px-4 min-h-[40px] rounded-xl text-sm font-semibold text-white shrink-0" style={{ background: C.green }}><Plus size={15} /> Launch a course</Link>
      </div>
      {error && <Note tone="red">{error}</Note>}
      {!rows && !error && <p className="flex items-center justify-center gap-2 py-12 text-sm" style={{ color: C.faint }}><Loader2 size={16} className="animate-spin" /> Loading</p>}
      {rows?.length === 0 && (
        <div className="rounded-2xl border bg-white p-10 text-center" style={{ borderColor: C.line }}>
          <Rocket size={28} className="mx-auto mb-3" style={{ color: C.green }} />
          <p className="font-semibold" style={{ color: C.ink }}>No courses yet</p>
          <p className="text-sm mt-1" style={{ color: C.muted }}>Pick a school you are working with and the rest follows.</p>
        </div>
      )}
      <div className="space-y-3">
        {rows?.map((r) => { const s = status(r); return (
          <Link key={r.slug} href={`/partnerships/launch/${r.slug}`} className="rounded-2xl border bg-white p-4 flex items-center gap-4 hover:shadow-sm transition-shadow" style={{ borderColor: C.line }}>
            <span className="w-28 h-14 shrink-0 grid place-items-center">{r.logo ? <img src={r.logo} alt="" style={{ maxWidth: 108, maxHeight: 48, objectFit: "contain" }} /> : <Rocket size={22} style={{ color: r.color ?? C.faint }} />}</span>
            <span className="flex-1 min-w-0"><span className="block font-semibold truncate" style={{ color: C.ink }}>{r.name}</span><span className="text-[13px]" style={{ color: C.muted }}>{r.term} · vantagecareer.co/{r.slug}</span></span>
            <span className="text-xs font-semibold px-3 py-1.5 rounded-full shrink-0" style={{ background: s.bg, color: s.c }}>{s.t}</span>
            <ChevronRight size={16} style={{ color: C.faint }} />
          </Link>); })}
      </div>
    </div>
  );
}
