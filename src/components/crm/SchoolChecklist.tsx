"use client";

import { Check, AlertTriangle, Circle } from "lucide-react";
import { reviewSchool, reviewCounts, type ReviewRow } from "@/lib/school-review";
import type { School } from "@/lib/school";

const INK = "#14211f";
const MUTED = "#5a6663";
const FAINT = "#949598";
const LINE = "#e4e0d6";
const GREEN = "#086c64";
const SURFACE = "#f1efe8";
const AMBER = "#b4541f";

/**
 * Read every value back before it goes on a university's page.
 *
 * This is deliberately a READING exercise, not a form. Each line shows the
 * value the way the public page will show it, so the thing being checked is
 * the thing that ships. A list of field names with ticks would have passed
 * "Unviersity of New haven" without a murmur; the words have to be on screen
 * for a person to catch it.
 *
 * Amber is advice, not a gate. Only a genuinely missing fact stops publishing.
 */
export default function SchoolChecklist({ school }: { school: School }) {
  const groups = reviewSchool(school);
  const { missing, warn } = reviewCounts(groups);

  const headline =
    missing > 0 ? `${missing} ${missing === 1 ? "fact is" : "facts are"} still missing`
    : warn > 0 ? `Everything is filled in, with ${warn} ${warn === 1 ? "thing" : "things"} worth a look`
    : "Everything is filled in and nothing looks off";

  return (
    <div className="rounded-2xl border overflow-hidden" style={{ borderColor: LINE, background: "#fff" }}>
      <div className="px-5 py-3 border-b" style={{ borderColor: LINE, background: SURFACE }}>
        <p className="text-sm font-semibold" style={{ color: INK }}>Read this back before you publish</p>
        <p className="text-xs mt-0.5" style={{ color: missing > 0 ? AMBER : MUTED }}>{headline}</p>
      </div>

      <div className="divide-y" style={{ borderColor: LINE }}>
        {groups.map((g) => (
          <div key={g.title} className="px-5 py-4">
            <p className="text-xs font-semibold mb-2.5" style={{ color: FAINT, letterSpacing: "0.08em" }}>
              {g.title.toUpperCase()}
            </p>
            <div className="flex flex-col gap-2.5">
              {g.rows.map((r) => <Row key={r.label} row={r} />)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Row({ row }: { row: ReviewRow }) {
  const icon =
    row.level === "ok" ? <Check size={14} style={{ color: GREEN }} />
    : row.level === "warn" ? <AlertTriangle size={14} style={{ color: AMBER }} />
    : <Circle size={14} style={{ color: FAINT }} />;

  return (
    <div className="flex gap-2.5 items-start">
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-xs" style={{ color: MUTED }}>{row.label}</p>
        {row.shown === null ? (
          <p className="text-sm italic" style={{ color: FAINT }}>Not filled in yet</p>
        ) : (
          <p className="text-sm break-words" style={{ color: INK, fontWeight: 500 }}>{row.shown}</p>
        )}
        {row.note && (
          <p className="text-xs mt-0.5" style={{ color: AMBER }}>{row.note}</p>
        )}
      </div>
    </div>
  );
}
