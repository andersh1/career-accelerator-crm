"use client";

import { useEffect, useRef, useState } from "react";
import { Check, CircleAlert, ExternalLink, Loader2 } from "lucide-react";
import { publicUrl, sessionLabel, type School } from "@/lib/school";
import { changes } from "@/lib/school-checklist";
import { api, Btn, C, Note, post } from "./ui";

/** The last look. Says exactly what is about to happen, then proves that it did. */
export type Proof = { ok: boolean; what: string }[];

export default function LaunchPanel<T extends { proof?: Proof }>({ school, live, examples, onClose, onDone }: { school: School; live: boolean; examples: boolean; onClose: () => void; onDone: (v: T) => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [dan, setDan] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [proof, setProof] = useState<Proof | null>(null);
  const [diff] = useState(() => changes(school));
  useEffect(() => { box.current?.showModal(); }, []);

  async function go() {
    setBusy(true); setError("");
    try {
      const v = await api<T>(`/api/crm/schools/${school.slug}/launch`, post({ danApproved: dan }));
      setProof(v.proof ?? []); onDone(v);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  const url = publicUrl(school.slug);
  return (
    <dialog ref={box} onClose={onClose} onCancel={(e) => { if (busy) e.preventDefault(); }} aria-labelledby="launch-title"
      className="rounded-2xl p-0 w-[min(540px,calc(100vw-32px))] backdrop:bg-black/50" style={{ color: C.ink }}>
      <div className="p-6 space-y-5">
        <h2 id="launch-title" className="text-xl font-bold">
          {proof ? (proof.every((p) => p.ok) ? `${school.shortName} is live` : "Live, with something to look at") : live ? "Publish these changes" : `Launch ${school.shortName}`}
        </h2>

        {proof ? <>
          <ul className="space-y-2.5">{proof.map((p) => (
            <li key={p.what} className="flex gap-2.5 text-sm">{p.ok ? <Check size={17} className="shrink-0 mt-0.5" style={{ color: C.green }} /> : <CircleAlert size={17} className="shrink-0 mt-0.5" style={{ color: C.red }} />}{p.what}</li>
          ))}</ul>
          <p className="text-sm" style={{ color: C.muted }}>We just opened the page and checked. The two emails can be copied now, from the preview tabs.</p>
          <div className="flex gap-2"><Btn kind="main" onClick={() => box.current?.close()}>Done</Btn>
            <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 px-4 text-sm font-semibold" style={{ color: C.green }}>Open the page <ExternalLink size={14} /></a></div>
        </> : <>
          {live ? (
            <ul className="space-y-2 text-sm max-h-64 overflow-auto">{diff.map((d) => <li key={d.label}><strong>{d.label}</strong><br /><span style={{ color: C.muted }}>{d.from}</span> to {d.to}</li>)}</ul>
          ) : (
            <ol className="space-y-3 text-sm list-decimal pl-5">
              <li>The page goes live at <strong>{url.replace("https://www.", "")}</strong>.</li>
              <li>Sign-up opens for {school.sessions.length === 1 ? "this info session" : `these ${school.sessions.length} info sessions`}: {school.sessions.map((s) => sessionLabel(s.at)).join("; ")}. Everyone who signs up gets a confirmation with a calendar invite.</li>
              <li>The two emails unlock for copying. Nothing is sent to anyone.</li>
            </ol>
          )}
          {!live && !examples && <Note>The “Show them” section stays hidden until Dan confirms the three student examples. You can launch without it.</Note>}
          <label className="flex gap-3 items-start text-sm font-semibold cursor-pointer"><input type="checkbox" checked={dan} onChange={(e) => setDan(e.target.checked)} className="mt-0.5 w-[18px] h-[18px] accent-teal-700" />Dan has seen this and approved it.</label>
          {error && <Note tone="red">{error}</Note>}
          <div className="flex gap-2"><Btn kind="main" disabled={!dan || busy} onClick={() => void go()}>{busy ? <><Loader2 size={15} className="animate-spin" /> Launching and checking</> : live ? "Publish changes" : "Launch"}</Btn><Btn disabled={busy} onClick={() => box.current?.close()}>Not yet</Btn></div>
        </>}
      </div>
    </dialog>
  );
}
