"use client";

import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

/** The CRM's palette, and the few pieces every Schools screen shares. */
export const C = {
  ink: "#14211f", muted: "#5a6663", faint: "#76807d", line: "#e4e0d6", green: "#086c64", tint: "#edf5f4", surface: "#f8f6f1",
  amber: "#8a4b08", amberBg: "#fdf3e1", amberLine: "#f0d9b0", red: "#9b1c1c", redBg: "#fdf0f0",
} as const;

export function Btn({ kind = "plain", className = "", style, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: "main" | "plain" | "quiet" }) {
  const look = kind === "main" ? { background: C.green, color: "#fff", border: `1px solid ${C.green}` }
    : kind === "quiet" ? { background: "transparent", color: C.green, border: "1px solid transparent" }
    : { background: "#fff", color: C.ink, border: `1px solid ${C.line}` };
  return <button type="button" {...p} style={{ ...look, ...style }}
    className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 min-h-[40px] text-sm font-semibold transition-opacity hover:opacity-85 disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${className}`} />;
}

export const inputClass = "w-full rounded-lg border px-3 min-h-[40px] text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600";

export const Input = (p: InputHTMLAttributes<HTMLInputElement>) =>
  <input {...p} className={`${inputClass} ${p.className ?? ""}`} style={{ borderColor: "#cfcabd", color: C.ink, ...p.style }} />;

export const Note = ({ tone = "amber", children }: { tone?: "amber" | "red" | "green"; children: ReactNode }) => {
  const t = tone === "red" ? [C.redBg, C.red] : tone === "green" ? [C.tint, C.green] : [C.amberBg, C.amber];
  return <div className="rounded-lg px-3 py-2 text-[13px] leading-snug" style={{ background: t[0], color: t[1] }}>{children}</div>;
};

/** Read an API answer, turning a failure into a sentence worth showing. */
export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try { res = await fetch(url, { cache: "no-store", ...init }); } catch { throw new Error("No connection. Nothing was lost; try again in a moment."); }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? (res.status === 401 ? "You have been signed out. Sign in again in another tab, then retry." : `Something went wrong (${res.status}).`));
  return data as T;
}

export const post = (body: unknown, method = "POST"): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
