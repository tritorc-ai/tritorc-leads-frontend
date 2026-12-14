"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Download, Eye, FileText, Star } from "lucide-react";
import { toast } from "sonner";
import hr, { errorText, fetchDocument } from "@/lib/hrApi";
import { Badge, Card, Field, Modal, STAGE_TONE, btnGhost, btnPrimary, fmtDate, fmtDateTime, inputCls } from "./ui";

const MOVES = [["under_review", "Under review"], ["shortlisted", "Shortlisted"], ["interview", "Interview"], ["offer", "Offer"], ["hired", "Hired"], ["not_selected", "Not selected"]];
const kb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Shows a CV in the page (PDF) or offers it for download (Word files cannot be shown by the browser).
function DocumentViewer({ appId, doc, onClose }) {
  const [url, setUrl] = useState(null);
  const isPdf = /\.pdf$/i.test(doc.name);
  useEffect(() => {
    if (!isPdf) return undefined;
    let made = null;
    fetchDocument(appId, doc.id).then((b) => { made = URL.createObjectURL(b); setUrl(made); }).catch((e) => toast.error(errorText(e)));
    return () => { if (made) URL.revokeObjectURL(made); };
  }, [appId, doc.id, isPdf]);
  const download = () => fetchDocument(appId, doc.id, true).then((b) => saveBlob(b, doc.name)).catch((e) => toast.error(errorText(e)));
  return (
    <Modal title={doc.name} onClose={onClose} wide>
      <div className="mb-3 flex justify-end"><button className={btnPrimary} onClick={download}><Download className="h-4 w-4" />Download</button></div>
      {isPdf ? (url ? <iframe title={doc.name} src={url} className="h-[70vh] w-full rounded-lg border" /> : <p className="text-sm text-gray-500">Loading…</p>)
        : <p className="rounded-lg bg-gray-50 p-6 text-center text-sm text-gray-600">Word files cannot be shown in the browser. Use Download to open it.</p>}
    </Modal>
  );
}

