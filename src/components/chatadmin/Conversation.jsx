"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, ExternalLink, FilePlus2, Loader2, Send, StickyNote, UserRoundCheck, Users } from "lucide-react";
import { toast } from "sonner";
import chatApi, { errorText } from "@/lib/chatAdminApi";
import { Badge, Card, Field, Modal, btnGhost, btnPrimary, fmtDateTime, inputCls } from "@/components/hr/ui";
import { useChatAdmin } from "./ChatAdminShell";
import RichText, { siteHref } from "./RichText";

const time = (v) => (v ? new Date(v).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "");
const DOT = { online: "bg-green-500", away: "bg-amber-500", offline: "bg-gray-400" };

function Bubble({ m }) {
  if (m.sender === "system") return <p className="my-2 text-center text-xs text-gray-500">{m.body}</p>;
  const note = m.meta?.internal;
  const visitor = m.sender === "visitor";
  const bot = m.sender === "bot";
  const label = note ? `Private note · ${m.agent || "agent"}` : visitor ? "Visitor" : bot ? "Assistant" : m.agent || "Agent";
  const cls = note ? "bg-amber-50 border border-amber-200 text-amber-900" : visitor ? "bg-gray-100 text-gray-900" : bot ? "bg-blue-50 text-blue-900" : "bg-[#D6312F] text-white";
  return (
    <div className={`flex flex-col ${visitor || bot ? "items-start" : "items-end"}`}>
      <span className="mb-0.5 text-xs text-gray-500">{label} · {time(m.at)}</span>
      {bot
        ? <div className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm ${cls}`}><RichText text={m.body} /></div>
        : <div className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm ${cls}`}>{m.body}</div>}
      {bot && Array.isArray(m.meta?.cards) && m.meta.cards.length > 0 && (
        <div className="mt-1.5 flex max-w-[85%] flex-wrap gap-2">
          {m.meta.cards.slice(0, 3).map((c) => {
            const href = siteHref(c.url);
            return (
              <a key={c.url} href={href || undefined} target="_blank" rel="noopener noreferrer" className="flex w-40 items-center gap-2 rounded-lg border border-blue-200 bg-white p-1.5 text-xs text-gray-800 hover:bg-blue-50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {c.image && <img src={c.image} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded bg-gray-50 object-contain" />}
                <span className="line-clamp-2 font-semibold leading-snug">{c.title}</span>
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Info({ label, children }) {
  return children ? <div><dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</dt><dd className="mt-0.5 break-words text-sm">{children}</dd></div> : null;
}

export default function Conversation({ sessionId, onSeen, onLeave }) {
  const { agent, queue, subscribe, refresh } = useChatAdmin();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [mode, setMode] = useState("reply");
  const [canned, setCanned] = useState([]);
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState(null);
  const [agents, setAgents] = useState([]);
  const [closeMode, setCloseMode] = useState("end");
  const [lead, setLead] = useState({ name: "", email: "", phone: "", company: "", summary: "", intent: "quote_request" });
  const lastId = useRef(0);
  const bottom = useRef(null);
  const input = useRef(null);

  const apply = useCallback((messages) => {
    if (!messages.length) return;
    setData((d) => {
      if (!d) return d;
      const have = new Set(d.messages.map((m) => m.id));
      const fresh = messages.filter((m) => !have.has(m.id));
      return fresh.length ? { ...d, messages: [...d.messages, ...fresh] } : d;
    });
    lastId.current = Math.max(lastId.current, ...messages.map((m) => m.id));
  }, []);

  const load = useCallback(async () => {
    try {
      const { data: d } = await chatApi.get(`/sessions/${sessionId}`);
      lastId.current = d.messages.reduce((n, m) => Math.max(n, m.id), 0);
      setData(d);
      setError("");
      onSeen?.(sessionId);
    } catch (e) { setError(errorText(e)); }
  }, [sessionId, onSeen]);

  const fetchNew = useCallback(async () => {
    try {
      const { data: d } = await chatApi.get(`/sessions/${sessionId}/messages`, { params: { after: lastId.current } });
      apply(d.messages);
      setData((x) => (x ? { ...x, session: { ...x.session, mode: d.mode } } : x));
      onSeen?.(sessionId);
    } catch { /* the next hint retries */ }
  }, [sessionId, apply, onSeen]);

  useEffect(() => { load(); chatApi.get("/canned").then((r) => setCanned(r.data.replies)).catch(() => {}); }, [load]);
  useEffect(() => subscribe((p) => { if (p.sessionId === sessionId) fetchNew(); }), [subscribe, sessionId, fetchNew]);
  // The queue changed (accepted, transferred, ended): re-read this chat's state.
  const queueKey = JSON.stringify([queue.waiting.length, queue.active.map((a) => [a.sessionId, a.agent_id])]);
  useEffect(() => { if (data) load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [queueKey]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: "end" }); }, [data?.messages.length]);

  if (error && !data) return <Card><p role="alert" className="text-sm text-red-600">{error}</p><button className={`${btnGhost} mt-3`} onClick={onLeave}>Back</button></Card>;
  if (!data) return <div className="h-64 animate-pulse rounded-xl bg-gray-100" />;

  const { session, handoff, messages, forms } = data;
  const supervisor = agent?.role === "supervisor";
  const mine = session.assignedAgentId === agent?.id;
  const canReply = session.mode === "human" && (mine || supervisor);
  const waiting = session.mode === "waiting";
  const first = (session.name || "there").split(" ")[0];
  const preview = mode === "reply" && /^\/[a-z0-9_-]+$/i.test(text.trim()) ? canned.find((c) => c.shortcut === text.trim().slice(1).toLowerCase()) : null;
  const suggestions = mode === "reply" && text.startsWith("/") && !preview ? canned.filter((c) => c.shortcut.startsWith(text.slice(1).toLowerCase())).slice(0, 5) : [];

  const run = async (fn, ok) => {
    setBusy(true);
    try { await fn(); if (ok) toast.success(ok); await refresh(); await load(); return true; }
    catch (e) { toast.error(errorText(e)); await refresh(); return false; }
    finally { setBusy(false); }
  };
  const accept = () => run(() => chatApi.post(`/sessions/${sessionId}/accept`), "You have joined the chat");
  const send = async () => {
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    try {
      await chatApi.post(`/sessions/${sessionId}/${mode === "note" ? "notes" : "messages"}`, { text: value });
      setText("");
      await fetchNew();
    } catch (e) { toast.error(errorText(e)); }
    finally { setBusy(false); input.current?.focus(); }
  };
  const openTransfer = async () => {
    setModal("transfer");
    try { const { data: d } = await chatApi.get("/agents"); setAgents(d.agents.filter((a) => a.id !== agent?.id && a.active)); } catch (e) { toast.error(errorText(e)); }
  };
  const transfer = async (agentId) => { if (await run(() => chatApi.post(`/sessions/${sessionId}/transfer`, agentId ? { agentId } : {}), agentId ? "Chat passed on" : "Chat put back in the queue")) { setModal(null); if (!agentId || !supervisor) onLeave?.(); } };
  const openLead = () => {
    const said = messages.filter((m) => m.sender === "visitor").slice(-4).map((m) => m.body).join(" / ").slice(0, 600);
    setLead({ name: session.name || "", email: session.email || "", phone: session.phone || "", company: session.company || "", summary: session.summary || said, intent: "quote_request" });
    setModal("lead");
  };
  const createLead = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data: d } = await chatApi.post(`/sessions/${sessionId}/lead`, lead);
      toast.success(`Lead ${d.ref} created`);
      setModal(null);
      await refresh(); // the inbox list shows the new lead badge at once
      await load();
    } catch (err) { toast.error(errorText(err)); }
    finally { setBusy(false); }
  };
  const close = async () => { if (await run(() => chatApi.post(`/sessions/${sessionId}/close`, { returnToBot: closeMode === "bot" }), "Chat closed")) setModal(null); };

  return (
    <div className="grid h-full min-h-0 gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
      <section className="flex min-h-0 flex-col rounded-xl border bg-white shadow-sm">
        <header className="flex flex-wrap items-center gap-2 border-b px-4 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold">{session.name || session.email || `Visitor #${session.id}`}</p>
            <p className="truncate text-xs text-gray-500">{[session.company, session.email, session.phone].filter(Boolean).join(" · ") || "No details given"}</p>
            <p className="text-xs text-gray-400">Chat #{session.id}{session.country ? ` · ${session.country}` : ""}</p>
          </div>
          <Badge tone={{ bot: "blue", waiting: "amber", human: "green", closed: "gray" }[session.mode]}>{{ bot: "With the assistant", waiting: "Waiting", human: "With a person", closed: "Ended" }[session.mode]}</Badge>
          {session.leadRef ? <Badge tone="green">Lead {session.leadRef}</Badge> : <button type="button" disabled={busy} onClick={openLead} className={btnGhost}><FilePlus2 className="h-4 w-4" />Create lead</button>}
          {waiting && <button type="button" disabled={busy} onClick={accept} className={btnPrimary}><UserRoundCheck className="h-4 w-4" />Accept chat</button>}
          {canReply && <button type="button" disabled={busy} onClick={openTransfer} className={btnGhost}><Users className="h-4 w-4" />Transfer</button>}
          {canReply && <button type="button" disabled={busy} onClick={() => setModal("close")} className={btnGhost}><CheckCircle2 className="h-4 w-4" />Close</button>}
        </header>

        <div role="log" aria-live="polite" className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-3">
          {messages.map((m) => <Bubble key={m.id} m={m} />)}
          <div ref={bottom} />
        </div>

        {session.mode === "closed" ? (
          <p className="border-t px-4 py-3 text-center text-sm text-gray-500">This chat has ended. You can still add a private note.</p>
        ) : null}
        <div className="border-t p-3">
          {!canReply && mode === "reply" && session.mode !== "closed" && (
            <p className="mb-2 text-xs text-gray-500">{waiting ? "Accept the chat to reply." : session.mode === "bot" ? "The assistant is handling this chat." : "This chat is with another agent."}</p>
          )}
          <div className="mb-2 flex gap-1 text-sm" role="tablist" aria-label="Message type">
            <button role="tab" aria-selected={mode === "reply"} onClick={() => setMode("reply")} className={`rounded-lg px-3 py-1 font-semibold ${mode === "reply" ? "bg-red-50 text-[#D6312F]" : "text-gray-600 hover:bg-gray-100"}`}>Reply</button>
            <button role="tab" aria-selected={mode === "note"} onClick={() => setMode("note")} className={`flex items-center gap-1 rounded-lg px-3 py-1 font-semibold ${mode === "note" ? "bg-amber-100 text-amber-900" : "text-gray-600 hover:bg-gray-100"}`}><StickyNote className="h-3.5 w-3.5" />Private note</button>
          </div>
          {suggestions.length > 0 && (
            <ul className="mb-2 overflow-hidden rounded-lg border text-sm">
              {suggestions.map((c) => <li key={c.id}><button type="button" onClick={() => { setText(`/${c.shortcut}`); input.current?.focus(); }} className="block w-full px-3 py-1.5 text-left hover:bg-gray-50"><span className="font-semibold">/{c.shortcut}</span> <span className="text-gray-500">{c.title}</span></button></li>)}
            </ul>
          )}
          {preview && <p className="mb-2 rounded-lg bg-gray-50 p-2 text-xs text-gray-600"><span className="font-semibold">Will send:</span> {preview.body.replace(/\{name\}/g, first).replace(/\{agent\}/g, (agent?.name || "").split(" ")[0])}</p>}
          <div className="flex items-end gap-2">
            <textarea ref={input} rows={2} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} aria-label={mode === "note" ? "Private note" : "Reply"}
              disabled={mode === "reply" && !canReply}
              placeholder={mode === "note" ? "Only your team sees this" : canReply ? "Write a reply, or type / for quick replies" : "Reply is not available"}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              className={`${inputCls} resize-none ${mode === "note" ? "bg-amber-50" : ""}`} />
            <button type="button" onClick={send} disabled={busy || !text.trim() || (mode === "reply" && !canReply)} className={btnPrimary} aria-label="Send">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}</button>
          </div>
        </div>
      </section>

      <aside className="hidden min-h-0 overflow-y-auto xl:block">
        <Card title="Visitor">
          <dl className="space-y-3">
            <Info label="Name">{session.name}</Info>
            <Info label="Email">{session.email && <a className="underline" href={`mailto:${session.email}`}>{session.email}</a>}</Info>
            <Info label="Company">{session.company}</Info>
            <Info label="Phone">{session.phone && <a className="underline" href={`tel:${session.phone}`}>{session.phone}</a>}</Info>
            <Info label="Country">{session.country}</Info>
            <Info label="Language">{session.locale}</Info>
            <Info label="Page">{session.pageUrl && <a className="inline-flex items-center gap-1 underline" href={session.pageUrl} target="_blank" rel="noreferrer">{(() => { try { return new URL(session.pageUrl).pathname; } catch { return session.pageUrl; } })()}<ExternalLink className="h-3 w-3" /></a>}</Info>
            <Info label="Product">{session.productSlug}</Info>
            <Info label="Started">{fmtDateTime(session.startedAt)}</Info>
            <Info label="Assistant">{session.resolution === "resolved" ? "Visitor said it was resolved" : session.resolution === "unresolved" ? "Visitor said it was not resolved" : null}</Info>
            <Info label="Lead">{session.leadRef}</Info>
            <Info label="Handoff">{handoff ? `${handoff.reason} · ${handoff.status}` : null}</Info>
          </dl>
        </Card>
        {session.summary && <Card title="Summary" className="mt-3"><p className="whitespace-pre-wrap text-xs text-gray-700">{session.summary}</p></Card>}
        {forms.length > 0 && (
          <Card title="Enquiry forms" className="mt-3">
            <ul className="space-y-1 text-sm">{forms.map((f, i) => <li key={i} className="flex items-center justify-between gap-2"><span className="capitalize">{f.type}</span><Badge tone={f.status === "submitted" ? "green" : "gray"}>{f.status === "submitted" ? f.ref : f.status}</Badge></li>)}</ul>
          </Card>
        )}
      </aside>

      {modal === "transfer" && (
        <Modal title="Transfer this chat" onClose={() => setModal(null)}>
          <div className="space-y-2">
            {agents.length === 0 && <p className="text-sm text-gray-500">No other agents.</p>}
            {agents.map((a) => (
              <button key={a.id} type="button" disabled={busy} onClick={() => transfer(a.id)} className="flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm hover:bg-gray-50 disabled:opacity-60">
                <span className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${DOT[a.presence] || DOT.offline}`} />{a.name}</span>
                <span className="text-xs capitalize text-gray-500">{a.presence} · {a.team}</span>
              </button>
            ))}
            <button type="button" disabled={busy} onClick={() => transfer(null)} className={`${btnGhost} w-full`}>Put it back in the queue for anyone</button>
          </div>
        </Modal>
      )}
      {modal === "lead" && (
        <Modal title="Create a lead from this chat" onClose={() => setModal(null)}>
          <form onSubmit={createLead} className="space-y-3">
            <p className="text-xs text-gray-500">The lead is saved with the website's other enquiries, tagged as coming from the chat, and the sales team is notified. The visitor gets a confirmation email only if they agreed to be contacted when the chat started.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name"><input value={lead.name} onChange={(e) => setLead({ ...lead, name: e.target.value })} required maxLength={120} className={inputCls} /></Field>
              <Field label="Email"><input type="email" value={lead.email} onChange={(e) => setLead({ ...lead, email: e.target.value })} required maxLength={200} className={inputCls} /></Field>
              <Field label="Phone"><input value={lead.phone} onChange={(e) => setLead({ ...lead, phone: e.target.value })} maxLength={40} className={inputCls} /></Field>
              <Field label="Company"><input value={lead.company} onChange={(e) => setLead({ ...lead, company: e.target.value })} maxLength={120} className={inputCls} /></Field>
            </div>
            <Field label="Type">
              <select value={lead.intent} onChange={(e) => setLead({ ...lead, intent: e.target.value })} className={inputCls}>
                <option value="quote_request">Asked for a quotation or price</option>
                <option value="purchase_intent">Wants to buy or rent</option>
                <option value="project">Has a project that needs Tritorc</option>
              </select>
            </Field>
            <Field label="What they need" hint="The tool or service, sizes, quantities, application, timeline."><textarea value={lead.summary} onChange={(e) => setLead({ ...lead, summary: e.target.value })} required minLength={10} maxLength={1500} rows={5} className={inputCls} /></Field>
            <div className="flex justify-end gap-2"><button type="button" className={btnGhost} onClick={() => setModal(null)}>Cancel</button><button type="submit" className={btnPrimary} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}Create lead</button></div>
          </form>
        </Modal>
      )}
      {modal === "close" && (
        <Modal title="Close this chat" onClose={() => setModal(null)}>
          <fieldset className="space-y-2 text-sm">
            <legend className="sr-only">What happens next</legend>
            <label className="flex items-start gap-2"><input type="radio" name="close" checked={closeMode === "end"} onChange={() => setCloseMode("end")} className="mt-1" /><span><b>End the chat.</b> The visitor sees that it has ended.</span></label>
            <label className="flex items-start gap-2"><input type="radio" name="close" checked={closeMode === "bot"} onChange={() => setCloseMode("bot")} className="mt-1" /><span><b>Hand back to the assistant.</b> The visitor can keep asking questions.</span></label>
          </fieldset>
          <div className="mt-4 flex justify-end gap-2"><button className={btnGhost} onClick={() => setModal(null)}>Cancel</button><button className={btnPrimary} disabled={busy} onClick={close}>Close chat</button></div>
        </Modal>
      )}
    </div>
  );
}
