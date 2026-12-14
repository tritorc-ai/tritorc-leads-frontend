"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import hr, { errorText } from "@/lib/hrApi";
import { Badge, Empty, STAGE_TONE, fmtDate, inputCls } from "./ui";

const STAGES = [["applied", "Applied"], ["under_review", "Under review"], ["shortlisted", "Shortlisted"], ["interview", "Interview"], ["offer", "Offer"], ["hired", "Hired"], ["not_selected", "Not selected"], ["withdrawn", "Withdrawn"]];

export default function ApplicantsView() {
  const [rows, setRows] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [job, setJob] = useState("");
  const [stage, setStage] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => { hr.get("/jobs").then((r) => setJobs(r.data.jobs)).catch(() => {}); }, []);
  useEffect(() => {
    const t = setTimeout(() => {
      hr.get("/applications", { params: { job, stage, q } }).then((r) => setRows(r.data.applications)).catch((e) => toast.error(errorText(e)));
    }, 250);
    return () => clearTimeout(t);
  }, [job, stage, q]);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-black">Applicants</h1>
      <div className="grid gap-2 sm:grid-cols-3">
        <input className={inputCls} placeholder="Search name, email or role" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        <select className={inputCls} value={job} onChange={(e) => setJob(e.target.value)} aria-label="Role"><option value="">All roles</option>{jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}</select>
        <select className={inputCls} value={stage} onChange={(e) => setStage(e.target.value)} aria-label="Stage"><option value="">All stages</option>{STAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      </div>
      {rows === null ? <p className="text-sm text-gray-500">Loading…</p> : rows.length === 0 ? <Empty>No applicants match.</Empty> : (
        <div className="overflow-x-auto rounded-xl border bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500"><tr>{["Candidate", "Role", "Stage", "Score", "Applied", "Source"].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t hover:bg-gray-50">
                  <td className="px-3 py-2"><Link href={`/hr-admin/applicants/${r.id}`} className="font-semibold text-[#D6312F] hover:underline">{r.candidate.name}</Link><p className="text-xs text-gray-500">{r.candidate.email}</p></td>
                  <td className="px-3 py-2">{r.job.title}</td>
                  <td className="px-3 py-2"><Badge tone={STAGE_TONE[r.stage]}>{r.stageLabel}</Badge></td>
                  <td className="px-3 py-2">{r.score ?? "—"}</td>
                  <td className="px-3 py-2">{fmtDate(r.appliedAt)}</td>
                  <td className="px-3 py-2 capitalize">{r.source.replace("_", " ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
