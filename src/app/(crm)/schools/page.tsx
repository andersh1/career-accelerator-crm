"use client";

/**
 * Every university partner, and what each one is still waiting on.
 *
 * The missing-facts count is the useful column: a partner page cannot go live
 * until it reads zero, and the list is generated from the profile rather than
 * tracked by hand, so it cannot go stale.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Loader2, Check, GraduationCap } from "lucide-react";

const INK = "#14211f";
const MUTED = "#5a6663";
const FAINT = "#949598";
const LINE = "#e4e0d6";
const GREEN = "#086c64";
const TINT = "#edf5f4";

type Row = {
  id: string;
  slug: string;
  name: string;
  publishedAt: string | null;
  updatedAt: string;
  missing: { label: string; owner: string }[];
};

export default function SchoolsPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/crm/schools")
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "Could not load schools.");
        return d as Row[];
      })
      .then((d) => { if (live) setRows(d); })
      .catch((e) => { if (live) setError(e instanceof Error ? e.message : "Could not load schools."); });
    return () => { live = false; };
  }, []);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: INK }}>Schools</h1>
          <p className="text-sm" style={{ color: MUTED }}>University partners and their landing pages.</p>
        </div>
        <Link href="/schools/new"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white shrink-0"
          style={{ background: GREEN }}>
          <Plus size={15} /> Add a school
        </Link>
      </div>

      {error && (
        <div className="rounded-2xl border p-4" style={{ borderColor: "#f0d9c0", background: "#fdf6ec" }}>
          <p className="text-sm" style={{ color: "#7c4a07" }}>{error}</p>
        </div>
      )}

      {!rows && !error && (
        <div className="flex items-center gap-2 py-12 justify-center" style={{ color: FAINT }}>
          <Loader2 size={16} className="animate-spin" /> <span className="text-sm">Loading…</span>
        </div>
      )}

      {rows?.length === 0 && (
        <div className="rounded-2xl border p-10 text-center" style={{ borderColor: LINE, background: "#fff" }}>
          <div className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-4" style={{ background: TINT }}>
            <GraduationCap size={26} style={{ color: GREEN }} />
          </div>
          <p className="text-sm font-semibold mb-1" style={{ color: INK }}>No schools yet.</p>
          <p className="text-sm" style={{ color: MUTED }}>Add one and its page is built from that record.</p>
        </div>
      )}

      <div className="space-y-3">
        {rows?.map((r) => (
          <Link key={r.id} href={`/schools/${r.slug}`}
            className="rounded-2xl border p-5 flex items-center gap-4 transition-colors hover:bg-slate-50"
            style={{ borderColor: LINE, background: "#fff" }}>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold truncate" style={{ color: INK }}>{r.name}</p>
              <code className="text-xs" style={{ color: FAINT }}>/{r.slug}</code>
            </div>
            {r.missing.length === 0 ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full shrink-0"
                style={{ background: TINT, color: GREEN }}>
                <Check size={13} /> Ready
              </span>
            ) : (
              <span className="text-xs font-semibold px-3 py-1.5 rounded-full shrink-0"
                style={{ background: "#fdf6ec", color: "#b45309" }}>
                {r.missing.length} still needed
              </span>
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}
