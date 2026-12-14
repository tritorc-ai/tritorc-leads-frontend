"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import hr, { errorText } from "@/lib/hrApi";
import { Badge, Card, Empty, Field, btnGhost, btnPrimary, fmtDateTime, inputCls } from "./ui";

export function TalentPoolView() {
  const [rows, setRows] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [q, setQ] = useState("");
  const [pick, setPick] = useState({}); // candidate id -> job id
  useEffect(() => { hr.get("/jobs").then((r) => setJobs(r.data.jobs.filter((j) => j.status === "open"))).catch(() => {}); }, []);
  useEffect(() => {
    const t = setTimeout(() => hr.get("/talent-pool", { params: { q } }).then((r) => setRows(r.data.candidates)).catch((e) => toast.error(errorText(e))), 250);
    return () => clearTimeout(t);
  }, [q]);
  const invite = (c) => hr.post(`/talent-pool/${c.id}/invite`, { jobId: pick[c.id] }).then(() => toast.success(`Invitation emailed to ${c.name}`)).catch((e) => toast.error(errorText(e)));
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-black">Talent pool</h1>
      <p className="text-sm text-gray-600">People who agreed to be kept on file for future roles.</p>
      <input className={inputCls} placeholder="Search by name, skill or place" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
      {rows === null ? <p className="text-sm text-gray-500">Loading…</p> : rows.length === 0 ? <Empty>Nobody in the talent pool yet.</Empty> : (
        <ul className="grid gap-3 md:grid-cols-2">
          {rows.map((c) => (
            <li key={c.id} className="rounded-xl border bg-white p-4 shadow-sm">
              <p className="font-bold">{c.name}</p>
              <p className="text-sm text-gray-600">{c.email}{c.phone ? ` · ${c.phone}` : ""}{c.location ? ` · ${c.location}` : ""}</p>
              {c.headline && <p className="mt-1 text-sm">{c.headline}</p>}
              {c.skills.length > 0 && <p className="mt-1 text-xs text-gray-500">{c.skills.join(", ")}</p>}
              <div className="mt-3 flex gap-2">
                <select className={inputCls} value={pick[c.id] || ""} onChange={(e) => setPick({ ...pick, [c.id]: e.target.value })} aria-label={`Role for ${c.name}`}><option value="">Invite to a role…</option>{jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}</select>
                <button className={btnPrimary} disabled={!pick[c.id]} onClick={() => invite(c)}>Invite</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TemplateCard({ t, onSaved }) {
  const [subject, setSubject] = useState(t.subject);
  const [body, setBody] = useState(t.body);
  const dirty = subject !== t.subject || body !== t.body;
  const save = () => hr.put(`/templates/${t.stage}`, { subject, body }).then(() => { toast.success("Template saved"); onSaved(); }).catch((e) => toast.error(errorText(e)));
  const reset = () => hr.delete(`/templates/${t.stage}`).then(() => { toast.success("Back to the standard wording"); onSaved(); }).catch((e) => toast.error(errorText(e)));
  return (
    <Card title={t.label} action={t.custom ? <Badge tone="blue">Edited</Badge> : null}>
      <div className="space-y-2">
        <Field label="Subject"><input className={inputCls} value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
        <Field label="Message"><textarea rows={6} className={inputCls} value={body} onChange={(e) => setBody(e.target.value)} /></Field>
        <div className="flex justify-end gap-2">
          {t.custom && <button className={btnGhost} onClick={reset}>Use standard wording</button>}
          <button className={btnPrimary} disabled={!dirty} onClick={save}>Save</button>
        </div>
      </div>
    </Card>
  );
}

export function TemplatesView() {
  const [d, setD] = useState(null);
  const load = () => hr.get("/templates").then((r) => setD(r.data)).catch((e) => toast.error(errorText(e)));
  useEffect(() => { load(); }, []);
  if (!d) return <p className="text-sm text-gray-500">Loading…</p>;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-black">Message templates</h1>
      <p className="text-sm text-gray-600">Sent when a candidate moves to a stage. You can use {d.placeholders.join(", ")}.</p>
      <div className="grid gap-4 lg:grid-cols-2">{d.templates.map((t) => <TemplateCard key={`${t.stage}-${t.subject}-${t.body}`} t={t} onSaved={load} />)}</div>
    </div>
  );
}

export function EmailsView() {
  const [rows, setRows] = useState(null);
  useEffect(() => { hr.get("/emails").then((r) => setRows(r.data.emails)).catch((e) => toast.error(errorText(e))); }, []);
  if (!rows) return <p className="text-sm text-gray-500">Loading…</p>;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-black">Sent emails</h1>
      <p className="text-sm text-gray-600">The latest 200 emails sent to candidates and job alert subscribers, sent from response@tritorc.com.</p>
      {rows.length === 0 ? <Empty>No emails yet.</Empty> : (
        <div className="overflow-x-auto rounded-xl border bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500"><tr>{["When", "To", "Subject", "Type", "Result"].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id} className="border-t">
                <td className="whitespace-nowrap px-3 py-2">{fmtDateTime(r.at)}</td><td className="px-3 py-2">{r.to}</td><td className="px-3 py-2">{r.subject}</td>
                <td className="px-3 py-2">{r.kind.replace(/_/g, " ")}</td>
                <td className="px-3 py-2">{r.sent ? <Badge tone="green">Sent</Badge> : <Badge tone="red">{r.error || "Not sent"}</Badge>}</td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
