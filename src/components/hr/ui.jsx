"use client";

import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export const fmtDate = (v) => (v ? new Date(v).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—");
export const fmtDateTime = (v) => (v ? new Date(v).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");

const TONES = {
  gray: "bg-gray-100 text-gray-700 border-gray-200",
  green: "bg-green-50 text-green-700 border-green-200",
  amber: "bg-amber-50 text-amber-800 border-amber-200",
  red: "bg-red-50 text-red-700 border-red-200",
  blue: "bg-blue-50 text-blue-700 border-blue-200",
};
export const STAGE_TONE = { applied: "blue", under_review: "gray", shortlisted: "amber", interview: "amber", offer: "blue", hired: "green", not_selected: "red", withdrawn: "gray" };
export const JOB_TONE = { draft: "gray", open: "green", on_hold: "amber", closed: "red" };

export function Badge({ tone = "gray", children }) {
  return <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold", TONES[tone])}>{children}</span>;
}

export function Card({ title, action, children, className }) {
  return (
    <section className={cn("rounded-xl border bg-white p-4 shadow-sm", className)}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="text-sm font-bold uppercase tracking-wide text-gray-500">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Field({ label, error, children, hint }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-semibold text-gray-700">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-gray-500">{hint}</span>}
      {error && <span role="alert" className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}

export const inputCls = "w-full rounded-lg border px-3 py-2 text-sm caret-black focus:outline-none focus:ring-2 focus:ring-[#D6312F]/30";
export const btnPrimary = "inline-flex items-center justify-center gap-2 rounded-lg bg-[#D6312F] px-4 py-2 text-sm font-bold text-white hover:bg-[#b72826] disabled:opacity-60";
export const btnGhost = "inline-flex items-center justify-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60";

export function Modal({ title, onClose, children, wide }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={cn("my-8 w-full rounded-2xl bg-white shadow-xl", wide ? "max-w-5xl" : "max-w-2xl")}>
        <div className="flex items-center justify-between border-b px-5 py-3">
          <h2 className="text-lg font-black">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100"><X className="h-5 w-5" /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function Empty({ children }) {
  return <p className="rounded-xl border border-dashed bg-white p-8 text-center text-sm text-gray-500">{children}</p>;
}
