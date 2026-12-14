"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import hr, { errorText } from "@/lib/hrApi";
import { Card } from "./ui";

const Stat = ({ label, value }) => (
  <div className="rounded-xl border bg-white p-4 shadow-sm">
    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</p>
    <p className="mt-1 text-3xl font-black">{value ?? "—"}</p>
  </div>
);

function Bars({ rows, labelKey }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  if (!rows.length) return <p className="text-sm text-gray-500">Nothing yet.</p>;
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r[labelKey]} className="grid grid-cols-[9rem_1fr_2rem] items-center gap-2 text-sm">
          <span className="truncate text-gray-700">{r.label || r[labelKey]}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-gray-100"><span className="block h-full rounded-full bg-[#D6312F]" style={{ width: `${(r.count / max) * 100}%` }} /></span>
          <span className="text-right font-semibold">{r.count}</span>
        </li>
      ))}
    </ul>
  );
}

export default function DashboardView() {
  const [d, setD] = useState(null);
  useEffect(() => { hr.get("/dashboard").then((r) => setD(r.data)).catch((e) => toast.error(errorText(e))); }, []);
  if (!d) return <p className="text-sm text-gray-500">Loading…</p>;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-black">Dashboard</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Open roles" value={d.openRoles} />
        <Stat label="New this week" value={d.newApplications} />
        <Stat label="Interviews this week" value={d.interviewsThisWeek} />
        <Stat label="Offers waiting" value={d.offersWaiting} />
        <Stat label="Avg days to hire" value={d.avgDaysToHire} />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Card title="Funnel by stage"><Bars rows={d.funnel} labelKey="stage" /></Card>
        <Card title="Applications by role"><Bars rows={d.byRole} labelKey="title" /></Card>
        <Card title="Sources"><Bars rows={d.sources.map((s) => ({ ...s, label: s.source.replace("_", " ") }))} labelKey="source" /></Card>
      </div>
    </div>
  );
}
