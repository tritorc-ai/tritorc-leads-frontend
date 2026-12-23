"use client";

import { useCallback, useEffect, useState } from "react";
import { BookOpen, Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import chatApi, { errorText } from "@/lib/chatAdminApi";
import { Badge, Card, Empty, Field, Modal, btnGhost, btnPrimary, inputCls } from "@/components/hr/ui";
import { fmtDateTime } from "@/components/hr/ui";
import { useChatAdmin } from "./ChatAdminShell";

const KINDS = {
  article: { label: "Article", tone: "blue", help: "A page of know-how. The assistant finds it when a question matches and answers from it." },
  faq: { label: "Question and answer", tone: "green", help: "A question with the exact answer to give. When a visitor asks almost the same question, the assistant gives your answer as written." },
  guidance: { label: "Guidance", tone: "amber", help: "A standing instruction the assistant always follows: tone, policies, what to do in a certain situation. It is not searched; it is always in front of the assistant." },
};

// ---- what does the assistant find? ---------------------------------------------------------------------------------
function TrySearch() {
  const [q, setQ] = useState("");
  const [out, setOut] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async (e) => {
    e.preventDefault();
    if (q.trim().length < 2) return;
    setBusy(true);
    try { setOut((await chatApi.get("/kb/search", { params: { q } })).data); } catch (err) { toast.error(errorText(err)); } finally { setBusy(false); }
  };
  return (
    <Card title="Try a question">
      <form onSubmit={run} className="flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type what a visitor might ask, for example: oil leaking from the hose coupling" maxLength={300} className={inputCls} />
        <button disabled={busy} className={btnGhost}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}Search</button>
      </form>
      {out && (
        <div className="mt-3 space-y-2 text-sm">
          {out.faq && <p className="rounded-lg border border-green-200 bg-green-50 p-3"><span className="font-bold">The assistant would answer this as written:</span> {out.faq.answer}</p>}
          {out.results.length === 0 ? <p className="rounded-lg border border-dashed p-3 text-gray-600">Nothing found. The assistant would say it does not have this information and point to the contact page. Add an article or an answer below.</p> : (
            <ol className="space-y-2">
              {out.results.map((r, i) => (
                <li key={i} className="rounded-lg border p-3">
                  <p className="flex flex-wrap items-center gap-2"><span className="font-bold">{r.title}</span>{r.heading && <span className="text-xs text-gray-500">{r.heading}</span>}<span className="ml-auto text-xs text-gray-400">score {r.score}</span></p>
                  <p className="mt-1 text-gray-700">{r.text}</p>
                  {r.url && <p className="mt-1 text-xs text-gray-500">{r.url}</p>}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </Card>
  );
}

// ---- unanswered questions ------------------------------------------------------------------------------------------
const REASONS = { no_results: "nothing found in the knowledge base", refused: "declined by the assistant", thumbs_down: "visitor marked the answer not helpful", unresolved: "visitor said it was not resolved", agent_answer: "answered by one of our agents" };
function Unanswered({ supervisor, onWrite, refreshKey }) {
  const [rows, setRows] = useState(null);
  const load = useCallback(() => chatApi.get("/kb/unanswered").then((r) => setRows(r.data.questions)).catch((e) => toast.error(errorText(e))), []);
  useEffect(() => { load(); }, [load, refreshKey]);
  const dismiss = async (r) => {
    try { await chatApi.post(`/kb/unanswered/${r.id}/dismiss`, { ids: r.ids }); load(); } catch (e) { toast.error(errorText(e)); }
  };
  return (
    <Card title={`Questions to review: not answered, not helpful or answered by a person${rows && rows.length ? ` (${rows.length})` : ""}`}>
      {rows === null ? <div className="h-16 animate-pulse rounded-lg bg-gray-100" /> : rows.length === 0 ? <Empty>Nothing waiting. Questions the assistant cannot answer appear here so you can write the answer.</Empty> : (
        <ul className="divide-y">
          {rows.map((r) => (
            <li key={r.id} className="py-2.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0"><p className="font-semibold">{r.question}</p><p className="text-xs text-gray-500">{r.count > 1 ? `Asked ${r.count} times · ` : ""}last {fmtDateTime(r.lastAsked)} · {REASONS[r.reason] || "no answer found"}</p></div>
                {supervisor && <div className="flex gap-1"><button className={btnGhost} onClick={() => onWrite({ kind: "faq", question: r.question, body: r.suggestedAnswer || "", fromUnanswered: r.id })}><Pencil className="h-4 w-4" />{r.suggestedAnswer ? "Review and publish" : "Write the answer"}</button><button className={btnGhost} onClick={() => dismiss(r)}>Dismiss</button></div>}
              </div>
              {r.botAnswer && <p className="mt-1 rounded bg-red-50 px-2 py-1 text-xs text-gray-600"><span className="font-semibold text-red-700">The assistant said: </span>{r.botAnswer.slice(0, 280)}{r.botAnswer.length > 280 ? "…" : ""}</p>}
              {r.suggestedAnswer && <p className="mt-1 rounded bg-green-50 px-2 py-1 text-xs text-gray-700"><span className="font-semibold text-green-700">{r.suggestionSource === "agent" ? "Our agent answered: " : "Suggested answer: "}</span>{r.suggestedAnswer.slice(0, 280)}{r.suggestedAnswer.length > 280 ? "…" : ""}</p>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// ---- the form for one entry ----------------------------------------------------------------------------------------
function EntryForm({ initial, onClose, onSaved }) {
  const [kind, setKind] = useState(initial.kind || "article");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const payload = { ...f, kind, active: f.active === "on", fromUnanswered: initial.fromUnanswered };
    setBusy(true);
    setError("");
    try {
      if (initial.id) await chatApi.put(`/kb/articles/${initial.id}`, payload); else await chatApi.post("/kb/articles", payload);
      toast.success("Saved: the assistant knows it now");
      onSaved();
    } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  };
  return (
    <Modal title={initial.id ? "Edit" : "Add to the assistant's knowledge"} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-3">
          {Object.entries(KINDS).map(([k, v]) => (
            <button type="button" key={k} onClick={() => setKind(k)} aria-pressed={kind === k} className={`rounded-lg border p-2 text-left text-sm ${kind === k ? "border-[#D6312F] bg-red-50" : "bg-white hover:bg-gray-50"}`}><span className="font-bold">{v.label}</span></button>
          ))}
        </div>
        <p className="text-xs text-gray-600">{KINDS[kind].help}</p>
        {kind === "faq" ? (
          <>
            <Field label="Question"><input name="question" defaultValue={initial.question || ""} required maxLength={400} className={inputCls} /></Field>
            <Field label="Answer" hint="Written the way the assistant should say it."><textarea name="body" defaultValue={initial.body || ""} required rows={5} maxLength={3000} className={inputCls} /></Field>
          </>
        ) : (
          <>
            <Field label="Title"><input name="title" defaultValue={initial.title || ""} required maxLength={300} className={inputCls} /></Field>
            <Field label={kind === "guidance" ? "Guidance" : "Text"} hint={kind === "guidance" ? "Short and clear. Up to 2000 characters." : "Up to 8000 characters. State facts you are sure of: the assistant repeats them to visitors."}><textarea name="body" defaultValue={initial.body || ""} required rows={kind === "guidance" ? 5 : 9} maxLength={kind === "guidance" ? 2000 : 8000} className={inputCls} /></Field>
          </>
        )}
        {kind !== "guidance" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Topic (optional)"><input name="category" defaultValue={initial.category || ""} maxLength={60} placeholder="Troubleshooting, Care, Shipping..." className={inputCls} /></Field>
            <Field label="Website page to link (optional)" hint="A path such as /torque-wrenches"><input name="url" defaultValue={initial.url || ""} maxLength={400} placeholder="/torque-wrenches" className={inputCls} /></Field>
          </div>
        )}
        <input type="hidden" name="locale" value={initial.locale || "en"} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={initial.active !== false} />In use</label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2"><button type="button" className={btnGhost} onClick={onClose}>Cancel</button><button disabled={busy} className={btnPrimary}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Save</button></div>
      </form>
    </Modal>
  );
}

// ---- the page ------------------------------------------------------------------------------------------------------
export default function KnowledgeView() {
  const { agent } = useChatAdmin();
  const supervisor = agent?.role === "supervisor";
  const [rows, setRows] = useState(null);
  const [overview, setOverview] = useState(null);
  const [kind, setKind] = useState("");
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState(null);
  const [tick, setTick] = useState(0);

  const load = useCallback(() => {
    chatApi.get("/kb/articles", { params: { kind: kind || undefined, q: q || undefined } }).then((r) => setRows(r.data.articles)).catch((e) => toast.error(errorText(e)));
    chatApi.get("/kb/overview").then((r) => setOverview(r.data)).catch(() => {});
  }, [kind, q]);
  useEffect(() => { const t = setTimeout(load, q ? 250 : 0); return () => clearTimeout(t); }, [load, q, tick]);

  const remove = async (a) => {
    if (!window.confirm(`Delete "${a.title}"? The assistant will stop using it.`)) return;
    try { await chatApi.delete(`/kb/articles/${a.id}`); setTick((n) => n + 1); } catch (e) { toast.error(errorText(e)); }
  };

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-gray-600">
        <BookOpen className="h-4 w-4" />
        {overview ? <p><span className="font-bold text-gray-900">{overview.website}</span> pieces from the website · <span className="font-bold text-gray-900">{(overview.team.article || 0) + (overview.team.faq || 0)}</span> written by the team · <span className="font-bold text-gray-900">{overview.team.guidance || 0}</span> guidance</p> : <p>Loading…</p>}
        {overview && overview.website === 0 && <Badge tone="amber">The website content has not been loaded yet</Badge>}
      </div>
      <TrySearch />
      <Unanswered supervisor={supervisor} onWrite={setEdit} refreshKey={tick} />
      <Card title="Written by the team" action={supervisor && <button className={btnPrimary} onClick={() => setEdit({})}><Plus className="h-4 w-4" />Add</button>}>
        <div className="mb-3 flex flex-wrap gap-2">
          <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type" className="rounded-lg border bg-white px-2 py-2 text-sm">
            <option value="">All types</option>
            {Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter" aria-label="Filter" className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm" />
        </div>
        {!supervisor && <p className="mb-3 text-xs text-gray-500">Only supervisors can change this. You can search it above.</p>}
        {rows === null ? <div className="h-24 animate-pulse rounded-lg bg-gray-100" /> : rows.length === 0 ? <Empty>Nothing here yet. Add the answers, articles and guidance the assistant should know.</Empty> : (
          <ul className="divide-y">
            {rows.map((a) => (
              <li key={a.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2"><Badge tone={KINDS[a.kind].tone}>{KINDS[a.kind].label}</Badge>{!a.active && <Badge tone="gray">Not in use</Badge>}<span className="font-bold">{a.kind === "faq" ? a.question : a.title}</span>{a.category && <span className="text-xs text-gray-500">{a.category}</span>}</p>
                  <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-gray-700">{a.body}</p>
                  <p className="mt-1 text-xs text-gray-400">{a.url ? `${a.url} · ` : ""}updated {fmtDateTime(a.updatedAt)}</p>
                </div>
                {supervisor && <div className="flex shrink-0 gap-1"><button aria-label="Edit" className="rounded-lg p-2 text-gray-600 hover:bg-gray-100" onClick={() => setEdit(a)}><Pencil className="h-4 w-4" /></button><button aria-label="Delete" className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 hover:text-[#D6312F]" onClick={() => remove(a)}><Trash2 className="h-4 w-4" /></button></div>}
              </li>
            ))}
          </ul>
        )}
      </Card>
      {edit && <EntryForm key={edit.id || edit.fromUnanswered || "new"} initial={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); setTick((n) => n + 1); }} />}
    </div>
  );
}