export default function ApplicantDetail() {
  const { id } = useParams();
  const [d, setD] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [stage, setStage] = useState("");
  const [reason, setReason] = useState("");
  const [sendMsg, setSendMsg] = useState(true);
  const [custom, setCustom] = useState("");
  const [msg, setMsg] = useState("");
  const [internal, setInternal] = useState(false);
  const [iv, setIv] = useState({ startsAt: "", mode: "video", place: "", panel: "" });
  const [offer, setOffer] = useState({ position: "", startDate: "", note: "" });
  const [score, setScore] = useState({ rating: 3, recommendation: "yes", comments: "" });

  const load = useCallback(() => hr.get(`/applications/${id}`).then((r) => setD(r.data)).catch((e) => toast.error(errorText(e))), [id]);
  useEffect(() => { load(); }, [load]);

  const run = async (fn, ok) => { try { await fn(); toast.success(ok); await load(); } catch (e) { toast.error(errorText(e)); } };

  if (!d) return <p className="text-sm text-gray-500">Loading…</p>;
  const { application: a, candidate: c } = d;

  return (
    <div className="space-y-4">
      <Link href="/hr-admin/applicants" className="text-sm font-semibold text-gray-500 hover:text-[#D6312F]">← Applicants</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-black">{c.name}</h1>
        <Badge tone={STAGE_TONE[a.stage]}>{a.stageLabel}</Badge>
        {d.averageScore && <span className="flex items-center gap-1 text-sm font-semibold"><Star className="h-4 w-4 text-amber-500" />{d.averageScore}</span>}
        <span className="text-sm text-gray-500">for {a.job.title} · {a.job.location}</span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-4">
          <Card title="Candidate">
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              <div><dt className="text-gray-500">Email</dt><dd><a className="text-[#D6312F]" href={`mailto:${c.email}`}>{c.email}</a></dd></div>
              <div><dt className="text-gray-500">Mobile</dt><dd>{c.phone || "—"}</dd></div>
              <div><dt className="text-gray-500">Location</dt><dd>{c.location || "—"}</dd></div>
              <div><dt className="text-gray-500">Can start</dt><dd>{fmtDate(a.startDate)}</dd></div>
              <div><dt className="text-gray-500">Applied</dt><dd>{fmtDateTime(a.appliedAt)}</dd></div>
              <div><dt className="text-gray-500">LinkedIn / portfolio</dt><dd className="break-all">{[a.links?.linkedin, a.links?.portfolio].filter(Boolean).join(" · ") || "—"}</dd></div>
            </dl>
            {a.coverNote && <p className="mt-3 whitespace-pre-wrap rounded-lg bg-gray-50 p-3 text-sm">{a.coverNote}</p>}
          </Card>

          <Card title="CV and documents">
            {d.documents.length === 0 ? <p className="text-sm text-gray-500">No files.</p> : (
              <ul className="divide-y">
                {d.documents.map((doc) => (
                  <li key={doc.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                    <FileText className="h-4 w-4 text-gray-500" />
                    <span className="font-semibold">{doc.name}</span>
                    <span className="text-xs text-gray-500">{kb(doc.size)}{doc.id === a.cvDocumentId ? " · CV for this role" : ""}</span>
                    <span className="ml-auto flex gap-2">
                      <button className={btnGhost} onClick={() => setViewing(doc)}><Eye className="h-4 w-4" />View</button>
                      <button className={btnGhost} onClick={() => fetchDocument(a.id, doc.id, true).then((b) => saveBlob(b, doc.name)).catch((e) => toast.error(errorText(e)))}><Download className="h-4 w-4" />Download</button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-xs text-gray-500">Every time a file is opened or downloaded it is recorded.</p>
          </Card>

          {a.answers?.length > 0 && (
            <Card title="Screening answers">
              <ul className="space-y-2 text-sm">{a.answers.map((x) => <li key={x.id}><p className="text-gray-500">{x.question}</p><p className="font-semibold">{x.answer}</p></li>)}</ul>
            </Card>
          )}

          <Card title="Conversation and notes">
            <ul className="mb-3 max-h-96 space-y-2 overflow-y-auto">
              {d.messages.map((m) => (
                <li key={m.id} className={`rounded-lg p-2.5 text-sm ${m.kind === "internal" ? "border border-amber-200 bg-amber-50" : m.kind === "status" ? "bg-gray-50 text-xs text-gray-500" : m.kind === "hr" ? "bg-blue-50" : "bg-green-50"}`}>
                  <p className="mb-0.5 text-xs font-semibold text-gray-500">{m.kind === "internal" ? "Internal note (not shown to the candidate)" : m.kind === "status" ? "Update" : m.kind === "hr" ? `HR · ${m.author || ""}` : `Candidate · ${m.author || ""}`} · {fmtDateTime(m.at)}</p>
                  <p className="whitespace-pre-wrap">{m.body}</p>
                </li>
              ))}
            </ul>
            <textarea rows={3} className={inputCls} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={internal ? "Write an internal note" : "Write a message to the candidate"} aria-label="Message" />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} /> Internal note only</label>
              <button className={btnPrimary} disabled={!msg.trim()} onClick={() => run(async () => { await hr.post(`/applications/${a.id}/${internal ? "notes" : "messages"}`, { body: msg }); setMsg(""); }, internal ? "Note saved" : "Message sent by email and in the portal")}>{internal ? "Save note" : "Send message"}</button>
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card title="Move candidate">
            <Field label="New stage"><select className={inputCls} value={stage} onChange={(e) => setStage(e.target.value)}><option value="">Choose…</option>{MOVES.filter(([v]) => v !== "interview" && v !== "offer").map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            {stage === "not_selected" && <div className="mt-2"><Field label="Reason (internal)"><select className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)}><option value="">Choose…</option>{d.rejectReasons.map((r) => <option key={r}>{r}</option>)}</select></Field></div>}
            <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={sendMsg} onChange={(e) => setSendMsg(e.target.checked)} /> Email the candidate (from the template)</label>
            {sendMsg && <textarea rows={3} className={`${inputCls} mt-2`} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Optional: replace the template message" aria-label="Custom message" />}
            <button className={`${btnPrimary} mt-3 w-full`} disabled={!stage || (stage === "not_selected" && !reason)}
              onClick={() => run(async () => { await hr.post(`/applications/${a.id}/stage`, { stage, rejectReason: reason, sendMessage: sendMsg, body: custom }); setStage(""); setCustom(""); }, "Stage updated")}>Move</button>
            <p className="mt-2 text-xs text-gray-500">To interview or make an offer, use the boxes below.</p>
          </Card>

          <Card title="Interview">
            {d.interviews[0] && <p className="mb-2 rounded-lg bg-gray-50 p-2 text-sm"><b>{fmtDateTime(d.interviews[0].startsAt)}</b> · {d.interviews[0].mode.replace("_", " ")}<br />{d.interviews[0].place}<br /><Badge tone="amber">{d.interviews[0].status.replace("_", " ")}</Badge></p>}
            <div className="space-y-2">
              <Field label="Date and time"><input type="datetime-local" className={inputCls} value={iv.startsAt} onChange={(e) => setIv({ ...iv, startsAt: e.target.value })} /></Field>
              <Field label="Mode"><select className={inputCls} value={iv.mode} onChange={(e) => setIv({ ...iv, mode: e.target.value })}><option value="video">Video</option><option value="in_person">In person</option><option value="phone">Phone</option></select></Field>
              <Field label={iv.mode === "video" ? "Meeting link" : iv.mode === "phone" ? "Phone number" : "Address"}><input className={inputCls} value={iv.place} onChange={(e) => setIv({ ...iv, place: e.target.value })} /></Field>
              <Field label="Panel"><input className={inputCls} value={iv.panel} onChange={(e) => setIv({ ...iv, panel: e.target.value })} /></Field>
              <button className={`${btnPrimary} w-full`} disabled={!iv.startsAt || !iv.place}
                onClick={() => run(() => hr.post(`/applications/${a.id}/interview`, { ...iv, startsAt: new Date(iv.startsAt).toISOString() }), "Interview scheduled and the candidate emailed")}>Schedule and email</button>
            </div>
          </Card>

          <Card title="Offer">
            {d.offers[0] && <p className="mb-2 rounded-lg bg-gray-50 p-2 text-sm"><b>{d.offers[0].position}</b> · starts {fmtDate(d.offers[0].startDate)}<br /><Badge tone={d.offers[0].status === "accepted" ? "green" : d.offers[0].status === "declined" ? "red" : "amber"}>{d.offers[0].status}</Badge></p>}
            <div className="space-y-2">
              <Field label="Position"><input className={inputCls} value={offer.position} onChange={(e) => setOffer({ ...offer, position: e.target.value })} placeholder={a.job.title} /></Field>
              <Field label="Proposed start date"><input type="date" className={inputCls} value={offer.startDate} onChange={(e) => setOffer({ ...offer, startDate: e.target.value })} /></Field>
              <Field label="Note"><textarea rows={2} className={inputCls} value={offer.note} onChange={(e) => setOffer({ ...offer, note: e.target.value })} /></Field>
              <button className={`${btnPrimary} w-full`} onClick={() => run(() => hr.post(`/applications/${a.id}/offer`, offer), "Offer recorded and the candidate emailed")}>Make offer</button>
            </div>
          </Card>

          <Card title="Scorecards">
            <ul className="mb-3 space-y-2 text-sm">
              {d.scorecards.map((s) => <li key={s.id} className="rounded-lg bg-gray-50 p-2"><b>{s.rating}/5</b> · {s.recommendation.replace("_", " ")} <span className="text-xs text-gray-500">— {s.reviewer || "Reviewer"}</span>{s.comments && <p className="mt-1 whitespace-pre-wrap text-gray-700">{s.comments}</p>}</li>)}
              {d.scorecards.length === 0 && <li className="text-gray-500">No scores yet.</li>}
            </ul>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Rating"><select className={inputCls} value={score.rating} onChange={(e) => setScore({ ...score, rating: +e.target.value })}>{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></Field>
              <Field label="Recommendation"><select className={inputCls} value={score.recommendation} onChange={(e) => setScore({ ...score, recommendation: e.target.value })}><option value="strong_yes">Strong yes</option><option value="yes">Yes</option><option value="no">No</option><option value="strong_no">Strong no</option></select></Field>
            </div>
            <textarea rows={2} className={`${inputCls} mt-2`} placeholder="Comments" value={score.comments} onChange={(e) => setScore({ ...score, comments: e.target.value })} aria-label="Comments" />
            <button className={`${btnGhost} mt-2 w-full`} onClick={() => run(async () => { await hr.post(`/applications/${a.id}/scores`, score); setScore({ rating: 3, recommendation: "yes", comments: "" }); }, "Score saved")}>Save score</button>
          </Card>
        </div>
      </div>
      {viewing && <DocumentViewer appId={a.id} doc={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}
