"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Clock, MessageSquare, PhoneCall } from "lucide-react";
import { toast } from "sonner";
import chatApi, { errorText } from "@/lib/chatAdminApi";
import { Badge, Empty, btnGhost } from "@/components/hr/ui";
import { useChatAdmin } from "./ChatAdminShell";
import Conversation from "./Conversation";

export function waitText(from, now = Date.now()) {
  const s = Math.max(0, Math.round((now - new Date(from).getTime()) / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
}
const firstLine = (r) => r.visitor_name || r.visitor_email || (r.summary || "").split("\n").find((l) => l.startsWith("Said:"))?.slice(6) || "Website visitor";
const pagePath = (url) => { try { return new URL(url).pathname; } catch { return url || ""; } };

function Row({ r, active, unread, onClick, extra }) {
  return (
    <button type="button" onClick={onClick} aria-current={active ? "true" : undefined}
      className={`block w-full rounded-lg border px-3 py-2 text-left text-sm ${active ? "border-[#D6312F] bg-red-50" : "bg-white hover:bg-gray-50"}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-semibold">{firstLine(r)}</span>
        {unread && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#D6312F]" aria-label="New messages" />}
      </div>
      <div className="mt-0.5 flex items-center justify-between gap-2 text-xs text-gray-500">
        <span className="truncate">{[r.visitor_company, r.visitor_name ? r.visitor_email : null].filter(Boolean).join(" · ") || pagePath(r.page_url) || "—"}</span>
        {extra}
      </div>
      {r.lastVisitorMessage && <p className="mt-1 line-clamp-2 break-words text-xs text-gray-600">&ldquo;{r.lastVisitorMessage}&rdquo;</p>}
      {(r.resolution === "unresolved" || r.lead_ref) && (
        <div className="mt-1 flex flex-wrap gap-1 text-[11px] font-semibold">
          {r.resolution === "unresolved" && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800">Not resolved by the assistant</span>}
          {r.lead_ref && <span className="rounded bg-green-100 px-1.5 py-0.5 text-green-800">Lead {r.lead_ref}</span>}
        </div>
      )}
    </button>
  );
}

function Section({ title, count, children }) {
  return (
    <section className="mb-4">
      <h2 className="mb-1.5 flex items-center justify-between text-xs font-bold uppercase tracking-wide text-gray-500">{title}<span className="rounded-full bg-gray-200 px-2 py-0.5 text-gray-700">{count}</span></h2>
      <div className="space-y-1.5">{children}</div>
    </section>
  );
}

export default function Inbox() {
  const { queue, loaded, agent, setOpenSession, refresh } = useChatAdmin();
  const [selected, setSelected] = useState(null);
  const [seen, setSeen] = useState({});
  const [, tick] = useState(0);

  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 20000); return () => clearInterval(t); }, []);
  useEffect(() => { setOpenSession(selected); return () => setOpenSession(null); }, [selected, setOpenSession]);

  const markSeen = (id) => setSeen((s) => ({ ...s, [id]: new Date().toISOString() }));
  const unread = (r) => r.sessionId !== selected && (!seen[r.sessionId] ? r.accepted_at && r.last_message_at > r.accepted_at : r.last_message_at > seen[r.sessionId]);
  const supervisor = agent?.role === "supervisor";

  const doneCallback = async (c) => {
    try { await chatApi.post(`/callbacks/${c.handoffId}/done`); toast.success("Call-back marked as done"); refresh(); } catch (e) { toast.error(errorText(e)); }
  };

  const list = (
    <div className="h-full overflow-y-auto pr-1">
      {queue.available && !queue.available.available && (
        <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">
          {queue.available.open ? "Nobody is online for your team, so visitors are offered a call-back request. Set yourself Online to take chats." : "It is outside the opening hours, so visitors are offered a call-back request."}
        </p>
      )}
      <Section title="Waiting" count={queue.waiting.length}>
        {queue.waiting.length === 0 && <p className="px-1 text-xs text-gray-400">No one is waiting.</p>}
        {queue.waiting.map((r) => (
          <Row key={r.handoffId} r={r} active={selected === r.sessionId} onClick={() => setSelected(r.sessionId)}
            extra={<span className="flex shrink-0 items-center gap-1 font-semibold text-[#D6312F]"><Clock className="h-3 w-3" />{waitText(r.requested_at)}</span>} />
        ))}
      </Section>
      <Section title={supervisor ? "Active chats" : "My chats"} count={queue.active.length}>
        {queue.active.length === 0 && <p className="px-1 text-xs text-gray-400">No open chats.</p>}
        {queue.active.map((r) => (
          <Row key={r.handoffId} r={r} active={selected === r.sessionId} unread={unread(r)} onClick={() => { setSelected(r.sessionId); }}
            extra={supervisor && r.agent_id !== agent?.id ? <span className="shrink-0">{r.agentName}</span> : null} />
        ))}
      </Section>
      <Section title="With the assistant" count={(queue.bot || []).length}>
        {(queue.bot || []).length === 0 && <p className="px-1 text-xs text-gray-400">No visitor is chatting with the assistant right now.</p>}
        {(queue.bot || []).map((r) => (
          <Row key={r.sessionId} r={r} active={selected === r.sessionId} onClick={() => setSelected(r.sessionId)}
            extra={<span className="flex shrink-0 items-center gap-1"><Clock className="h-3 w-3" />{waitText(r.last_message_at)} ago</span>} />
        ))}
      </Section>
      <Section title="Call-backs" count={queue.callbacks.length}>
        {queue.callbacks.length === 0 && <p className="px-1 text-xs text-gray-400">No call-back requests.</p>}
        {queue.callbacks.map((c) => (
          <div key={c.handoffId} className="rounded-lg border bg-white p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">{c.callback.name}</span>
              <Badge tone="amber">{c.callback.ref}</Badge>
            </div>
            <p className="mt-1 break-words text-xs text-gray-600">
              {c.callback.prefers === "phone" && c.callback.phone ? <><PhoneCall className="mr-1 inline h-3 w-3" /><a className="underline" href={`tel:${c.callback.phone}`}>{c.callback.phone}</a></> : <a className="underline" href={`mailto:${c.callback.email}`}>{c.callback.email}</a>}
              {c.callback.time ? ` · ${c.callback.time}` : ""}
            </p>
            {c.callback.message && <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs text-gray-700">{c.callback.message}</p>}
            <div className="mt-2 flex gap-2">
              <button type="button" className={btnGhost} onClick={() => setSelected(c.sessionId)}>View chat</button>
              <button type="button" className={btnGhost} onClick={() => doneCallback(c)}>Mark done</button>
            </div>
          </div>
        ))}
      </Section>
    </div>
  );

  if (!loaded) return <div className="h-64 animate-pulse rounded-xl bg-gray-100" />;
  return (
    <div className="grid h-[calc(100dvh-11.5rem)] gap-4 lg:h-[calc(100dvh-9.5rem)] lg:grid-cols-[320px_minmax(0,1fr)]">
      <div className={`${selected ? "hidden lg:block" : ""} min-h-0`}>{list}</div>
      <div className={`${selected ? "" : "hidden lg:flex"} min-h-0 flex-col`}>
        {selected ? (
          <>
            <button type="button" onClick={() => setSelected(null)} className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-gray-600 lg:hidden"><ArrowLeft className="h-4 w-4" />Inbox</button>
            <Conversation key={selected} sessionId={selected} onSeen={markSeen} onLeave={() => setSelected(null)} />
          </>
        ) : (
          <div className="flex h-full items-center justify-center"><Empty><MessageSquare className="mx-auto mb-2 h-6 w-6 text-gray-400" />Choose a chat from the list.</Empty></div>
        )}
      </div>
    </div>
  );
}
