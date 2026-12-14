"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import hr, { errorText } from "@/lib/hrApi";
import { Badge, Empty, Field, JOB_TONE, Modal, btnGhost, btnPrimary, fmtDate, inputCls } from "./ui";

const BLANK = { title: "", department: "", location: "", type: "full-time", experience: "", openings: 1, applyBy: "", about: "", responsibilities: "", requirements: "", skills: "", showSalary: false, salaryMin: "", salaryMax: "", salaryCurrency: "INR", questions: [] };

function JobForm({ job, onClose, onSaved }) {
  const [f, setF] = useState(job ? { ...BLANK, ...job, skills: (job.skills || []).join(", "), applyBy: job.applyBy || "", salaryMin: job.salaryMin || "", salaryMax: job.salaryMax || "" } : BLANK);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const setQ = (i, patch) => setF({ ...f, questions: f.questions.map((q, n) => (n === i ? { ...q, ...patch } : q)) });

  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setErrors({});
    const body = {
      ...f, skills: f.skills.split(",").map((s) => s.trim()).filter(Boolean),
      questions: f.questions.map((q, i) => ({ ...q, id: q.id || `q${i + 1}`, options: q.type === "choice" ? String(q.optionsText ?? (q.options || []).join(",")).split(",").map((s) => s.trim()).filter(Boolean) : undefined })),
    };
    try {
      if (job) await hr.put(`/jobs/${job.id}`, body); else await hr.post("/jobs", body);
      toast.success(job ? "Role saved" : "Role created as a draft");
      onSaved();
    } catch (err) {
      setErrors(err?.response?.data?.fields || {});
      toast.error(errorText(err));
    } finally { setBusy(false); }
  };

  return (
    <Modal title={job ? "Edit role" : "New role"} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Title" error={errors.title}><input className={inputCls} value={f.title} onChange={set("title")} required /></Field>
          <Field label="Department" error={errors.department}><input className={inputCls} value={f.department} onChange={set("department")} required /></Field>
          <Field label="Location" error={errors.location}><input className={inputCls} value={f.location} onChange={set("location")} required /></Field>
          <Field label="Type"><select className={inputCls} value={f.type} onChange={set("type")}><option value="full-time">Full-time</option><option value="contract">Contract</option><option value="internship">Internship</option></select></Field>
          <Field label="Experience"><input className={inputCls} value={f.experience} onChange={set("experience")} placeholder="e.g. 3–5 years" /></Field>
          <Field label="Openings"><input type="number" min="1" className={inputCls} value={f.openings} onChange={set("openings")} /></Field>
          <Field label="Apply by" hint="The role stops showing after this date."><input type="date" className={inputCls} value={f.applyBy} onChange={set("applyBy")} /></Field>
          <Field label="Skills" hint="Separate with commas"><input className={inputCls} value={f.skills} onChange={set("skills")} /></Field>
        </div>
        <Field label="About the role"><textarea rows={3} className={inputCls} value={f.about} onChange={set("about")} /></Field>
        <Field label="What the person will do"><textarea rows={3} className={inputCls} value={f.responsibilities} onChange={set("responsibilities")} /></Field>
        <Field label="What we are looking for"><textarea rows={3} className={inputCls} value={f.requirements} onChange={set("requirements")} /></Field>

        <div className="rounded-lg border p-3">
          <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={f.showSalary} onChange={set("showSalary")} /> Show the salary range to candidates</label>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <Field label="Minimum"><input type="number" className={inputCls} value={f.salaryMin} onChange={set("salaryMin")} /></Field>
            <Field label="Maximum"><input type="number" className={inputCls} value={f.salaryMax} onChange={set("salaryMax")} /></Field>
            <Field label="Currency"><input className={inputCls} value={f.salaryCurrency} onChange={set("salaryCurrency")} /></Field>
          </div>
        </div>

        <div className="rounded-lg border p-3">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-bold">Screening questions</p>
            <button type="button" className={btnGhost} onClick={() => setF({ ...f, questions: [...f.questions, { id: `q${f.questions.length + 1}`, text: "", type: "yesno", required: true }] })}><Plus className="h-4 w-4" />Add</button>
          </div>
          {f.questions.length === 0 && <p className="text-sm text-gray-500">No questions. Candidates will only give their CV and details.</p>}
          {f.questions.map((q, i) => (
            <div key={i} className="mb-2 grid gap-2 rounded-lg bg-gray-50 p-2 sm:grid-cols-[1fr_8rem_auto_auto]">
              <input className={inputCls} placeholder="Question" value={q.text} onChange={(e) => setQ(i, { text: e.target.value })} aria-label={`Question ${i + 1}`} />
              <select className={inputCls} value={q.type} onChange={(e) => setQ(i, { type: e.target.value })} aria-label="Answer type"><option value="yesno">Yes / no</option><option value="text">Written</option><option value="choice">Choose one</option></select>
              <label className="flex items-center gap-1 text-xs font-semibold"><input type="checkbox" checked={!!q.required} onChange={(e) => setQ(i, { required: e.target.checked })} /> Required</label>
              <button type="button" aria-label="Remove question" className="rounded-lg p-2 text-gray-500 hover:bg-gray-200" onClick={() => setF({ ...f, questions: f.questions.filter((_, n) => n !== i) })}><Trash2 className="h-4 w-4" /></button>
              {q.type === "choice" && <input className={`${inputCls} sm:col-span-4`} placeholder="Options, separated by commas" value={q.optionsText ?? (q.options || []).join(", ")} onChange={(e) => setQ(i, { optionsText: e.target.value })} />}
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          <button className={btnPrimary} disabled={busy}>{busy ? "Saving…" : "Save role"}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function JobsView() {
  const [jobs, setJobs] = useState(null);
  const [editing, setEditing] = useState(null); // null, "new" or a job
  const load = useCallback(() => hr.get("/jobs").then((r) => setJobs(r.data.jobs)).catch((e) => toast.error(errorText(e))), []);
  useEffect(() => { load(); }, [load]);

  const setStatus = async (job, status) => {
    try {
      const { data } = await hr.post(`/jobs/${job.id}/status`, { status });
      toast.success(status === "open" ? `Published${data.alertsSent ? ` · ${data.alertsSent} job alert email(s) sent` : ""}` : `Role ${status.replace("_", " ")}`);
      load();
    } catch (e) { toast.error(errorText(e)); }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-black">Jobs</h1>
        <button className={btnPrimary} onClick={() => setEditing("new")}><Plus className="h-4 w-4" />New role</button>
      </div>
      {jobs === null ? <p className="text-sm text-gray-500">Loading…</p> : jobs.length === 0 ? <Empty>No roles yet. Create the first one.</Empty> : (
        <div className="overflow-x-auto rounded-xl border bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500"><tr>{["Role", "Department", "Location", "Applicants", "Hires", "Apply by", "Status", ""].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id} className="border-t">
                  <td className="px-3 py-2 font-semibold">{j.title}</td>
                  <td className="px-3 py-2">{j.department}</td>
                  <td className="px-3 py-2">{j.location}</td>
                  <td className="px-3 py-2">{j.applicants}</td>
                  <td className="px-3 py-2">{j.hires}/{j.openings}</td>
                  <td className="px-3 py-2">{fmtDate(j.applyBy)}</td>
                  <td className="px-3 py-2"><Badge tone={JOB_TONE[j.status]}>{j.status.replace("_", " ")}</Badge></td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <button className={btnGhost} onClick={() => setEditing(j)}>Edit</button>{" "}
                    {j.status !== "open" && <button className={btnPrimary} onClick={() => setStatus(j, "open")}>{j.publishedAt ? "Reopen" : "Publish"}</button>}
                    {j.status === "open" && <><button className={btnGhost} onClick={() => setStatus(j, "on_hold")}>Hold</button>{" "}<button className={btnGhost} onClick={() => setStatus(j, "closed")}>Close</button></>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <JobForm job={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </div>
  );
}
